// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Infrastructure.Data;
using Infrastructure.Data.Entities;
using Microsoft.EntityFrameworkCore;
using System.Linq.Expressions;

namespace Core.Repositories.Account;

// Returns the outcomes a caller can act on; any other exception goes on to the caller.
public class UserRepository : IUserRepository
{
    private const int MaxSearchResults = 50;
    private const int MaxAdminMatches = 10;

    private readonly IDbContextFactory<StigViddDbContext> _contextFactory;

    public UserRepository(IDbContextFactory<StigViddDbContext> contextFactory)
    {
        _contextFactory = contextFactory;
    }

    public async Task<RepositoryResult<T>> GetUserBySubjectAsync<T>(string subjectId, Expression<Func<User, T>> selector, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        var result = await context.Users
            .AsNoTracking()
            .Where(u => u.SubjectId == subjectId)
            .Select(selector)
            .FirstOrDefaultAsync(ctoken);

        return result is null
            ? RepositoryResult<T>.NotFound()
            : RepositoryResult<T>.Success(result);
    }

    public async Task<RepositoryResult<int>> GetUserIdByIdentifierAsync(string identifier, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        var userId = await context.Users
            .AsNoTracking()
            .Where(u => u.Identifier == identifier)
            .Select(u => (int?)u.Id)
            .FirstOrDefaultAsync(ctoken);

        return userId is null
            ? RepositoryResult<int>.NotFound()
            : RepositoryResult<int>.Success(userId.Value);
    }

    public async Task<RepositoryResult<T>> GetUserByIdentifierAsync<T>(string identifier, Expression<Func<User, T>> selector, CancellationToken ctoken)
        where T : class
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        var result = await context.Users
            .AsNoTracking()
            .Where(u => u.Identifier == identifier)
            .Select(selector)
            .FirstOrDefaultAsync(ctoken);

