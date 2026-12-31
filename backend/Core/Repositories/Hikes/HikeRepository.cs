// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using System.Linq.Expressions;
using Core.DomainEvents;
using Infrastructure.Data;
using Infrastructure.Data.Entities;
using Microsoft.EntityFrameworkCore;

namespace Core.Repositories.Hikes;

// Returns the outcomes a caller can act on; any other exception goes on to the caller.
public class HikeRepository : IHikeRepository
{
    private readonly IDbContextFactory<StigViddDbContext> _contextFactory;
    private readonly IDomainEventSignal _signal;

    public HikeRepository(IDbContextFactory<StigViddDbContext> contextFactory, IDomainEventSignal signal)
    {
        _contextFactory = contextFactory;
        _signal = signal;
    }

    public async Task<Hike> CreateHikeAsync(Hike hike, string? trailIdentifier, CancellationToken ctoken)
    {
        if (await FindRetriedAsync(hike, ctoken) is Hike retried)
            return retried;

        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        context.Hikes.Add(hike);

        if (hike.UserId is int userId)
            context.AddDomainEvent(new HikeSaved(hike.Identifier, userId, trailIdentifier), entityKey: $"user:{userId}");

        try
        {
            await context.SaveChangesAsync(ctoken);
        }
        catch (DbUpdateException) when (hike.ClientRequestId is not null)
        {
            // keep-comment: the first attempt can still be in flight when the retry arrives
            if (await FindRetriedAsync(hike, ctoken) is Hike winner)
                return winner;

            throw;
        }

        _signal.Poke();

        return hike;
    }

    public async Task<HikeCountingContext> GetCountingContextAsync(int userId, HikeMetrics metrics, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        var own = context.HikeMetrics.Where(m => m.Hike != null && m.Hike.UserId == userId);

        var samePathSaved = await own.AnyAsync(m => m.PathFingerprint == metrics.PathFingerprint, ctoken);
        var others = await own
            .Where(m => m.LocalDate == metrics.LocalDate || (m.StartedAt <= metrics.EndedAt && m.EndedAt >= metrics.StartedAt))
            .Select(m => new CountedHike(m.LocalDate, m.StartedAt, m.EndedAt, m.CountedKm))
            .ToListAsync(ctoken);

        return new HikeCountingContext(samePathSaved, others);
    }

    public async Task<IReadOnlyList<UncountedHike>> GetUncountedHikesAsync(int userId, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        return await context.Hikes
            .Where(h => h.UserId == userId && h.Metrics == null)
            .OrderBy(h => h.CreatedAt)
            .Select(h => new UncountedHike(h.Id, h.GeoPath, h.TrackTimes, h.HikeLength, h.CreatedAt))
            .ToListAsync(ctoken);
    }

    public async Task<IReadOnlyList<SavedHikeMetrics>> GetSavedMetricsAsync(int userId, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        return await context.HikeMetrics
            .Where(m => m.Hike != null && m.Hike.UserId == userId)
            .Select(m => new SavedHikeMetrics(m.LocalDate, m.PathFingerprint, m.StartedAt, m.EndedAt, m.CountedKm))
            .ToListAsync(ctoken);
    }

    private async Task<Hike?> FindRetriedAsync(Hike hike, CancellationToken ctoken)
    {
        if (hike.ClientRequestId is null)
            return null;

        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        return await context.Hikes
            .Include(h => h.Images)
            .FirstOrDefaultAsync(h => h.ClientRequestId == hike.ClientRequestId && h.UserId == hike.UserId, ctoken);
    }

    public async Task<RepositoryResult<int>> GetHikeIdByIdentifierAsync(string identifier, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        var hikeId = await context.Hikes
            .Where(h => h.Identifier == identifier)
            .Select(h => h.Id)
            .FirstOrDefaultAsync(ctoken);

        return hikeId == 0
            ? RepositoryResult<int>.NotFound()
            : RepositoryResult<int>.Success(hikeId);
    }

