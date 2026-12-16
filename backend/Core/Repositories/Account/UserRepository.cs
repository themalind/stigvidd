// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Infrastructure.Data;
using Infrastructure.Data.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using System.Linq.Expressions;

namespace Core.Repositories.Account;

public class UserRepository : RepositoryBase, IUserRepository
{
    public UserRepository(IDbContextFactory<StigViddDbContext> context, ILogger<UserRepository> logger)
        : base(context, logger)
    {
    }

    public Task<RepositoryResult<T>> GetUserBySubjectAsync<T>(string subjectId, Expression<Func<User, T>> selector, CancellationToken ctoken)
    {
        return QueryAsync(async context =>
        {
            var result = await context.Users
                .AsNoTracking()
                .Where(u => u.SubjectId == subjectId)
                .Select(selector)
                .FirstOrDefaultAsync(ctoken);

            return result is null
                ? RepositoryResult<T>.NotFound()
                : RepositoryResult<T>.Success(result);
        }, ctoken);
    }

    public Task<RepositoryResult<int>> GetUserIdByIdentifierAsync(string identifier, CancellationToken ctoken)
    {
        return QueryAsync(async context =>
        {
            var userId = await context.Users
                .AsNoTracking()
                .Where(u => u.Identifier == identifier)
                .Select(u => (int?)u.Id)
                .FirstOrDefaultAsync(ctoken);

            return userId is null
                ? RepositoryResult<int>.NotFound()
                : RepositoryResult<int>.Success(userId.Value);
        }, ctoken);
    }

    public Task<RepositoryResult<T>> GetUserByIdentifierAsync<T>(string identifier, Expression<Func<User, T>> selector, CancellationToken ctoken)
    {
        return QueryAsync(async context =>
        {
            var result = await context.Users
                .AsNoTracking()
                .Where(u => u.Identifier == identifier)
                .Select(selector)
                .FirstOrDefaultAsync(ctoken);

            return result is null
                ? RepositoryResult<T>.NotFound()
                : RepositoryResult<T>.Success(result);
        }, ctoken);
    }

    public Task<RepositoryResult<T>> GetUserByNickNameAsync<T>(string nickName, Expression<Func<User, T>> selector, CancellationToken ctoken)
    {
        return QueryAsync(async context =>
        {
            var results = await context.Users
                .AsNoTracking()
                .Where(u => u.NickName == nickName)
                .Select(selector)
                .FirstOrDefaultAsync(ctoken);

            return results is null || results is 0
                ? RepositoryResult<T>.NotFound()
                : RepositoryResult<T>.Success(results);
        }, ctoken);
    }

    public Task<RepositoryResult<IReadOnlyCollection<T>>> FindUsersByNickNameAsync<T>(
        string nickName, 
        string excludeUserIdentifier, 
        int[] hiddenUserIds, 
        Expression<Func<User, T>> selector, 
        CancellationToken ctoken)
    {
        return QueryAsync(async context =>
        {
            var results = await context.Users
                .AsNoTracking()
                .Where(u => u.Identifier != excludeUserIdentifier && EF.Functions.ILike(u.NickName, $"%{nickName}%"))
                .Where(u => !hiddenUserIds.Contains(u.Id))
                .Select(selector)
                .ToListAsync(ctoken);

            return results is null || results.Count == 0
                ? RepositoryResult<IReadOnlyCollection<T>>.NotFound()
                : RepositoryResult<IReadOnlyCollection<T>>.Success(results);
        }, ctoken);
    }

    public Task<RepositoryResult> CheckUserNicknameAvaliability(string nickname, CancellationToken ctoken)
    {
        return QueryAsync(async context =>
        {
            var exists = await context.Users
                .AsNoTracking()
                .AnyAsync(u => u.NickName == nickname, ctoken);

            return exists ? RepositoryResult.Conflict() : RepositoryResult.Success();
        }, ctoken);
    }

    public Task<RepositoryResult<IReadOnlyCollection<T>>> GetFavoritesByUserIdentifierAsync<T>(string userIdentifier, Expression<Func<Trail, T>> selector, CancellationToken ctoken)
    {
        return QueryAsync(async context =>
        {
            var items = await context.Users
                .AsNoTracking()
                .Where(u => u.Identifier == userIdentifier)
                .SelectMany(u => u.MyFavorites!)
                .OrderBy(t => t.Name)
                .Select(selector)
                .ToListAsync(ctoken);

            return RepositoryResult<IReadOnlyCollection<T>>.Success(items);
        }, ctoken);
    }

    public Task<RepositoryResult<IReadOnlyCollection<T>>> GetWishListByUserIdentifierAsync<T>(string userIdentifier, Expression<Func<Trail, T>> selector, CancellationToken ctoken)
    {
        return QueryAsync(async context =>
        {
            var items = await context.Users
                .AsNoTracking()
                .Where(u => u.Identifier == userIdentifier)
                .SelectMany(u => u.MyWishList!)
                .OrderBy(t => t.Name)
                .Select(selector)
                .ToListAsync(ctoken);

            return RepositoryResult<IReadOnlyCollection<T>>.Success(items);
        }, ctoken);
    }