        return result is null
            ? RepositoryResult<T>.NotFound()
            : RepositoryResult<T>.Success(result);
    }

    public async Task<RepositoryResult<T>> GetUserByNickNameAsync<T>(string nickName, Expression<Func<User, T>> selector, CancellationToken ctoken)
        where T : class
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        var result = await context.Users
            .AsNoTracking()
            .Where(u => u.NickName == nickName)
            .Select(selector)
            .FirstOrDefaultAsync(ctoken);

        return result is null
            ? RepositoryResult<T>.NotFound()
            : RepositoryResult<T>.Success(result);
    }

    public async Task<IReadOnlyList<T>> FindUsersByNickNameOrEmailAsync<T>(string query, Expression<Func<User, T>> selector, CancellationToken ctoken)
    {
        var text = query.Trim().ToLowerInvariant();

        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        return await context.Users
            .AsNoTracking()
            .Where(u => u.NickName.ToLower() == text || u.Email.ToLower() == text)
            .OrderBy(u => u.NickName)
            .Take(MaxAdminMatches)
            .Select(selector)
            .ToListAsync(ctoken);
    }

    public async Task<IReadOnlyCollection<T>> FindUsersByNickNameAsync<T>(
        string nickName,
        string excludeUserIdentifier,
        int[] hiddenUserIds,
        Expression<Func<User, T>> selector,
        CancellationToken ctoken)
    {
        var text = nickName.ToLowerInvariant();

        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        return await context.Users
            .AsNoTracking()
            .Where(u => u.Identifier != excludeUserIdentifier && u.NickName.ToLower().Contains(text))
            .Where(u => !hiddenUserIds.Contains(u.Id))
            .OrderBy(u => u.NickName.Length)
            .ThenBy(u => u.NickName)
            .Take(MaxSearchResults)
            .Select(selector)
            .ToListAsync(ctoken);
    }

    public async Task<bool> NickNameExistsAsync(string nickName, CancellationToken ctoken)
    {
        var text = nickName.ToLowerInvariant();

        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        return await context.Users.AnyAsync(u => u.NickName.ToLower() == text, ctoken);
    }

    public async Task<IReadOnlyCollection<T>> GetFavoritesByUserIdentifierAsync<T>(string userIdentifier, Expression<Func<Trail, T>> selector, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        return await context.Users
            .AsNoTracking()
            .Where(u => u.Identifier == userIdentifier)
            .SelectMany(u => u.MyFavorites!)
            .OrderBy(t => t.Name)
            .Select(selector)
            .ToListAsync(ctoken);
    }

    public async Task<IReadOnlyCollection<T>> GetWishListByUserIdentifierAsync<T>(string userIdentifier, Expression<Func<Trail, T>> selector, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        return await context.Users
            .AsNoTracking()
            .Where(u => u.Identifier == userIdentifier)
            .SelectMany(u => u.MyWishList!)
            .OrderBy(t => t.Name)
            .Select(selector)
            .ToListAsync(ctoken);
    }

    public async Task<RepositoryResult> CreateUserAsync(User user, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        context.Users.Add(user);

        try
        {
            // keep-comment: not cancellable, since registration removes the Keycloak account if this throws
            await context.SaveChangesAsync(CancellationToken.None);
        }
        catch (DbUpdateException ex) when (UniqueViolation.Is(ex))
        {
            return RepositoryResult.Conflict();
        }

        return RepositoryResult.Success();
    }

    public async Task<RepositoryResult<T>> AddTrailToUserFavoritesListAsync<T>(string userIdentifier, string trailIdentifier, Expression<Func<Trail, T>> selector, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        var user = await context.Users
            .Include(u => u.MyFavorites)
            .FirstOrDefaultAsync(u => u.Identifier == userIdentifier, ctoken);

        if (user is null)
            return RepositoryResult<T>.NotFound();

        return await AddTrailAsync(context, user.MyFavorites ??= [], trailIdentifier, selector, ctoken);
    }

    public async Task<RepositoryResult<T>> AddTrailToUserWishListAsync<T>(string userIdentifier, string trailIdentifier, Expression<Func<Trail, T>> selector, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        var user = await context.Users
            .Include(u => u.MyWishList)
            .FirstOrDefaultAsync(u => u.Identifier == userIdentifier, ctoken);

        if (user is null)
            return RepositoryResult<T>.NotFound();

        return await AddTrailAsync(context, user.MyWishList ??= [], trailIdentifier, selector, ctoken);
    }

    private static async Task<RepositoryResult<T>> AddTrailAsync<T>(
        StigViddDbContext context, ICollection<Trail> list, string trailIdentifier, Expression<Func<Trail, T>> selector, CancellationToken ctoken)
    {
        var trail = await context.Trails
            .FirstOrDefaultAsync(t => t.Identifier == trailIdentifier, ctoken);

        if (trail is null)
            return RepositoryResult<T>.NotFound();

        if (list.Any(t => t.Identifier == trailIdentifier))
            return RepositoryResult<T>.Conflict();

        list.Add(trail);

        try
        {
            await context.SaveChangesAsync(ctoken);
        }
        catch (DbUpdateException ex) when (UniqueViolation.Is(ex))
        {
            return RepositoryResult<T>.Conflict();
        }

        var result = await context.Trails
            .AsNoTracking()
            .Where(t => t.Identifier == trailIdentifier)
            .Select(selector)
            .FirstOrDefaultAsync(ctoken);

        return result is null
            ? RepositoryResult<T>.NotFound()
            : RepositoryResult<T>.Success(result);
    }

    public async Task<RepositoryResult> RemoveTrailFromUserFavoritesListAsync(string userIdentifier, string trailIdentifier, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        var user = await context.Users
            .Include(u => u.MyFavorites)
            .FirstOrDefaultAsync(u => u.Identifier == userIdentifier, ctoken);

        return await RemoveTrailAsync(context, user?.MyFavorites, trailIdentifier, ctoken);
    }

    public async Task<RepositoryResult> RemoveTrailFromUserWishListAsync(string userIdentifier, string trailIdentifier, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        var user = await context.Users
            .Include(u => u.MyWishList)
            .FirstOrDefaultAsync(u => u.Identifier == userIdentifier, ctoken);

        return await RemoveTrailAsync(context, user?.MyWishList, trailIdentifier, ctoken);
    }

    private static async Task<RepositoryResult> RemoveTrailAsync(
        StigViddDbContext context, ICollection<Trail>? list, string trailIdentifier, CancellationToken ctoken)
    {
        var trail = list?.FirstOrDefault(t => t.Identifier == trailIdentifier);

        if (list is null || trail is null)
            return RepositoryResult.NotFound();

        list.Remove(trail);
        await context.SaveChangesAsync(ctoken);

        return RepositoryResult.Success();
    }

    // Hands back the hand-overs, so the service pushes about them after commit. keep-comment: a banned organizer's upcoming events are handed over in the ban's transaction
    public async Task<RepositoryResult<IReadOnlyList<HandOverOutcome>>> BanUserAsync(string identifier, string bannedBy, string? bannedReason, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        try
        {
            await using var transaction = await context.Database.BeginTransactionAsync(ctoken);

            var user = await context.Users
                .Where(u => u.Identifier == identifier)
                .Select(u => new { u.Id, IsBanned = u.Bans.Any(b => b.LiftedAt == null) })
                .FirstOrDefaultAsync(ctoken);

            if (user is null)
                return RepositoryResult<IReadOnlyList<HandOverOutcome>>.NotFound();

            if (user.IsBanned)
                return RepositoryResult<IReadOnlyList<HandOverOutcome>>.Conflict();

            context.UserBans.Add(new UserBan
            {
                UserId = user.Id,
                BannedBy = bannedBy,
                Reason = bannedReason,
            });

            await context.SaveChangesAsync(ctoken);
            var handOvers = await EventHandOver.RunForBannedAsync(context, user.Id, ctoken);
            await transaction.CommitAsync(ctoken);

            return RepositoryResult<IReadOnlyList<HandOverOutcome>>.Success(handOvers);
        }
        catch (DbUpdateException)
        {
            if (await context.UserBans.AnyAsync(b => b.User != null && b.User.Identifier == identifier && b.LiftedAt == null, ctoken))
                return RepositoryResult<IReadOnlyList<HandOverOutcome>>.Conflict();

            throw;
        }
    }

    public async Task<RepositoryResult> UnbanUserAsync(string identifier, string liftedBy, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        var user = await context.Users
            .Include(u => u.Bans.Where(b => b.LiftedAt == null))
            .FirstOrDefaultAsync(u => u.Identifier == identifier, ctoken);

        if (user is null)
            return RepositoryResult.NotFound();

        if (user.Bans.Count == 0)
            return RepositoryResult.Conflict();

        foreach (var ban in user.Bans)
        {
            ban.LiftedAt = DateTime.UtcNow;
            ban.LiftedBy = liftedBy;
        }

        await context.SaveChangesAsync(ctoken);

        return RepositoryResult.Success();
    }
}
