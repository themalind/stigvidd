// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Infrastructure.Data;
using Infrastructure.Data.Entities;
using Microsoft.EntityFrameworkCore;

namespace Core.Repositories.Account;

// Any exception goes on to the caller.
public class EmailVerificationTokenRepository : IEmailVerificationTokenRepository
{
    private readonly IDbContextFactory<StigViddDbContext> _contextFactory;

    public EmailVerificationTokenRepository(IDbContextFactory<StigViddDbContext> contextFactory)
    {
        _contextFactory = contextFactory;
    }

    public async Task<User?> GetUserByEmailAsync(string email, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        // Case-insensitive: Keycloak lower-cases the address it stores, and a user typing
        // their own address back with different capitalisation is not a different person.
        var normalized = email.Trim().ToLowerInvariant();

        return await context.Users
            .AsNoTracking()
            .FirstOrDefaultAsync(u => u.Email.ToLower() == normalized, ctoken);
    }

    public async Task ReplaceOutstandingAsync(EmailVerificationToken token, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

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
    }

    public async Task<EmailVerificationToken?> GetByTokenHashAsync(string tokenHash, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        return await context.EmailVerificationTokens
            .AsNoTracking()
            .Include(t => t.User)
            .FirstOrDefaultAsync(t => t.TokenHash == tokenHash, ctoken);
    }

    public async Task<EmailVerificationToken?> GetLatestForUserAsync(int userId, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        return await context.EmailVerificationTokens
            .AsNoTracking()
            .Include(t => t.User)
            .Where(t => t.UserId == userId)
            .OrderByDescending(t => t.CreatedAt)
            .ThenByDescending(t => t.Id)
            .FirstOrDefaultAsync(ctoken);
    }

    public async Task<bool> ConsumeAsync(int tokenId, DateTime verifiedAt, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        var token = await context.EmailVerificationTokens
            .Include(t => t.User)
            .FirstOrDefaultAsync(t => t.Id == tokenId, ctoken);

        if (token is null)
            return false;

        token.ConsumedAt = verifiedAt;
        token.LastUpdatedAt = verifiedAt;

        // One save for both, so the row can never be consumed while its user still reads
        // unverified — which would strand the user with no way to ask for another mail.
        if (token.User is not null)
        {
            token.User.EmailVerifiedAt = verifiedAt;
            token.User.LastUpdatedAt = verifiedAt;
        }

        // keep-comment: not cancellable, since the login is enabled only if this returns
        await context.SaveChangesAsync(CancellationToken.None);

        return true;
    }

    // keep-comment: checked and counted in one statement, so parallel guesses cannot pass the limit
    public async Task<bool> TryUseAttemptAsync(int tokenId, int maxAttempts, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);
        var now = DateTime.UtcNow;

        var used = await context.EmailVerificationTokens
            .Where(t => t.Id == tokenId && t.Attempts < maxAttempts)
            .ExecuteUpdateAsync(
                setters => setters
                    .SetProperty(t => t.Attempts, t => t.Attempts + 1)
                    .SetProperty(t => t.LastUpdatedAt, now),
                ctoken);

        return used == 1;
    }
}
