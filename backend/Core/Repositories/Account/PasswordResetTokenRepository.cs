// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Infrastructure.Data;
using Infrastructure.Data.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;

namespace Core.Repositories.Account;

public class PasswordResetTokenRepository : RepositoryBase, IPasswordResetTokenRepository
{
    public PasswordResetTokenRepository(
        IDbContextFactory<StigViddDbContext> dbContextFactory,
        ILogger<PasswordResetTokenRepository> logger)
        : base(dbContextFactory, logger)
    {
    }

    public Task<RepositoryResult<User>> GetUserByEmailAsync(string email, CancellationToken ctoken)
    {
        return QueryAsync(async context =>
        {
            // Case-insensitive: Keycloak lower-cases the address it stores, and a user typing
            // their own address back with different capitalisation is not a different person.
            var normalized = email.Trim().ToLowerInvariant();

            var user = await context.Users
                .AsNoTracking()
                .FirstOrDefaultAsync(u => u.Email.ToLower() == normalized, ctoken);

            return user is null
                ? RepositoryResult<User>.NotFound()
                : RepositoryResult<User>.Success(user);
        }, ctoken);
    }

    public Task<RepositoryResult> ReplaceOutstandingAsync(PasswordResetToken token, CancellationToken ctoken)
    {
        return QueryAsync(async context =>
        {
            var now = DateTime.UtcNow;

            var outstanding = await context.PasswordResetTokens
                .Where(t => t.UserId == token.UserId && t.ConsumedAt == null)
                .ToListAsync(ctoken);

            foreach (var previous in outstanding)
            {
                previous.ConsumedAt = now;
                previous.LastUpdatedAt = now;
            }

            context.PasswordResetTokens.Add(token);

            // One save: retiring the old links and issuing the new one must not be separable,
            // or a crash between them leaves two live links or none.
            await context.SaveChangesAsync(ctoken);

            return RepositoryResult.Success();
        }, ctoken);
    }

    public Task<RepositoryResult<PasswordResetToken>> GetByTokenHashAsync(string tokenHash, CancellationToken ctoken)
    {
        return QueryAsync(async context =>
        {
            var token = await context.PasswordResetTokens
                .AsNoTracking()
                .Include(t => t.User)
                .FirstOrDefaultAsync(t => t.TokenHash == tokenHash, ctoken);

            return token is null
                ? RepositoryResult<PasswordResetToken>.NotFound()
                : RepositoryResult<PasswordResetToken>.Success(token);
        }, ctoken);
    }

    public Task<RepositoryResult<PasswordResetToken>> GetLatestForUserAsync(int userId, CancellationToken ctoken)
    {
        return QueryAsync(async context =>
        {
            var token = await context.PasswordResetTokens
                .AsNoTracking()
                .Include(t => t.User)
                .Where(t => t.UserId == userId)
                .OrderByDescending(t => t.CreatedAt)
                .ThenByDescending(t => t.Id)
                .FirstOrDefaultAsync(ctoken);

            return token is null
                ? RepositoryResult<PasswordResetToken>.NotFound()
                : RepositoryResult<PasswordResetToken>.Success(token);
        }, ctoken);
    }

    public Task<RepositoryResult> ConsumeAsync(int tokenId, DateTime consumedAt, CancellationToken ctoken)
    {
        return QueryAsync(async context =>
        {
            var token = await context.PasswordResetTokens
                .FirstOrDefaultAsync(t => t.Id == tokenId, ctoken);

            if (token is null)
                return RepositoryResult.NotFound();

            token.ConsumedAt = consumedAt;
            token.LastUpdatedAt = consumedAt;

            await context.SaveChangesAsync(ctoken);

            return RepositoryResult.Success();
        }, ctoken);
    }
}
