// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Infrastructure.Data;
using Infrastructure.Data.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;

namespace Core.Repositories.Push;

public class UserPushTokenRepository : RepositoryBase, IUserPushTokenRepository
{
    public UserPushTokenRepository(IDbContextFactory<StigViddDbContext> dbContextFactory, ILogger<UserPushTokenRepository> logger)
        : base(dbContextFactory, logger)
    {
    }

    public Task<RepositoryResult<UserPushToken?>> GetByTokenAndUserAsync(string expoToken, int userId, CancellationToken ctoken)
    {
        return QueryAsync(async context =>
        {
            var token = await context.UserPushTokens
                .FirstOrDefaultAsync(t => t.ExpoToken == expoToken && t.UserId == userId, ctoken);

            return RepositoryResult<UserPushToken?>.Success(token);
        }, ctoken);
    }

    public Task<RepositoryResult> DeleteByTokenAsync(string expoToken, CancellationToken ctoken)
    {
        return QueryAsync(async context =>
        {
            var token = await context.UserPushTokens
                .FirstOrDefaultAsync(t => t.ExpoToken == expoToken, ctoken);

            if (token == null)
            {
                return RepositoryResult.Error();
            }

            context.UserPushTokens.Remove(token);
            await context.SaveChangesAsync(ctoken);

            return RepositoryResult.Success();
        }, ctoken);
    }

    public Task<RepositoryResult<IReadOnlyCollection<UserPushToken>>> GetTokensForUsersAsync(IReadOnlyCollection<int> userIds, CancellationToken ctoken)
    {
        return QueryAsync(async context =>
        {
            var tokens = await context.UserPushTokens
                .Where(t => userIds.Contains(t.UserId))
                .ToListAsync(ctoken);

            return RepositoryResult<IReadOnlyCollection<UserPushToken>>.Success(tokens);
        }, ctoken);
    }

    public Task<RepositoryResult> UpsertAsync(int userId, string expoToken, string platform, CancellationToken ctoken)
    {
        return QueryAsync(async context =>
        {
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

            return RepositoryResult.Success();
        }, ctoken);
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
