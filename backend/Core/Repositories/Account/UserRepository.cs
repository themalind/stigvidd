// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Infrastructure.Data;
using Infrastructure.Data.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using System.Linq.Expressions;

namespace Core.Repositories.Account;

public class UserRepository : IUserRepository
{
    // keep-comment: an exact nickname or e-mail matches one account; this only bounds the odd case-only twin
    private const int MaxAdminMatches = 10;

    private readonly IDbContextFactory<StigViddDbContext> _context;
    private readonly ILogger<UserRepository> _logger;

    public UserRepository(IDbContextFactory<StigViddDbContext> context, ILogger<UserRepository> logger)
    {
        _context = context;
        _logger = logger;
    }

    public async Task<RepositoryResult<T>> GetUserBySubjectAsync<T>(string subjectId, Expression<Func<User, T>> selector, CancellationToken ctoken)
    {
        try
        {
            using var context = await _context.CreateDbContextAsync(ctoken);

            return await SingleUserAsync(context.Users.AsNoTracking().Where(u => u.SubjectId == subjectId).Select(selector), ctoken);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "UserRepository: GetUserBySubjectAsync -> Something went wrong when fetching user with subject id {subjectId}.", subjectId);
            return RepositoryResult<T>.Error();
        }
    }

    public async Task<RepositoryResult<int>> GetUserIdByIdentifierAsync(string identifier, CancellationToken ctoken)
    {
        try
        {
            using var context = await _context.CreateDbContextAsync(ctoken);

            var userId = await context.Users
                .AsNoTracking()
                .Where(u => u.Identifier == identifier)
                .Select(u => (int?)u.Id)
                .FirstOrDefaultAsync(ctoken);

            return userId is null
                ? RepositoryResult<int>.NotFound()
                : RepositoryResult<int>.Success(userId.Value);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "UserRepository: GetUserIdByIdentifierAsync -> Something went wrong when fetching user ID with identifier {identifier}.", identifier);
            return RepositoryResult<int>.Error();
        }
    }

    public async Task<RepositoryResult<T>> GetUserByIdentifierAsync<T>(string identifier, Expression<Func<User, T>> selector, CancellationToken ctoken)
    {
        try
        {
            using var context = await _context.CreateDbContextAsync(ctoken);

            return await SingleUserAsync(context.Users.AsNoTracking().Where(u => u.Identifier == identifier).Select(selector), ctoken);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "UserRepository: GetUserByIdentifierAsync -> Something went wrong when fetching user with identifier {identifier}.", identifier);
            return RepositoryResult<T>.Error();
        }
    }

    public async Task<RepositoryResult<T>> GetUserByNickNameAsync<T>(string nickName, Expression<Func<User, T>> selector, CancellationToken ctoken)
    {
        try
        {
            using var context = await _context.CreateDbContextAsync(ctoken);

            return await SingleUserAsync(context.Users.AsNoTracking().Where(u => u.NickName == nickName).Select(selector), ctoken);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "UserRepository: GetUserByNickNameAsync -> Something went wrong when fetching a user by nickname.");
            return RepositoryResult<T>.Error();
        }
    }

    public async Task<RepositoryResult<IReadOnlyList<T>>> FindUsersByNickNameOrEmailAsync<T>(string query, Expression<Func<User, T>> selector, CancellationToken ctoken)
    {
        try
        {
            using var context = await _context.CreateDbContextAsync(ctoken);

            var lowered = query.Trim().ToLowerInvariant();
            var matches = await context.Users
                .AsNoTracking()
                .Where(u => u.NickName.ToLower() == lowered || u.Email.ToLower() == lowered)
                .OrderBy(u => u.NickName)
                .Take(MaxAdminMatches)
                .Select(selector)
                .ToListAsync(ctoken);

            return RepositoryResult<IReadOnlyList<T>>.Success(matches);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "UserRepository: FindUsersByNickNameOrEmailAsync -> Something went wrong when looking up a user.");
            return RepositoryResult<IReadOnlyList<T>>.Error();
        }
    }

    public async Task<RepositoryResult<IReadOnlyCollection<T>>> FindUsersByNickNameAsync<T>(
        string nickName, 
        string excludeUserIdentifier, 
        int[] hiddenUserIds, 
        Expression<Func<User, T>> selector, 
        CancellationToken ctoken)
    {
        try
        {
            using var context = await _context.CreateDbContextAsync(ctoken);

            var results = await context.Users
                .AsNoTracking()
                .Where(u => u.Identifier != excludeUserIdentifier && EF.Functions.ILike(u.NickName, $"%{nickName}%"))
                .Where(u => !hiddenUserIds.Contains(u.Id))
                .Select(selector)
                .ToListAsync(ctoken);

            return results is null || results.Count == 0
                ? RepositoryResult<IReadOnlyCollection<T>>.NotFound()
                : RepositoryResult<IReadOnlyCollection<T>>.Success(results);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "UserRepository: FindUsersByNickNameAsync -> Something went wrong when searching for users by nickname.");
            return RepositoryResult<IReadOnlyCollection<T>>.Error();
        }
    }

    public async Task<RepositoryResult> CheckUserNicknameAvaliability(string nickname, CancellationToken ctoken)
    {
        try
        {
            using var context = await _context.CreateDbContextAsync(ctoken);

            var exists = await context.Users
                .AsNoTracking()
                .AnyAsync(u => u.NickName == nickname, ctoken);

            return exists ? RepositoryResult.Conflict() : RepositoryResult.Success();
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "UserRepository: GetUserByNicknameAsync -> Something went wrong when fetching a user by nickname.");
            return RepositoryResult.Error();
        }
    }


    public async Task<RepositoryResult<IReadOnlyCollection<T>>> GetFavoritesByUserIdentifierAsync<T>(string userIdentifier, Expression<Func<Trail, T>> selector, CancellationToken ctoken)
    {
        try
        {
            using var context = await _context.CreateDbContextAsync(ctoken);

            var items = await context.Users
                .AsNoTracking()
                .Where(u => u.Identifier == userIdentifier)
                .SelectMany(u => u.MyFavorites!)
                .OrderBy(t => t.Name)
                .Select(selector)
                .ToListAsync(ctoken);

            return RepositoryResult<IReadOnlyCollection<T>>.Success(items);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "UserRepository: GetFavoritesByUserIdentifierAsync -> Something went wrong when fetching favorites for user {userIdentifier}.", userIdentifier);
            return RepositoryResult<IReadOnlyCollection<T>>.Error();
        }
    }

    public async Task<RepositoryResult<IReadOnlyCollection<T>>> GetWishListByUserIdentifierAsync<T>(string userIdentifier, Expression<Func<Trail, T>> selector, CancellationToken ctoken)
    {
        try
        {
            using var context = await _context.CreateDbContextAsync(ctoken);

            var items = await context.Users
                .AsNoTracking()
                .Where(u => u.Identifier == userIdentifier)
                .SelectMany(u => u.MyWishList!)
                .OrderBy(t => t.Name)
                .Select(selector)
                .ToListAsync(ctoken);

            return RepositoryResult<IReadOnlyCollection<T>>.Success(items);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "UserRepository: GetWishListByUserIdentifierAsync -> Something went wrong when fetching wishlist for user {userIdentifier}.", userIdentifier);
            return RepositoryResult<IReadOnlyCollection<T>>.Error();
        }
    }

    public async Task<RepositoryResult<bool>> CheckForUsername(string username, CancellationToken ctoken)
    {
        try
        {
            using var context = await _context.CreateDbContextAsync(ctoken);
            var exists = await context.Users
                .AsNoTracking()
                .AnyAsync(u => u.NickName == username, ctoken);

            return RepositoryResult<bool>.Success(exists);

        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "UserRepository: CheckForUsername -> Something went wrong when checking whether a username is taken.");
            return RepositoryResult<bool>.Error();
        }
    }

    public async Task<RepositoryResult<User>> CreateUserAsync(User user, CancellationToken ctoken)
    {
        try
        {
            using var context = await _context.CreateDbContextAsync(ctoken);

            context.Users.Add(user);
            await context.SaveChangesAsync(ctoken);

            return RepositoryResult<User>.Success(user);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "UserRepository: CreateUserAsync -> Something went wrong when creating user.");
            return RepositoryResult<User>.Error();
        }
    }

    public async Task<RepositoryResult<T>> AddTrailToUserFavoritesListAsync<T>(string userIdentifier, string trailIdentifier, Expression<Func<Trail, T>> selector, CancellationToken ctoken)
    {
        try
        {
            using var context = await _context.CreateDbContextAsync(ctoken);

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
            catch (DbUpdateException)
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
        catch (Exception ex)
        {
            _logger.LogError(ex, "UserRepository: AddTrailToUserFavoritesListAsync -> Something went wrong when adding trail {trailIdentifier} to favorites for user {userIdentifier}.", trailIdentifier, userIdentifier);
            return RepositoryResult<T>.Error();
        }
    }

    public async Task<RepositoryResult<T>> AddTrailToUserWishListAsync<T>(string userIdentifier, string trailIdentifier, Expression<Func<Trail, T>> selector, CancellationToken ctoken)
    {
        try
        {
            using var context = await _context.CreateDbContextAsync(ctoken);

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
            catch (DbUpdateException)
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
        catch (Exception ex)
        {
            _logger.LogError(ex, "UserRepository: AddTrailToUserWishListAsync -> Something went wrong when adding trail {trailIdentifier} to wishlist for user {userIdentifier}.", trailIdentifier, userIdentifier);
            return RepositoryResult<T>.Error();
        }
    }

    public async Task<RepositoryResult> RemoveTrailFromUserFavoritesListAsync(string userIdentifier, string trailIdentifier, CancellationToken ctoken)
    {
        try
        {
            using var context = await _context.CreateDbContextAsync(ctoken);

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
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "UserRepository: RemoveTrailFromUserFavoritesListAsync -> Something went wrong when removing trail {trailIdentifier} from favorites for user {userIdentifier}.", trailIdentifier, userIdentifier);
            return RepositoryResult.Error();
        }
    }

    public async Task<RepositoryResult> RemoveTrailFromUserWishListAsync(string userIdentifier, string trailIdentifier, CancellationToken ctoken)
    {
        try
        {
            using var context = await _context.CreateDbContextAsync(ctoken);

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
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "UserRepository: RemoveTrailFromUserWishListAsync -> Something went wrong when removing trail {trailIdentifier} from wishlist for user {userIdentifier}.", trailIdentifier, userIdentifier);
            return RepositoryResult.Error();
        }
    }

    // Hands back the hand-overs, so the service pushes about them after commit. keep-comment: a banned organizer's upcoming events are handed over in the ban's transaction
    public async Task<RepositoryResult<IReadOnlyList<HandOverOutcome>>> BanUserAsync(string identifier, string bannedBy, string? bannedReason, CancellationToken ctoken)
    {
        try
        {
            using var context = await _context.CreateDbContextAsync(ctoken);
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
        catch (DbUpdateException ex)
        {
            using var context = await _context.CreateDbContextAsync(ctoken);

            if (await context.UserBans.AnyAsync(b => b.User != null && b.User.Identifier == identifier && b.LiftedAt == null, ctoken))
                return RepositoryResult<IReadOnlyList<HandOverOutcome>>.Conflict();

            _logger.LogError(ex, "UserRepository: BanUserAsync -> Something went wrong when banning user with identifier {identifier}.", identifier);
            return RepositoryResult<IReadOnlyList<HandOverOutcome>>.Error();
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "UserRepository: BanUserAsync -> Something went wrong when banning user with identifier {identifier}.", identifier);
            return RepositoryResult<IReadOnlyList<HandOverOutcome>>.Error();
        }
    }

    public async Task<RepositoryResult> UnbanUserAsync(string identifier, string liftedBy, CancellationToken ctoken)
    {
        try
        {
            using var context = await _context.CreateDbContextAsync(ctoken);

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
        catch (Exception ex)
        {
            _logger.LogError(ex, "UserRepository: UnbanUserAsync -> Something went wrong when lifting the ban for user with identifier {identifier}.", identifier);
            return RepositoryResult.Error();
        }
    }

    // keep-comment: found is decided by the row count, since FirstOrDefault gives 0 rather than null for a selector such as u => u.Id
    private static async Task<RepositoryResult<T>> SingleUserAsync<T>(IQueryable<T> user, CancellationToken ctoken)
    {
        var found = await user.Take(1).ToListAsync(ctoken);

        return found is [var first]
            ? RepositoryResult<T>.Success(first)
            : RepositoryResult<T>.NotFound();
    }
}
