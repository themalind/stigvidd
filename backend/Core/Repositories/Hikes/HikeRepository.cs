// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using System.Linq.Expressions;
using Infrastructure.Data;
using Infrastructure.Data.Entities;
using Microsoft.EntityFrameworkCore;

namespace Core.Repositories.Hikes;

// Returns the outcomes a caller can act on; any other exception goes on to the caller.
public class HikeRepository : IHikeRepository
{
    private readonly IDbContextFactory<StigViddDbContext> _contextFactory;

    public HikeRepository(IDbContextFactory<StigViddDbContext> contextFactory)
    {
        _contextFactory = contextFactory;
    }

    public async Task<Hike> CreateHikeAsync(Hike hike, CancellationToken ctoken)
    {
        if (await FindRetriedAsync(hike, ctoken) is Hike retried)
            return retried;

        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        context.Hikes.Add(hike);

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

        return hike;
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

        // keep-comment: Attach leaves the loaded images Unchanged; Update would rewrite them and undo a moderation made meanwhile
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
        }
        else
        {
            imageUrls = await context.HikeImages
                .Where(hi => hi.HikeId == hike.Id)
                .Select(hi => hi.ImageUrl)
                .ToListAsync(ctoken);

            context.Hikes.Remove(hike);
        }

        // keep-comment: not cancellable, since the caller deletes the files only when this method returns
        await context.SaveChangesAsync(CancellationToken.None);

        return imageUrls;
    }

    // keep-comment: a hike with no owner and no shares is stored for nobody; a sweep also clears rows an earlier failure left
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

        // keep-comment: not cancellable, since the caller deletes the files only when this method returns
        await context.SaveChangesAsync(CancellationToken.None);

        return imageUrls;
    }

    public async Task AddHikeImageAsync(HikeImage image, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        context.HikeImages.Add(image);

        // keep-comment: not cancellable, since the caller deletes the uploaded file when this method throws
        await context.SaveChangesAsync(CancellationToken.None);
    }

    public async Task DeleteHikeImageAsync(HikeImage image, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        context.HikeImages.Remove(image);

        // keep-comment: not cancellable, since the caller deletes the file only when this method returns
        await context.SaveChangesAsync(CancellationToken.None);
    }
}
