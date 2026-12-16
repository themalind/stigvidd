// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Infrastructure.Data;
using Infrastructure.Data.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;

namespace Core.Repositories.Account;

public class EmailVerificationTokenRepository : RepositoryBase, IEmailVerificationTokenRepository
{
    public EmailVerificationTokenRepository(
        IDbContextFactory<StigViddDbContext> dbContextFactory,
        ILogger<EmailVerificationTokenRepository> logger)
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

    public Task<RepositoryResult> ReplaceOutstandingAsync(EmailVerificationToken token, CancellationToken ctoken)
    {
        return QueryAsync(async context =>
        {
            var now = DateTime.UtcNow;

            var outstanding = await context.EmailVerificationTokens
                .Where(t => t.UserId == token.UserId && t.ConsumedAt == null)
                .ToListAsync(ctoken);

            foreach (var previous in outstanding)
            {
                previous.ConsumedAt = now;
                previous.LastUpdatedAt = now;
            }

            context.EmailVerificationTokens.Add(token);
            await context.SaveChangesAsync(ctoken);

            return RepositoryResult.Success();
        }, ctoken);
    }

    public Task<RepositoryResult<EmailVerificationToken>> GetByTokenHashAsync(string tokenHash, CancellationToken ctoken)
    {
        return QueryAsync(async context =>
        {
            var token = await context.EmailVerificationTokens
                .AsNoTracking()
                .Include(t => t.User)
                .FirstOrDefaultAsync(t => t.TokenHash == tokenHash, ctoken);

            return token is null
                ? RepositoryResult<EmailVerificationToken>.NotFound()
                : RepositoryResult<EmailVerificationToken>.Success(token);
        }, ctoken);
    }

    public Task<RepositoryResult<EmailVerificationToken>> GetLatestForUserAsync(int userId, CancellationToken ctoken)
    {
        return QueryAsync(async context =>
        {
            var token = await context.EmailVerificationTokens
                .AsNoTracking()
                .Include(t => t.User)
                .Where(t => t.UserId == userId)
                .OrderByDescending(t => t.CreatedAt)
                .ThenByDescending(t => t.Id)
                .FirstOrDefaultAsync(ctoken);

            return token is null
                ? RepositoryResult<EmailVerificationToken>.NotFound()
                : RepositoryResult<EmailVerificationToken>.Success(token);
        }, ctoken);
    }

    public Task<RepositoryResult> ConsumeAsync(int tokenId, DateTime verifiedAt, CancellationToken ctoken)
    {
        return QueryAsync(async context =>
        {
            var token = await context.EmailVerificationTokens
                .Include(t => t.User)
                .FirstOrDefaultAsync(t => t.Id == tokenId, ctoken);

            if (token is null)
                return RepositoryResult.NotFound();

            token.ConsumedAt = verifiedAt;
            token.LastUpdatedAt = verifiedAt;

            // One save for both, so the row can never be consumed while its user still reads
            // unverified — which would strand the user with no way to ask for another mail.
            if (token.User is not null)
            {
                token.User.EmailVerifiedAt = verifiedAt;
                token.User.LastUpdatedAt = verifiedAt;
            }

            await context.SaveChangesAsync(ctoken);

            return RepositoryResult.Success();
        }, ctoken);
    }

    public Task<RepositoryResult<int>> IncrementAttemptsAsync(int tokenId, CancellationToken ctoken)
    {
        return QueryAsync(async context =>
        {
            var token = await context.EmailVerificationTokens
                .FirstOrDefaultAsync(t => t.Id == tokenId, ctoken);

            if (token is null)
                return RepositoryResult<int>.NotFound();

            token.Attempts += 1;
            token.LastUpdatedAt = DateTime.UtcNow;

            await context.SaveChangesAsync(ctoken);

            return RepositoryResult<int>.Success(token.Attempts);
        }, ctoken);
    }
}
