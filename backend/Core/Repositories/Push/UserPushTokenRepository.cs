// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Infrastructure.Data;
using Infrastructure.Data.Entities;
using Microsoft.EntityFrameworkCore;

namespace Core.Repositories.Push;

// Returns the outcomes a caller can act on; any other exception goes on to the caller.
public class UserPushTokenRepository : IUserPushTokenRepository
{
    private readonly IDbContextFactory<StigViddDbContext> _contextFactory;

    public UserPushTokenRepository(IDbContextFactory<StigViddDbContext> contextFactory)
    {
        _contextFactory = contextFactory;
    }

    public async Task<UserPushToken?> GetByTokenAndUserAsync(string expoToken, int userId, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        return await context.UserPushTokens
            .FirstOrDefaultAsync(t => t.ExpoToken == expoToken && t.UserId == userId, ctoken);
    }

    public async Task DeleteByTokenAsync(string expoToken, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        var token = await context.UserPushTokens
            .FirstOrDefaultAsync(t => t.ExpoToken == expoToken, ctoken);

        if (token is null)
            return;

        context.UserPushTokens.Remove(token);
        await context.SaveChangesAsync(ctoken);
    }

    public async Task<IReadOnlyCollection<UserPushToken>> GetTokensForUsersAsync(IReadOnlyCollection<int> userIds, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        return await context.UserPushTokens
            .Where(t => userIds.Contains(t.UserId))
            .ToListAsync(ctoken);
    }

    public async Task UpsertAsync(int userId, string expoToken, string platform, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        try
        {
            await SaveTokenAsync(context, userId, expoToken, platform, ctoken);
        }
        catch (DbUpdateException ex) when (UniqueViolation.Is(ex))
        {
            // keep-comment: unique ExpoToken; a concurrent request inserted it first, so the retry updates that row.
            context.ChangeTracker.Clear();
            await SaveTokenAsync(context, userId, expoToken, platform, ctoken);
        }
    }

    private static async Task SaveTokenAsync(StigViddDbContext context, int userId, string expoToken, string platform, CancellationToken ctoken)
    {
        var token = await context.UserPushTokens
            .FirstOrDefaultAsync(t => t.ExpoToken == expoToken, ctoken);

        if (token == null)
        {
            context.UserPushTokens.Add(new UserPushToken
            {
                ExpoToken = expoToken,
                UserId = userId,
                Platform = platform
            });
        }
        else
        {
            token.UserId = userId;
            token.Platform = platform;
        }

        await context.SaveChangesAsync(ctoken);
    }
}
