// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Infrastructure.Data;
using Infrastructure.Data.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using System.Linq.Expressions;

namespace Core.Repositories.Account;

public class UserBlockRepository : RepositoryBase, IUserBlockRepository
{
    public UserBlockRepository(IDbContextFactory<StigViddDbContext> context, ILogger<UserBlockRepository> logger)
        : base(context, logger)
    {
    }

    public Task<RepositoryResult> BlockAsync(int blockerUserId, int blockedUserId, CancellationToken ctoken)
    {
        return QueryAsync(async context =>
        {
            try
            {
                var exists = await context.UserBlocks
                    .AnyAsync(ub => ub.BlockerUserId == blockerUserId && ub.BlockedUserId == blockedUserId, ctoken);

                if (exists)
                    return RepositoryResult.Success();

                await using var transaction = await context.Database.BeginTransactionAsync(ctoken);

                context.UserBlocks.Add(new UserBlock
                {
                    BlockerUserId = blockerUserId,
                    BlockedUserId = blockedUserId,
                });

                await context.SaveChangesAsync(ctoken);
                await EventBlockedOrganizer.LeaveAsync(context, blockerUserId, blockedUserId, ctoken);
                await transaction.CommitAsync(ctoken);

                return RepositoryResult.Success();
            }
            catch (DbUpdateException)
            {
                // keep-comment: a concurrent block of the same pair already reached the state asked for
                if (await context.UserBlocks.AnyAsync(ub => ub.BlockerUserId == blockerUserId && ub.BlockedUserId == blockedUserId, ctoken))
                    return RepositoryResult.Success();

                throw;
            }
        }, ctoken);
    }

    public Task<RepositoryResult> UnblockAsync(int blockerUserId, int blockedUserId, CancellationToken ctoken)
    {
        return QueryAsync(async context =>
        {
            var block = await context.UserBlocks
                .FirstOrDefaultAsync(ub => ub.BlockerUserId == blockerUserId && ub.BlockedUserId == blockedUserId, ctoken);

            if (block == null)
                return RepositoryResult.NotFound();

            context.UserBlocks.Remove(block);
            await context.SaveChangesAsync(ctoken);

            return RepositoryResult.Success();
        }, ctoken);
    }

    public Task<RepositoryResult<bool>> HasBlockedAsync(int blockerUserId, int blockedUserId, CancellationToken ctoken)
    {
        return QueryAsync(async context =>
        {
            var blocked = await context.UserBlocks
                .AnyAsync(ub => ub.BlockerUserId == blockerUserId && ub.BlockedUserId == blockedUserId, ctoken);

            return RepositoryResult<bool>.Success(blocked);
        }, ctoken);
    }

    public Task<RepositoryResult<int[]>> GetUsersWhoBlockedAsync(int blockedUserId, IReadOnlyCollection<int> candidateUserIds, CancellationToken ctoken)
    {
        return QueryAsync(async context =>
        {
            var blockers = await context.UserBlocks
                .Where(ub => ub.BlockedUserId == blockedUserId && candidateUserIds.Contains(ub.BlockerUserId))
                .Select(ub => ub.BlockerUserId)
                .ToArrayAsync(ctoken);

            return RepositoryResult<int[]>.Success(blockers);
        }, ctoken);
    }

    public Task<RepositoryResult<int[]>> GetHiddenUserIdsAsync(int userId, CancellationToken ctoken)
    {
        return QueryAsync(async context =>
        {
            var hidden = await context.UserBlocks
                .Where(ub => ub.BlockerUserId == userId)
                .Select(ub => ub.BlockedUserId)
                .ToArrayAsync(ctoken);

            return RepositoryResult<int[]>.Success(hidden);
        }, ctoken);
    }

    public Task<RepositoryResult<IReadOnlyCollection<T>>> GetBlockedByUserAsync<T>(
        int userId, Expression<Func<UserBlock, User, T>> selector, CancellationToken ctoken)
    {
        return QueryAsync(async context =>
        {
            var blocked = await context.UserBlocks
                .Where(ub => ub.BlockerUserId == userId)
                .OrderByDescending(ub => ub.CreatedAt)
                .Join(context.Users, ub => ub.BlockedUserId, u => u.Id, selector)
                .ToListAsync(ctoken);

            return RepositoryResult<IReadOnlyCollection<T>>.Success(blocked);
        }, ctoken);
    }
}
