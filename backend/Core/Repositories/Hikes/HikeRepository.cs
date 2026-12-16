// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using System.Linq.Expressions;
using Infrastructure.Data;
using Infrastructure.Data.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;

namespace Core.Repositories.Hikes;

public class HikeRepository : RepositoryBase, IHikeRepository
{
    private readonly IDbContextFactory<StigViddDbContext> _context;

    public HikeRepository(IDbContextFactory<StigViddDbContext> context, ILogger<HikeRepository> logger)
        : base(context, logger)
    {
        _context = context;
    }

    public Task<RepositoryResult<Hike>> CreateHikeAsync(Hike hike, CancellationToken ctoken)
    {
        return QueryAsync(async context =>
        {
            if (await FindRetriedAsync(hike, ctoken) is Hike retried)
                return RepositoryResult<Hike>.Success(retried);

            context.Hikes.Add(hike);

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

            return RepositoryResult<Hike>.Success(hike);
        }, ctoken);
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

    public Task<RepositoryResult<int>> GetHikeIdByIdentifierAsync(string identifier, CancellationToken ctoken)
    {
        return QueryAsync(async context =>
        {
            var hikeId = await context.Hikes
                .Where(h => h.Identifier == identifier)
                .Select(h => h.Id)
                .FirstOrDefaultAsync(ctoken);

            return hikeId == 0
                ? RepositoryResult<int>.NotFound()
                : RepositoryResult<int>.Success(hikeId);
        }, ctoken);
    }

    public Task<RepositoryResult<Hike>> GetHikeByIdentifierAsync(string identifier, CancellationToken ctoken)
    {
        return QueryAsync(async context =>
        {
            var hike = await context.Hikes
                .Include(h => h.Images)
                .FirstOrDefaultAsync(h => h.Identifier == identifier, ctoken);

            return hike is null
                ? RepositoryResult<Hike>.NotFound()
                : RepositoryResult<Hike>.Success(hike);
        }, ctoken);
    }

    public Task<RepositoryResult<IReadOnlyCollection<T>>> GetHikesAsync<T>(int? userId, Expression<Func<Hike, T>> selector, CancellationToken ctoken)
    {
        return QueryAsync(async context =>
        {
            var query = context.Hikes.AsQueryable();

            if (userId.HasValue)
                query = query.Where(h => h.UserId == userId);

            var hikes = await query
                .OrderBy(h => h.Name)
                .Select(selector)
                .ToListAsync(ctoken);

            return RepositoryResult<IReadOnlyCollection<T>>.Success(hikes);
        }, ctoken);
    }

    public Task<RepositoryResult> DeleteHikeAsync(Hike hike, CancellationToken ctoken)
    {
        return QueryAsync(async context =>
        {
            if (await HasSharesAsync(context, hike.Id, ctoken))
            {
                hike.UserId = null;
                context.Update(hike);
            }
            else
            {
                context.Hikes.Remove(hike);
            }

            await context.SaveChangesAsync(ctoken);

            return RepositoryResult.Success();
        }, ctoken);
    }

    // A hike with no owner and no shares is stored for nobody: the owner let it go (or deleted
    // their account) and the last recipient has now let it go too. Nothing keeps it alive, so
    // the row and its files must both go.
    private static IQueryable<Hike> OrphanedHikes(StigViddDbContext context)
    {
        return context.Hikes
             .Where(h => h.UserId == null && !context.HikeShares.Any(hs => hs.HikeId == h.Id));
    }

    public Task<RepositoryResult<Hike>> UpdateHikeAsync(Hike hike, CancellationToken ctoken)
    {
        return QueryAsync(async context =>
        {
            context.Update(hike);
            await context.SaveChangesAsync(ctoken);
            return RepositoryResult<Hike>.Success(hike);
        }, ctoken);
    }

    public Task<RepositoryResult<IEnumerable<string>>> GetHikeImageUrlsByHikeIdAsync(int hikeId, CancellationToken ctoken)
    {
        return QueryAsync(async context =>
        {
            var imageUrls = await context.HikeImages
                   .Where(hi => hi.HikeId == hikeId)
                   .Select(hi => hi.ImageUrl)
                   .ToListAsync(ctoken);

            return RepositoryResult<IEnumerable<string>>.Success(imageUrls);
        }, ctoken);
    }

    // Whether anyone holds a share of this hike. That single fact decides both branches of
    // DeleteHikeAsync and whether the caller may delete the image files, so it is asked here
    // rather than reimplemented by every caller.
    public Task<RepositoryResult<bool>> HikeHasSharesAsync(int hikeId, CancellationToken ctoken)
    {
        return QueryAsync(async context =>
        {
            return RepositoryResult<bool>.Success(await HasSharesAsync(context, hikeId, ctoken));
        }, ctoken);
    }

    private static Task<bool> HasSharesAsync(StigViddDbContext context, int hikeId, CancellationToken ctoken)
    {
        return context.HikeShares.AnyAsync(hs => hs.HikeId == hikeId, ctoken);
    }

    // Read before DeleteOrphanedHikesAsync: afterwards the rows are gone and the URLs with them.
    public Task<RepositoryResult<IEnumerable<string>>> GetOrphanedHikeImageUrlsAsync(CancellationToken ctoken)
    {
        return QueryAsync(async context =>
        {
            var orphanedHikeIds = OrphanedHikes(context).Select(h => h.Id);

            var imageUrls = await context.HikeImages
                   .Where(hi => orphanedHikeIds.Contains(hi.HikeId))
                   .Select(hi => hi.ImageUrl)
                   .ToListAsync(ctoken);

            return RepositoryResult<IEnumerable<string>>.Success(imageUrls);
        }, ctoken);
    }

    // A sweep rather than a targeted delete: every path that drops a HikeShare calls this, and
    // sweeping costs one indexed query while also clearing rows earlier leaks left behind.
    public Task<RepositoryResult> DeleteOrphanedHikesAsync(CancellationToken ctoken)
    {
        return QueryAsync(async context =>
        {
            var orphanedHikes = await OrphanedHikes(context).ToListAsync(ctoken);

            context.Hikes.RemoveRange(orphanedHikes); // HikeImage rows follow by cascade

            await context.SaveChangesAsync(ctoken);

            return RepositoryResult.Success();
        }, ctoken);
    }

    public Task<RepositoryResult<HikeImage>> AddHikeImageAsync(HikeImage image, CancellationToken ctoken)
    {
        return QueryAsync(async context =>
        {
            context.HikeImages.Add(image);
            await context.SaveChangesAsync(ctoken);

            return RepositoryResult<HikeImage>.Success(image);
        }, ctoken);
    }

    public Task<RepositoryResult> DeleteHikeImageAsync(HikeImage image, CancellationToken ctoken)
    {
        return QueryAsync(async context =>
        {
            context.HikeImages.Remove(image);
            await context.SaveChangesAsync(ctoken);

            return RepositoryResult.Success();
        }, ctoken);
    }
}