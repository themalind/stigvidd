// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Infrastructure.Data;
using Infrastructure.Data.Entities;
using Infrastructure.Enums;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using System.Linq.Expressions;

namespace Core.Repositories.HikeShares;

public class HikeShareRecipientRepository : RepositoryBase, IHikeShareRecipientRepository
{
    public HikeShareRecipientRepository(IDbContextFactory<StigViddDbContext> dbContext, ILogger<HikeShareRecipientRepository> logger)
        : base(dbContext, logger)
    {
    }

    private static Expression<Func<HikeShare, bool>> NotFromHiddenUser(int[] hiddenUserIds)
    {
        return hs => hs.SharedById == null || !hiddenUserIds.Contains(hs.SharedById.Value);
    }

    public Task<RepositoryResult<IReadOnlyCollection<T>>> GetAllHikesSharedWithUserAsync<T>(string identifier, int[] hiddenUserIds, Expression<Func<HikeShare, T>> selector, CancellationToken ctoken)
    {
        return QueryAsync(async context =>
        {
            var hikes = await context.HikeShares
                .Include(hs => hs.Hike)
                .Where(hs => hs.SharedWith!.Identifier == identifier && hs.Status == HikeShareStatus.Accepted)
                .Where(NotFromHiddenUser(hiddenUserIds))
                .OrderBy(hs => hs.Hike!.Name)
                .Select(selector)
                .ToListAsync(ctoken);

            return RepositoryResult<IReadOnlyCollection<T>>.Success(hikes);
        }, ctoken);
    }

    public Task<RepositoryResult<bool>> HasHikeSharedWithUserAsync(int userId, int hikeId, CancellationToken ctoken)
    {
        return QueryAsync(async context =>
        {
            var exists = await context.HikeShares
                .AnyAsync(hs => hs.SharedWithId == userId && hs.HikeId == hikeId, ctoken);

            return RepositoryResult<bool>.Success(exists);
        }, ctoken);
    }

    public Task<RepositoryResult<bool>> IsAllowedToReshareHikeAsync(int userId, int hikeId, CancellationToken ctoken)
    {
        return QueryAsync(async context =>
        {
            var isAllowed = await context.HikeShares
                .Where(hs => hs.SharedWithId == userId && hs.HikeId == hikeId && hs.Status == HikeShareStatus.Accepted)
                .Select(hs => hs.AllowResharing)
                .FirstOrDefaultAsync(ctoken);

            return RepositoryResult<bool>.Success(isAllowed);
        }, ctoken);
    }

    public Task<RepositoryResult> DeleteHikeShareAsync(int hikeId, int userId, CancellationToken ctoken)
    {
        return QueryAsync(async context =>
        {
            var shares = await context.HikeShares
                .Where(hs => hs.SharedWithId == userId && hs.HikeId == hikeId && hs.Status == HikeShareStatus.Accepted)
                .ToListAsync(ctoken);

            context.HikeShares.RemoveRange(shares);
            await context.SaveChangesAsync(ctoken);

            return RepositoryResult.Success();
        }, ctoken);
    }

    public Task<RepositoryResult<IReadOnlyCollection<T>>> GetPendingSharesForUserAsync<T>(int sharedWithId, int[] hiddenUserIds, Expression<Func<HikeShare, T>> selector, CancellationToken ctoken)
    {
        return QueryAsync(async context =>
        {
            var pendingShares = await context.HikeShares
                .AsNoTracking()
                .Include(hs => hs.Hike) // exclude coordinates?
                .Include(hs => hs.SharedBy)
                .Where(hs => hs.SharedWithId == sharedWithId && hs.Status == HikeShareStatus.Pending)
                .Where(NotFromHiddenUser(hiddenUserIds))
                .OrderByDescending(hs => hs.CreatedAt)
                .Select(selector)
                .ToListAsync(ctoken);

            return RepositoryResult<IReadOnlyCollection<T>>.Success(pendingShares);
        }, ctoken);
    }

    public Task<RepositoryResult<T>> GetPendingShareByIdentifierAsync<T>(int sharedWithId, string hikeIdentifier, int[] hiddenUserIds, Expression<Func<HikeShare, T>> selector, CancellationToken ctoken)
    {
        return QueryAsync(async context =>
        {
            var share = await context.HikeShares
                .AsNoTracking()
                .Include(hs => hs.Hike)
                .Include(hs => hs.SharedBy)
                .Where(hs => hs.SharedWithId == sharedWithId && hs.Hike!.Identifier == hikeIdentifier && hs.Status == HikeShareStatus.Pending)
                .Where(NotFromHiddenUser(hiddenUserIds))
                .Select(selector)
                .FirstOrDefaultAsync(ctoken);

            if (share == null)
                return RepositoryResult<T>.NotFound();

            return RepositoryResult<T>.Success(share);
        }, ctoken);
    }

    public Task<RepositoryResult> AcceptHikeShareAsync(int hikeId, int sharedWithId, CancellationToken ctoken)
    {
        return QueryAsync(async context =>
        {
            var sharedRequest = await context.HikeShares
                .FirstOrDefaultAsync(hs => hs.HikeId == hikeId && hs.SharedWithId == sharedWithId && hs.Status == HikeShareStatus.Pending, ctoken);

            if (sharedRequest == null)
                return RepositoryResult.NotFound();

            sharedRequest.Status = HikeShareStatus.Accepted;
            await context.SaveChangesAsync(ctoken);

            return RepositoryResult.Success();
        }, ctoken);
    }

    public Task<RepositoryResult> RejectHikeShareAsync(int hikeId, int sharedWithId, CancellationToken ctoken)
    {
        return QueryAsync(async context =>
        {
            var sharedRequest = await context.HikeShares
                .FirstOrDefaultAsync(hs => hs.HikeId == hikeId && hs.SharedWithId == sharedWithId && hs.Status == HikeShareStatus.Pending, ctoken);

            if (sharedRequest == null)
                return RepositoryResult.NotFound();

            context.HikeShares.Remove(sharedRequest);
            await context.SaveChangesAsync(ctoken);

            return RepositoryResult.Success();
        }, ctoken);
    }
}
