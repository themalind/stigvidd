// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Infrastructure.Data.Entities;
using System.Linq.Expressions;

namespace Core.Interfaces.Repositories.Account;

public interface IUserRepository
{
    Task<RepositoryResult<T>> GetUserBySubjectAsync<T>(string subjectId, Expression<Func<User, T>> selector, CancellationToken ctoken);
    Task<RepositoryResult<int>> GetUserIdByIdentifierAsync(string identifier, CancellationToken ctoken);
    // keep-comment: with an int, a missing user would read as 0 instead of not found
    Task<RepositoryResult<T>> GetUserByIdentifierAsync<T>(string identifier, Expression<Func<User, T>> selector, CancellationToken ctoken)
        where T : class;
    Task<RepositoryResult<T>> GetUserByNickNameAsync<T>(string nickName, Expression<Func<User, T>> selector, CancellationToken ctoken)
        where T : class;
    // keep-comment: exact nickname or e-mail, ignoring case; never logs the query, which may be an e-mail address
    Task<IReadOnlyList<T>> FindUsersByNickNameOrEmailAsync<T>(string query, Expression<Func<User, T>> selector, CancellationToken ctoken);
    Task<IReadOnlyCollection<T>> FindUsersByNickNameAsync<T>(string nickName, string excludeUserIdentifier, int[] hiddenUserIds, Expression<Func<User, T>> selector, CancellationToken ctoken);
    Task<IReadOnlyCollection<T>> GetFavoritesByUserIdentifierAsync<T>(string userIdentifier, Expression<Func<Trail, T>> selector, CancellationToken ctoken);
    Task<IReadOnlyCollection<T>> GetWishListByUserIdentifierAsync<T>(string userIdentifier, Expression<Func<Trail, T>> selector, CancellationToken ctoken);
    Task<bool> NickNameExistsAsync(string nickName, CancellationToken ctoken);
    Task<RepositoryResult> CreateUserAsync(User user, CancellationToken ctoken);
    Task<RepositoryResult<T>> AddTrailToUserFavoritesListAsync<T>(string userIdentifier, string trailIdentifier, Expression<Func<Trail, T>> selector, CancellationToken ctoken);
    Task<RepositoryResult<T>> AddTrailToUserWishListAsync<T>(string userIdentifier, string trailIdentifier, Expression<Func<Trail, T>> selector, CancellationToken ctoken);
    Task<RepositoryResult> RemoveTrailFromUserFavoritesListAsync(string userIdentifier, string trailIdentifier, CancellationToken ctoken);
    Task<RepositoryResult> RemoveTrailFromUserWishListAsync(string userIdentifier, string trailIdentifier, CancellationToken ctoken);
    // The banned user's handed-over events, for the service to push about after commit. keep-comment: why a ban returns outcomes
    Task<RepositoryResult<IReadOnlyList<HandOverOutcome>>> BanUserAsync(string identifier, string bannedBy, string? bannedReason, CancellationToken ctoken);
    Task<RepositoryResult> UnbanUserAsync(string identifier, string liftedBy, CancellationToken ctoken);
}
