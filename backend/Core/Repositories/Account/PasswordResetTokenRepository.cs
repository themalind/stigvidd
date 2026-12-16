// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Infrastructure.Data;
using Infrastructure.Data.Entities;
using Microsoft.EntityFrameworkCore;

namespace Core.Repositories.Account;

// Any exception goes on to the caller.
public class PasswordResetTokenRepository : IPasswordResetTokenRepository
{
    private readonly IDbContextFactory<StigViddDbContext> _contextFactory;

    public PasswordResetTokenRepository(IDbContextFactory<StigViddDbContext> contextFactory)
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

    public async Task ReplaceOutstandingAsync(PasswordResetToken token, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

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
    }

    public async Task<PasswordResetToken?> GetByTokenHashAsync(string tokenHash, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        return await context.PasswordResetTokens
            .AsNoTracking()
            .Include(t => t.User)
            .FirstOrDefaultAsync(t => t.TokenHash == tokenHash, ctoken);
    }

    public async Task<PasswordResetToken?> GetLatestForUserAsync(int userId, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        return await context.PasswordResetTokens
            .AsNoTracking()
            .Include(t => t.User)
            .Where(t => t.UserId == userId)
            .OrderByDescending(t => t.CreatedAt)
            .ThenByDescending(t => t.Id)
            .FirstOrDefaultAsync(ctoken);
    }

    public async Task<bool> ConsumeAsync(int tokenId, DateTime consumedAt, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        var token = await context.PasswordResetTokens
            .FirstOrDefaultAsync(t => t.Id == tokenId, ctoken);

        if (token is null)
            return false;

        token.ConsumedAt = consumedAt;
        token.LastUpdatedAt = consumedAt;

        await context.SaveChangesAsync(ctoken);

        return true;
    }
}
