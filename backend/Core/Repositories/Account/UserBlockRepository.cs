// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Infrastructure.Data;
using Infrastructure.Data.Entities;
using Microsoft.EntityFrameworkCore;
using System.Linq.Expressions;

namespace Core.Repositories.Account;

// Returns the outcomes a caller can act on; any other exception goes on to the caller.
public class UserBlockRepository : IUserBlockRepository
{
    private readonly IDbContextFactory<StigViddDbContext> _contextFactory;

    public UserBlockRepository(IDbContextFactory<StigViddDbContext> contextFactory)
    {
        _contextFactory = contextFactory;
    }

    public async Task BlockAsync(int blockerUserId, int blockedUserId, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        if (await HasBlockedAsync(context, blockerUserId, blockedUserId, ctoken))
            return;

        try
        {
            await using var transaction = await context.Database.BeginTransactionAsync(ctoken);

            context.UserBlocks.Add(new UserBlock
            {
                BlockerUserId = blockerUserId,
                BlockedUserId = blockedUserId,
            });

            await context.SaveChangesAsync(ctoken);
            await EventBlockedOrganizer.LeaveAsync(context, blockerUserId, blockedUserId, ctoken);
            await transaction.CommitAsync(ctoken);
        }
        catch (DbUpdateException)
        {
            // keep-comment: a concurrent block of the same pair already reached the state asked for
            if (await HasBlockedAsync(context, blockerUserId, blockedUserId, ctoken))
                return;

            throw;
        }
    }

    public async Task<RepositoryResult> UnblockAsync(int blockerUserId, int blockedUserId, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        var block = await context.UserBlocks
            .FirstOrDefaultAsync(ub => ub.BlockerUserId == blockerUserId && ub.BlockedUserId == blockedUserId, ctoken);

        if (block == null)
            return RepositoryResult.NotFound();

        context.UserBlocks.Remove(block);
        await context.SaveChangesAsync(ctoken);

        return RepositoryResult.Success();
    }

    public async Task<bool> HasBlockedAsync(int blockerUserId, int blockedUserId, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        return await HasBlockedAsync(context, blockerUserId, blockedUserId, ctoken);
    }

    private static Task<bool> HasBlockedAsync(StigViddDbContext context, int blockerUserId, int blockedUserId, CancellationToken ctoken)
    {
        return context.UserBlocks
            .AnyAsync(ub => ub.BlockerUserId == blockerUserId && ub.BlockedUserId == blockedUserId, ctoken);
    }

    public async Task<int[]> GetUsersWhoBlockedAsync(int blockedUserId, IReadOnlyCollection<int> candidateUserIds, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        return await context.UserBlocks
            .Where(ub => ub.BlockedUserId == blockedUserId && candidateUserIds.Contains(ub.BlockerUserId))
            .Select(ub => ub.BlockerUserId)
            .ToArrayAsync(ctoken);
    }

    public async Task<int[]> GetHiddenUserIdsAsync(int userId, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        return await context.UserBlocks
            .Where(ub => ub.BlockerUserId == userId)
            .Select(ub => ub.BlockedUserId)
            .ToArrayAsync(ctoken);
    }

    public async Task<IReadOnlyCollection<T>> GetBlockedByUserAsync<T>(
        int userId, Expression<Func<UserBlock, User, T>> selector, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        return await context.UserBlocks
            .Where(ub => ub.BlockerUserId == userId)
            .OrderByDescending(ub => ub.CreatedAt)
            .Join(context.Users, ub => ub.BlockedUserId, u => u.Id, selector)
            .ToListAsync(ctoken);
    }
}