    public async Task<RepositoryResult<Hike>> GetHikeByIdentifierAsync(string identifier, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        var hike = await context.Hikes
            .Include(h => h.Images)
            .FirstOrDefaultAsync(h => h.Identifier == identifier, ctoken);

        return hike is null
            ? RepositoryResult<Hike>.NotFound()
            : RepositoryResult<Hike>.Success(hike);
    }

    public async Task<IReadOnlyCollection<T>> GetHikesAsync<T>(int? userId, Expression<Func<Hike, T>> selector, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        var query = context.Hikes.AsQueryable();

        if (userId.HasValue)
            query = query.Where(h => h.UserId == userId);

        return await query
            .OrderBy(h => h.Name)
            .Select(selector)
            .ToListAsync(ctoken);
    }

    public async Task UpdateHikeAsync(Hike hike, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        // keep-comment: Update would rewrite every image row too
        context.Hikes.Attach(hike).State = EntityState.Modified;
        await context.SaveChangesAsync(ctoken);
    }

    public async Task<IReadOnlyCollection<string>> DeleteHikeAsync(Hike hike, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        IReadOnlyCollection<string> imageUrls = [];

        if (await context.HikeShares.AnyAsync(hs => hs.HikeId == hike.Id, ctoken))
        {
            context.Hikes.Attach(hike);
            hike.UserId = null;

            // keep-comment: recipients keep the route, but when and how far the owner walked it is the owner's
            context.HikeTrackTimes.RemoveRange(
                await context.HikeTrackTimes.Where(t => t.HikeId == hike.Id).ToListAsync(ctoken));
            context.HikeMetrics.RemoveRange(
                await context.HikeMetrics.Where(m => m.HikeId == hike.Id).ToListAsync(ctoken));

            // keep-comment: the trail stretches and completions stay, only their link to this hike goes
            context.TrailProgressHikes.RemoveRange(
                await context.TrailProgressHikes.Where(p => p.HikeId == hike.Id).ToListAsync(ctoken));
            foreach (var completed in await context.CompletedTrails.Where(c => c.HikeId == hike.Id).ToListAsync(ctoken))
            {
                completed.HikeId = null;
            }
        }
        else
        {
            imageUrls = await context.HikeImages
                .Where(hi => hi.HikeId == hike.Id)
                .Select(hi => hi.ImageUrl)
                .ToListAsync(ctoken);

            context.Hikes.Remove(hike);
        }

        // keep-comment: not cancellable, or rows and files can drift apart
        await context.SaveChangesAsync(CancellationToken.None);

        return imageUrls;
    }

    // keep-comment: a hike with no owner and no shares is stored for nobody
    public async Task<IReadOnlyCollection<string>> DeleteOrphanedHikesAsync(CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        var orphanedHikes = await context.Hikes
            .Include(h => h.Images)
            .Where(h => h.UserId == null && !context.HikeShares.Any(hs => hs.HikeId == h.Id))
            .ToListAsync(ctoken);

        if (orphanedHikes.Count == 0)
            return [];

        var imageUrls = orphanedHikes.SelectMany(h => h.Images ?? []).Select(hi => hi.ImageUrl).ToList();

        context.Hikes.RemoveRange(orphanedHikes); // HikeImage rows follow by cascade

        // keep-comment: not cancellable, or rows and files can drift apart
        await context.SaveChangesAsync(CancellationToken.None);

        return imageUrls;
    }

    public async Task AddHikeImageAsync(HikeImage image, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        context.HikeImages.Add(image);

        // keep-comment: not cancellable, or rows and files can drift apart
        await context.SaveChangesAsync(CancellationToken.None);
    }

    public async Task DeleteHikeImageAsync(HikeImage image, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        context.HikeImages.Remove(image);

        // keep-comment: not cancellable, or rows and files can drift apart
        await context.SaveChangesAsync(CancellationToken.None);
    }
}
