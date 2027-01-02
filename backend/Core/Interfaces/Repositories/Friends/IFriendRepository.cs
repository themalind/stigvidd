// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Infrastructure.Data.Entities;
using System.Linq.Expressions;

namespace Core.Interfaces.Repositories.Friends;

public interface IFriendRepository
{
    Task<RepositoryResult> SendRequestAsync(int requesterId, int receiverId, CancellationToken ctoken);
    Task<RepositoryResult> AcceptRequestAsync(int requesterId, int receiverId, CancellationToken ctoken);
    Task<IReadOnlyList<T>> GetFriendsAsync<T>(int userId, int[] hiddenUserIds, Expression<Func<User, T>> selector, CancellationToken ctoken);
    Task<IReadOnlyList<T>> GetIncomingRequestsAsync<T>(int userId, int[] hiddenUserIds, Expression<Func<FriendRequest, T>> selector, CancellationToken ctoken);
    Task<IReadOnlyList<T>> GetOutgoingRequestsAsync<T>(int userId, int[] hiddenUserIds, Expression<Func<FriendRequest, T>> selector, CancellationToken ctoken);
    Task<RepositoryResult> RemoveFriendShipOrFriendRequestAsync(int userId, int otherUserId, CancellationToken ctoken);
    Task<bool> FriendshipExistsAsync(int userId, int otherUserId, CancellationToken ctoken);
    Task SetNoteAsync(int ownerUserId, int friendUserId, string? text, CancellationToken ctoken);
    Task<IReadOnlyDictionary<string, string>> GetNotesByFriendIdentifierAsync(int ownerUserId, CancellationToken ctoken);
    Task<IReadOnlyDictionary<string, DateTime>> GetFriendsSinceByIdentifierAsync(int userId, CancellationToken ctoken);

    // keep-comment: empty unless the user shows their own title; leaves out friends who are banned or do not show theirs
    Task<IReadOnlyDictionary<string, FriendTitle>> GetTitlesByFriendIdentifierAsync(int userId, CancellationToken ctoken);
}
