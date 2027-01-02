// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using WebDataContracts.ResponseModels.Friend;

namespace Core.Services.Friends;

public class FriendService : IFriendService
{
    private readonly IFriendRepository _friendRepository;
    private readonly IUserBlockService _userBlockService;
    private readonly IUserRepository _userRepository;
    private readonly IPushQueue _pushQueue;

    public FriendService(
        IFriendRepository friendRepository,
        IUserBlockService userBlockService,
        IUserRepository userRepository,
        IPushQueue pushQueue)
    {
        _friendRepository = friendRepository;
        _userBlockService = userBlockService;
        _userRepository = userRepository;
        _pushQueue = pushQueue;
    }

    public async Task<Result> AcceptFriendRequestAsync(string currentUserIdentifier, string requesterIdentifier, CancellationToken ctoken)
    {
        var currentUserIdResult = await _userRepository.ResolveUserIdAsync(currentUserIdentifier, ctoken, "Current user not found.");

        if (currentUserIdResult.Message is not null)
            return Result.Fail(currentUserIdResult.Message);

        var requesterIdResult = await _userRepository.ResolveUserIdAsync(requesterIdentifier, ctoken, "Requester user not found.");

        if (requesterIdResult.Message is not null)
            return Result.Fail(requesterIdResult.Message);

        var result = await _friendRepository.AcceptRequestAsync(requesterIdResult.Value, currentUserIdResult.Value, ctoken);
        if (!result.IsSuccess)
            return Result.Fail(new Message(404, "Friend request not found."));

        _pushQueue.Enqueue(new PushMessage(
            [requesterIdResult.Value],
            "Vänförfrågan accepterad",
            "Din vänförfrågan har accepterats",
            new Dictionary<string, object> { ["type"] = PushTypes.FriendRequestAccepted },
            FromUserId: currentUserIdResult.Value));

        return Result.Ok();
    }

    public async Task<Result<IEnumerable<FriendResponse>>> GetFriendsAsync(string currentUserIdentifier, CancellationToken ctoken)
    {
        var userIdResult = await _userRepository.ResolveUserIdAsync(currentUserIdentifier, ctoken, "User not found.");

        if (userIdResult.Message is not null)
            return Result.Fail<IEnumerable<FriendResponse>>(userIdResult.Message);

        var hiddenUserIds = await _userBlockService.GetHiddenUserIdsForReadAsync(currentUserIdentifier, ctoken);

        var friends = await _friendRepository.GetFriendsAsync(
            userIdResult.Value,
            hiddenUserIds,
            u => FriendResponse.Create(u.Identifier, u.NickName),
            ctoken);

        var notes = await _friendRepository.GetNotesByFriendIdentifierAsync(userIdResult.Value, ctoken);
        var friendsSince = await _friendRepository.GetFriendsSinceByIdentifierAsync(userIdResult.Value, ctoken);
        var titles = await _friendRepository.GetTitlesByFriendIdentifierAsync(userIdResult.Value, ctoken);

        foreach (var friend in friends)
        {
            friend.Note = notes.GetValueOrDefault(friend.Identifier);
            friend.FriendsSince = friendsSince.TryGetValue(friend.Identifier, out var since) ? since : null;
            friend.Title = titles.TryGetValue(friend.Identifier, out var title)
                ? new FriendTitleResponse { TitleKey = title.TitleKey, AreaName = title.AreaName }
                : null;
        }

        return Result.Ok<IEnumerable<FriendResponse>>(friends);
    }

    public async Task<Result> SetNoteAsync(string currentUserIdentifier, string friendIdentifier, string? note, CancellationToken ctoken)
    {
        var currentUserIdResult = await _userRepository.ResolveUserIdAsync(currentUserIdentifier, ctoken, "Current user not found.");

        if (currentUserIdResult.Message is not null)
            return Result.Fail(currentUserIdResult.Message);

        var friendIdResult = await _userRepository.ResolveUserIdAsync(friendIdentifier, ctoken, "Friend not found.");

        if (friendIdResult.Message is not null)
            return Result.Fail(friendIdResult.Message);

        // keep-comment: same answer as an unknown user, so a note cannot probe who exists
        if (!await _friendRepository.FriendshipExistsAsync(currentUserIdResult.Value, friendIdResult.Value, ctoken))
            return Result.Fail(new Message(404, "Friend not found."));

        await _friendRepository.SetNoteAsync(currentUserIdResult.Value, friendIdResult.Value, note?.Trim(), ctoken);

        return Result.Ok();
    }

