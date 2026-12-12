// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using System.Linq.Expressions;
using Core.DomainEvents;
using Infrastructure.Data;
using Infrastructure.Data.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;

namespace Core.Repositories.Hikes;

public class HikeRepository : IHikeRepository
{
    private readonly IDbContextFactory<StigViddDbContext> _context;
    private readonly IDomainEventSignal _signal;
    private readonly ILogger<HikeRepository> _logger;

    public HikeRepository(IDbContextFactory<StigViddDbContext> context, IDomainEventSignal signal, ILogger<HikeRepository> logger)
    {
        _context = context;
        _signal = signal;
        _logger = logger;
    }

    public async Task<RepositoryResult<Hike>> CreateHikeAsync(Hike hike, string? trailIdentifier, CancellationToken ctoken)
    {
        try
        {
            if (await FindRetriedAsync(hike, ctoken) is Hike retried)
                return RepositoryResult<Hike>.Success(retried);

            using var context = await _context.CreateDbContextAsync(ctoken);

            context.Hikes.Add(hike);
            if (hike.UserId is int userId)
            {
                context.AddDomainEvent(new HikeSaved(hike.Identifier, userId, trailIdentifier), entityKey: $"user:{userId}");
            }

            try
            {
                await context.SaveChangesAsync(ctoken);
            }
            catch (DbUpdateException) when (hike.ClientRequestId is not null)
            {
                // keep-comment: the first attempt can still be in flight when the retry arrives
                if (await FindRetriedAsync(hike, ctoken) is Hike winner)
                    return RepositoryResult<Hike>.Success(winner);

                throw;
            }

            _signal.Poke();

            return RepositoryResult<Hike>.Success(hike);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "HikeRepository: CreateHikeAsync -> Something went wrong when creating hike.");
            return RepositoryResult<Hike>.Error();
        }
    }

    public async Task<RepositoryResult<HikeCountingContext>> GetCountingContextAsync(int userId, DateOnly localDate, string pathFingerprint, CancellationToken ctoken)
    {
        try
        {
            using var context = await _context.CreateDbContextAsync(ctoken);
            var own = context.HikeMetrics.Where(m => m.Hike != null && m.Hike.UserId == userId);

            var samePathSaved = await own.AnyAsync(m => m.PathFingerprint == pathFingerprint, ctoken);
            var sameDay = await own
                .Where(m => m.LocalDate == localDate)
                .Select(m => new CountedHike(m.StartedAt, m.EndedAt, m.CountedKm))
                .ToListAsync(ctoken);

            return RepositoryResult<HikeCountingContext>.Success(new HikeCountingContext(samePathSaved, sameDay));
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "HikeRepository: GetCountingContextAsync -> Something went wrong when reading earlier hikes for user {userId}.", userId);
            return RepositoryResult<HikeCountingContext>.Error();
        }
    }

    public async Task<RepositoryResult<IReadOnlyList<UncountedHike>>> GetUncountedHikesAsync(int userId, CancellationToken ctoken)
    {
        try
        {
            using var context = await _context.CreateDbContextAsync(ctoken);

            var hikes = await context.Hikes
                .Where(h => h.UserId == userId && h.Metrics == null)
                .OrderBy(h => h.CreatedAt)
                .Select(h => new UncountedHike(h.Id, h.GeoPath, h.TrackTimes, h.HikeLength, h.CreatedAt))
                .ToListAsync(ctoken);

            return RepositoryResult<IReadOnlyList<UncountedHike>>.Success(hikes);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "HikeRepository: GetUncountedHikesAsync -> Something went wrong when reading uncounted hikes for user {userId}.", userId);
            return RepositoryResult<IReadOnlyList<UncountedHike>>.Error();
        }
    }

    public async Task<RepositoryResult<IReadOnlyList<SavedHikeMetrics>>> GetSavedMetricsAsync(int userId, CancellationToken ctoken)
    {
        try
        {
            using var context = await _context.CreateDbContextAsync(ctoken);

            var metrics = await context.HikeMetrics
                .Where(m => m.Hike != null && m.Hike.UserId == userId)
                .Select(m => new SavedHikeMetrics(m.LocalDate, m.PathFingerprint, m.StartedAt, m.EndedAt, m.CountedKm))
                .ToListAsync(ctoken);

            return RepositoryResult<IReadOnlyList<SavedHikeMetrics>>.Success(metrics);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "HikeRepository: GetSavedMetricsAsync -> Something went wrong when reading hike metrics for user {userId}.", userId);
            return RepositoryResult<IReadOnlyList<SavedHikeMetrics>>.Error();
        }
    }

    private async Task<Hike?> FindRetriedAsync(Hike hike, CancellationToken ctoken)
    {
        if (hike.ClientRequestId is null)
            return null;

        using var context = await _context.CreateDbContextAsync(ctoken);

        return await context.Hikes
            .Include(h => h.Images)
            .FirstOrDefaultAsync(h => h.ClientRequestId == hike.ClientRequestId && h.UserId == hike.UserId, ctoken);
    }

    public async Task<RepositoryResult<int>> GetHikeIdByIdentifierAsync(string identifier, CancellationToken ctoken)
    {
        try
        {
            using var context = await _context.CreateDbContextAsync(ctoken);
            var hikeId = await context.Hikes
                .Where(h => h.Identifier == identifier)
                .Select(h => h.Id)
                .FirstOrDefaultAsync(ctoken);

            return hikeId == 0
                ? RepositoryResult<int>.NotFound()
                : RepositoryResult<int>.Success(hikeId);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "HikeRepository: GetHikeIdByIdentifierAsync -> Something went wrong when fetching hike ID for identifier {identifier}.", identifier);
            return RepositoryResult<int>.Error();
        }
    }

    public async Task<RepositoryResult<Hike>> GetHikeByIdentifierAsync(string identifier, CancellationToken ctoken)
    {
        try
        {
            using var context = await _context.CreateDbContextAsync(ctoken);

            var hike = await context.Hikes
                .Include(h => h.Images)
                .FirstOrDefaultAsync(h => h.Identifier == identifier, ctoken);

            return hike is null
                ? RepositoryResult<Hike>.NotFound()
                : RepositoryResult<Hike>.Success(hike);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "HikeRepository: GetHikeByIdentifierAsync -> Something went wrong when fetching hike with identifier {identifier}.", identifier);
            return RepositoryResult<Hike>.Error();
        }
    }

    public async Task<RepositoryResult<IReadOnlyCollection<T>>> GetHikesAsync<T>(int? userId, Expression<Func<Hike, T>> selector, CancellationToken ctoken)
    {
        try
        {
            using var context = await _context.CreateDbContextAsync(ctoken);

            var query = context.Hikes.AsQueryable();

            if (userId.HasValue)
                query = query.Where(h => h.UserId == userId);

            var hikes = await query
                .OrderBy(h => h.Name)
                .Select(selector)
                .ToListAsync(ctoken);

            return RepositoryResult<IReadOnlyCollection<T>>.Success(hikes);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "HikeRepository: GetHikesAsync -> Something went wrong when fetching hikes for user {userId}.", userId);
            return RepositoryResult<IReadOnlyCollection<T>>.Error();
        }
    }

    public async Task<RepositoryResult> DeleteHikeAsync(Hike hike, CancellationToken ctoken)
    {
        try
        {
            using var context = await _context.CreateDbContextAsync(ctoken);

            if (await HasSharesAsync(context, hike.Id, ctoken))
            {
                hike.UserId = null;
                context.Update(hike);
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
                context.Hikes.Remove(hike);
            }

            await context.SaveChangesAsync(ctoken);

            return RepositoryResult.Success();
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "HikeRepository: DeleteHikeAsync -> Something went wrong when deleting hike with identifier {identifier}.", hike.Identifier);
            return RepositoryResult.Error();
        }
    }

    // keep-comment: no owner and no shares means it is kept for nobody, so the row and its files must both go
    private static IQueryable<Hike> OrphanedHikes(StigViddDbContext context)
    {
        return context.Hikes
             .Where(h => h.UserId == null && !context.HikeShares.Any(hs => hs.HikeId == h.Id));
    }

    public async Task<RepositoryResult<Hike>> UpdateHikeAsync(Hike hike, CancellationToken ctoken)
    {
        try
        {
            using var context = await _context.CreateDbContextAsync(ctoken);
            context.Update(hike);
            await context.SaveChangesAsync(ctoken);
            return RepositoryResult<Hike>.Success(hike);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "HikeRepository: UpdateHikeAsync -> Something went wrong when updating hike with identifier {identifier}.", hike.Identifier);
            return RepositoryResult<Hike>.Error();
        }
    }

    public async Task<RepositoryResult<IEnumerable<string>>> GetHikeImageUrlsByHikeIdAsync(int hikeId, CancellationToken ctoken)
    {
        try
        {
            using var context = await _context.CreateDbContextAsync(ctoken);

            var imageUrls = await context.HikeImages
                   .Where(hi => hi.HikeId == hikeId)
                   .Select(hi => hi.ImageUrl)
                   .ToListAsync(ctoken);

            return RepositoryResult<IEnumerable<string>>.Success(imageUrls);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "HikeRepository: GetHikeImageUrlsByHikeIdAsync -> Something went wrong when fetching image URLs for hike with ID {hikeId}.", hikeId);
            return RepositoryResult<IEnumerable<string>>.Error();
        }
    }

    // keep-comment: decides both branches of DeleteHikeAsync and whether the caller may delete the image files
    public async Task<RepositoryResult<bool>> HikeHasSharesAsync(int hikeId, CancellationToken ctoken)
    {
        try
        {
            using var context = await _context.CreateDbContextAsync(ctoken);

            return RepositoryResult<bool>.Success(await HasSharesAsync(context, hikeId, ctoken));
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "HikeRepository: HikeHasSharesAsync -> Something went wrong when checking shares for hike with ID {hikeId}.", hikeId);
            return RepositoryResult<bool>.Error();
        }
    }

    private static Task<bool> HasSharesAsync(StigViddDbContext context, int hikeId, CancellationToken ctoken)
    {
        return context.HikeShares.AnyAsync(hs => hs.HikeId == hikeId, ctoken);
    }

    // keep-comment: read before DeleteOrphanedHikesAsync, which takes the URLs with the rows
    public async Task<RepositoryResult<IEnumerable<string>>> GetOrphanedHikeImageUrlsAsync(CancellationToken ctoken)
    {
        try
        {
            using var context = await _context.CreateDbContextAsync(ctoken);

            var orphanedHikeIds = OrphanedHikes(context).Select(h => h.Id);

            var imageUrls = await context.HikeImages
                   .Where(hi => orphanedHikeIds.Contains(hi.HikeId))
                   .Select(hi => hi.ImageUrl)
                   .ToListAsync(ctoken);

            return RepositoryResult<IEnumerable<string>>.Success(imageUrls);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "HikeRepository: GetOrphanedHikeImageUrlsAsync -> Something went wrong when fetching image URLs for orphaned hikes.");
            return RepositoryResult<IEnumerable<string>>.Error();
        }
    }

    // keep-comment: a sweep, so it also clears rows that earlier leaks left behind; every path that drops a share calls it
    public async Task<RepositoryResult> DeleteOrphanedHikesAsync(CancellationToken ctoken)
    {
        try
        {
            using var context = await _context.CreateDbContextAsync(ctoken);

            var orphanedHikes = await OrphanedHikes(context).ToListAsync(ctoken);

            context.Hikes.RemoveRange(orphanedHikes); // HikeImage rows follow by cascade

            await context.SaveChangesAsync(ctoken);

            return RepositoryResult.Success();
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "HikeRepository: DeleteOrphanedHikesAsync -> Something went wrong when deleting orphaned hikes.");
            return RepositoryResult.Error();
        }
    }

    public async Task<RepositoryResult<HikeImage>> AddHikeImageAsync(HikeImage image, CancellationToken ctoken)
    {
        try
        {
            using var context = await _context.CreateDbContextAsync(ctoken);

            context.HikeImages.Add(image);
            await context.SaveChangesAsync(ctoken);

            return RepositoryResult<HikeImage>.Success(image);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "HikeRepository: AddHikeImageAsync -> Something went wrong when adding an image to hike with ID {hikeId}.", image.HikeId);
            return RepositoryResult<HikeImage>.Error();
        }
    }

    public async Task<RepositoryResult> DeleteHikeImageAsync(HikeImage image, CancellationToken ctoken)
    {
        try
        {
            using var context = await _context.CreateDbContextAsync(ctoken);

            context.HikeImages.Remove(image);
            await context.SaveChangesAsync(ctoken);

            return RepositoryResult.Success();
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "HikeRepository: DeleteHikeImageAsync -> Something went wrong when deleting image {imageIdentifier}.", image.Identifier);
            return RepositoryResult.Error();
        }
    }
}