    public Task<RepositoryResult<bool>> CheckForUsername(string username, CancellationToken ctoken)
    {
        return QueryAsync(async context =>
        {
            var exists = await context.Users
                .AsNoTracking()
                .AnyAsync(u => u.NickName == username, ctoken);

            return RepositoryResult<bool>.Success(exists);
        }, ctoken);
    }

    public Task<RepositoryResult<User>> CreateUserAsync(User user, CancellationToken ctoken)
    {
        return QueryAsync(async context =>
        {
            context.Users.Add(user);
            await context.SaveChangesAsync(ctoken);

            return RepositoryResult<User>.Success(user);
        }, ctoken);
    }

    public Task<RepositoryResult<T>> AddTrailToUserFavoritesListAsync<T>(string userIdentifier, string trailIdentifier, Expression<Func<Trail, T>> selector, CancellationToken ctoken)
    {
        return QueryAsync(async context =>
        {
            var user = await context.Users
                .Include(u => u.MyFavorites)
                .FirstOrDefaultAsync(u => u.Identifier == userIdentifier, ctoken);

            if (user is null)
                return RepositoryResult<T>.NotFound();

            var trail = await context.Trails
                .FirstOrDefaultAsync(t => t.Identifier == trailIdentifier, ctoken);

            if (trail is null)
                return RepositoryResult<T>.NotFound();

            user.MyFavorites ??= [];

            if (user.MyFavorites.Any(f => f.Identifier == trailIdentifier))
                return RepositoryResult<T>.Conflict();

            user.MyFavorites.Add(trail);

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
        }, ctoken);
    }

    public Task<RepositoryResult<T>> AddTrailToUserWishListAsync<T>(string userIdentifier, string trailIdentifier, Expression<Func<Trail, T>> selector, CancellationToken ctoken)
    {
        return QueryAsync(async context =>
        {
            var user = await context.Users
                .Include(u => u.MyWishList)
                .FirstOrDefaultAsync(u => u.Identifier == userIdentifier, ctoken);

            if (user is null)
                return RepositoryResult<T>.NotFound();

            var trail = await context.Trails
                .FirstOrDefaultAsync(t => t.Identifier == trailIdentifier, ctoken);

            if (trail is null)
                return RepositoryResult<T>.NotFound();

            user.MyWishList ??= [];

            if (user.MyWishList.Any(t => t.Identifier == trailIdentifier))
                return RepositoryResult<T>.Conflict();

            user.MyWishList.Add(trail);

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
        }, ctoken);
    }

    public Task<RepositoryResult> RemoveTrailFromUserFavoritesListAsync(string userIdentifier, string trailIdentifier, CancellationToken ctoken)
    {
        return QueryAsync(async context =>
        {
            var user = await context.Users
                .Include(u => u.MyFavorites)
                .FirstOrDefaultAsync(u => u.Identifier == userIdentifier, ctoken);

            if (user is null || !(user.MyFavorites?.Any() ?? false))
                return RepositoryResult.NotFound();

            var trail = user.MyFavorites.FirstOrDefault(t => t.Identifier == trailIdentifier);

            if (trail is null)
                return RepositoryResult.NotFound();

            user.MyFavorites.Remove(trail);
            await context.SaveChangesAsync(ctoken);

            return RepositoryResult.Success();
        }, ctoken);
    }

    public Task<RepositoryResult> RemoveTrailFromUserWishListAsync(string userIdentifier, string trailIdentifier, CancellationToken ctoken)
    {
        return QueryAsync(async context =>
        {
            var user = await context.Users
                .Include(u => u.MyWishList)
                .FirstOrDefaultAsync(u => u.Identifier == userIdentifier, ctoken);

            if (user is null || !(user.MyWishList?.Any() ?? false))
                return RepositoryResult.NotFound();

            var trail = user.MyWishList.FirstOrDefault(t => t.Identifier == trailIdentifier);

            if (trail is null)
                return RepositoryResult.NotFound();

            user.MyWishList.Remove(trail);
            await context.SaveChangesAsync(ctoken);

            return RepositoryResult.Success();
        }, ctoken);
    }

    // Hands back the hand-overs, so the service pushes about them after commit. keep-comment: a banned organizer's upcoming events are handed over in the ban's transaction
    public Task<RepositoryResult<IReadOnlyList<HandOverOutcome>>> BanUserAsync(string identifier, string bannedBy, string? bannedReason, CancellationToken ctoken)
    {
        return QueryAsync(async context =>
        {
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
        }, ctoken);
    }

    public Task<RepositoryResult> UnbanUserAsync(string identifier, string liftedBy, CancellationToken ctoken)
    {
        return QueryAsync(async context =>
        {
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
        }, ctoken);
    }
}