    public async Task<Result<IEnumerable<FriendRequestResponse>>> GetIncomingRequestsAsync(string currentUserIdentifier, CancellationToken ctoken)
    {
        var userIdResult = await _userRepository.ResolveUserIdAsync(currentUserIdentifier, ctoken, "User not found.");

        if (userIdResult.Message is not null)
            return Result.Fail<IEnumerable<FriendRequestResponse>>(userIdResult.Message);

        var hiddenUserIds = await _userBlockService.GetHiddenUserIdsForReadAsync(currentUserIdentifier, ctoken);

        var requests = await _friendRepository.GetIncomingRequestsAsync(
            userIdResult.Value,
            hiddenUserIds,
            u => FriendRequestResponse.Create(u.Requester!.Identifier, u.Requester.NickName, u.CreatedAt),
            ctoken);

        return Result.Ok<IEnumerable<FriendRequestResponse>>(requests);
    }

    public async Task<Result<IEnumerable<OutgoingFriendRequestResponse>>> GetOutgoingRequestsAsync(string currentUserIdentifier, CancellationToken ctoken)
    {
        var userIdResult = await _userRepository.ResolveUserIdAsync(currentUserIdentifier, ctoken, "User not found.");

        if (userIdResult.Message is not null)
            return Result.Fail<IEnumerable<OutgoingFriendRequestResponse>>(userIdResult.Message);

        var hiddenUserIds = await _userBlockService.GetHiddenUserIdsForReadAsync(currentUserIdentifier, ctoken);

        var requests = await _friendRepository.GetOutgoingRequestsAsync(
            userIdResult.Value,
            hiddenUserIds,
            u => OutgoingFriendRequestResponse.Create(u.Receiver!.Identifier, u.Receiver.NickName, u.CreatedAt),
            ctoken);

        return Result.Ok<IEnumerable<OutgoingFriendRequestResponse>>(requests);
    }

    public async Task<Result> RemoveConnectionAsync(string currentUserIdentifier, string otherIdentifier, CancellationToken ctoken)
    {
        var currentUserIdResult = await _userRepository.ResolveUserIdAsync(currentUserIdentifier, ctoken, "Current user not found.");

        if (currentUserIdResult.Message is not null)
            return Result.Fail(currentUserIdResult.Message);

        var otherIdResult = await _userRepository.ResolveUserIdAsync(otherIdentifier, ctoken, "User not found.");

        if (otherIdResult.Message is not null)
            return Result.Fail(otherIdResult.Message);

        var result = await _friendRepository.RemoveFriendShipOrFriendRequestAsync(currentUserIdResult.Value, otherIdResult.Value, ctoken);

        return result.IsSuccess
            ? Result.Ok()
            : Result.Fail(new Message(404, "Connection not found."));
    }

    public async Task<Result> SendFriendRequestAsync(string currentUserIdentifier, string receiverNickName, CancellationToken ctoken)
    {
        var senderResult = await _userRepository.GetUserByIdentifierAsync(currentUserIdentifier, u => new SenderProjection(u.Id, u.NickName), ctoken);
        if (!senderResult.IsSuccess)
            return Result.Fail(new Message(404, "Current user not found."));

        var receiverResult = await _userRepository.GetUserByNickNameAsync(receiverNickName, u => new ReceiverProjection(u.Id), ctoken);
        if (!receiverResult.IsSuccess)
            return Result.Fail(new Message(404, "Receiver not found."));

        var sender = senderResult.Value;
        var receiverId = receiverResult.Value.Id;

        if (sender.Id == receiverId)
            return Result.Fail(new Message(400, "You cannot send a friend request to yourself."));

        var result = await _friendRepository.SendRequestAsync(sender.Id, receiverId, ctoken);
        if (!result.IsSuccess)
            return Result.Fail(new Message(409, "A friend request or friendship already exists."));

        _pushQueue.Enqueue(new PushMessage(
            [receiverId], "Ny vänförfrågan", $"{sender.NickName} vill bli vän med dig",
            new Dictionary<string, object> { ["type"] = PushTypes.FriendRequest },
            FromUserId: sender.Id));

        return Result.Ok();
    }
}
