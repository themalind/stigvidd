// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Infrastructure.Data;
using Infrastructure.Data.Entities;
using Infrastructure.Enums;
using Microsoft.EntityFrameworkCore;
using System.Linq.Expressions;

namespace Core.Repositories.HikeShares;

// Returns the outcomes a caller can act on; any other exception goes on to the caller.
public class HikeShareRecipientRepository : IHikeShareRecipientRepository
{
    private readonly IDbContextFactory<StigViddDbContext> _contextFactory;

    public HikeShareRecipientRepository(IDbContextFactory<StigViddDbContext> contextFactory)
    {
        _contextFactory = contextFactory;
    }

    public async Task<IReadOnlyCollection<T>> GetAllHikesSharedWithUserAsync<T>(string identifier, int[] hiddenUserIds, Expression<Func<HikeShare, T>> selector, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        return await context.HikeShares
            .Include(hs => hs.Hike)
            .Where(hs => hs.SharedWith!.Identifier == identifier && hs.Status == HikeShareStatus.Accepted)
            .Where(HikeShareQueries.NotFromHiddenUser(hiddenUserIds))
            .OrderBy(hs => hs.Hike!.Name)
            .Select(selector)
            .ToListAsync(ctoken);
    }

    public async Task<bool> HasHikeSharedWithUserAsync(int userId, int hikeId, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        return await context.HikeShares
            .AnyAsync(hs => hs.SharedWithId == userId && hs.HikeId == hikeId, ctoken);
    }

    public async Task<bool> IsAllowedToReshareHikeAsync(int userId, int hikeId, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        return await context.HikeShares
            .Where(hs => hs.SharedWithId == userId && hs.HikeId == hikeId && hs.Status == HikeShareStatus.Accepted)
            .Select(hs => hs.AllowResharing)
            .FirstOrDefaultAsync(ctoken);
    }

    public async Task DeleteHikeShareAsync(int hikeId, int userId, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        var shares = await context.HikeShares
            .Where(hs => hs.SharedWithId == userId && hs.HikeId == hikeId && hs.Status == HikeShareStatus.Accepted)
            .ToListAsync(ctoken);

        context.HikeShares.RemoveRange(shares);

        // keep-comment: what the user has walked of it shows its route, which is no longer shared with them
        foreach (var walk in await context.SharedWalks
            .Where(w => w.UserId == userId && w.SharedHikeId == hikeId && w.Covered != null)
            .ToListAsync(ctoken))
        {
            walk.Covered = null;
        }

        await context.SaveChangesAsync(ctoken);
    }

    public async Task<IReadOnlyCollection<T>> GetPendingSharesForUserAsync<T>(int sharedWithId, int[] hiddenUserIds, Expression<Func<HikeShare, T>> selector, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        return await context.HikeShares
            .AsNoTracking()
            .Include(hs => hs.Hike) // exclude coordinates?
            .Include(hs => hs.SharedBy)
            .Where(hs => hs.SharedWithId == sharedWithId && hs.Status == HikeShareStatus.Pending)
            .Where(HikeShareQueries.NotFromHiddenUser(hiddenUserIds))
            .OrderByDescending(hs => hs.CreatedAt)
            .Select(selector)
            .ToListAsync(ctoken);
    }

    public async Task<RepositoryResult<T>> GetPendingShareByIdentifierAsync<T>(int sharedWithId, string hikeIdentifier, int[] hiddenUserIds, Expression<Func<HikeShare, T>> selector, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        var share = await context.HikeShares
            .AsNoTracking()
            .Include(hs => hs.Hike)
            .Include(hs => hs.SharedBy)
            .Where(hs => hs.SharedWithId == sharedWithId && hs.Hike!.Identifier == hikeIdentifier && hs.Status == HikeShareStatus.Pending)
            .Where(HikeShareQueries.NotFromHiddenUser(hiddenUserIds))
            .Select(selector)
            .FirstOrDefaultAsync(ctoken);

        return share is null
            ? RepositoryResult<T>.NotFound()
            : RepositoryResult<T>.Success(share);
    }

    public async Task<RepositoryResult> AcceptHikeShareAsync(int hikeId, int sharedWithId, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        var sharedRequest = await context.HikeShares
            .FirstOrDefaultAsync(hs => hs.HikeId == hikeId && hs.SharedWithId == sharedWithId && hs.Status == HikeShareStatus.Pending, ctoken);

        if (sharedRequest == null)
            return RepositoryResult.NotFound();

        sharedRequest.Status = HikeShareStatus.Accepted;
        await context.SaveChangesAsync(ctoken);

        return RepositoryResult.Success();
    }

    public async Task<RepositoryResult> RejectHikeShareAsync(int hikeId, int sharedWithId, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        var sharedRequest = await context.HikeShares
            .FirstOrDefaultAsync(hs => hs.HikeId == hikeId && hs.SharedWithId == sharedWithId && hs.Status == HikeShareStatus.Pending, ctoken);

        if (sharedRequest == null)
            return RepositoryResult.NotFound();

        context.HikeShares.Remove(sharedRequest);
        await context.SaveChangesAsync(ctoken);

        return RepositoryResult.Success();
    }
}
