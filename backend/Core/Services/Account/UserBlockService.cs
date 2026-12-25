// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using WebDataContracts.ResponseModels.Friend;

namespace Core.Services.Account;

public class UserBlockService : IUserBlockService
{
    private readonly IUserBlockRepository _userBlockRepository;
    private readonly IUserRepository _userRepository;

    public UserBlockService(
        IUserBlockRepository userBlockRepository,
        IUserRepository userRepository)
    {
        _userBlockRepository = userBlockRepository;
        _userRepository = userRepository;
    }

    public async Task<Result> BlockUserAsync(string currentUserIdentifier, string targetIdentifier, CancellationToken ctoken)
    {
        var idsResult = await ResolveBothAsync(currentUserIdentifier, targetIdentifier, ctoken);

        if (idsResult.Message is not null)
            return Result.Fail(idsResult.Message);

        var (currentUserId, targetUserId) = idsResult.Value;

        // Only the row: removing the friendship or shares would tell the blocked person.
        await _userBlockRepository.BlockAsync(currentUserId, targetUserId, ctoken);

        return Result.Ok();
    }

    public async Task<Result> UnblockUserAsync(string currentUserIdentifier, string targetIdentifier, CancellationToken ctoken)
    {
        var idsResult = await ResolveBothAsync(currentUserIdentifier, targetIdentifier, ctoken);

        if (idsResult.Message is not null)
            return Result.Fail(idsResult.Message);

        var (currentUserId, targetUserId) = idsResult.Value;

        var result = await _userBlockRepository.UnblockAsync(currentUserId, targetUserId, ctoken);

        return result.IsSuccess
            ? Result.Ok()
            : Result.Fail(new Message(404, "This user is not blocked."));
    }

    public async Task<Result<IReadOnlyCollection<BlockedUserResponse>>> GetBlockedUsersAsync(string currentUserIdentifier, CancellationToken ctoken)
    {
        var currentUserIdResult = await _userRepository.ResolveUserIdAsync(currentUserIdentifier, ctoken, "Current user not found.");

        if (currentUserIdResult.Message is not null)
            return Result.Fail<IReadOnlyCollection<BlockedUserResponse>>(currentUserIdResult.Message);

        var blocked = await _userBlockRepository.GetBlockedByUserAsync(
            currentUserIdResult.Value,
            (block, user) => BlockedUserResponse.Create(user.Identifier, user.NickName, block.CreatedAt),
            ctoken);

        return Result.Ok(blocked);
    }

    public async Task<int[]> GetHiddenUserIdsForReadAsync(string? viewerIdentifier, CancellationToken ctoken)
    {
        if (string.IsNullOrWhiteSpace(viewerIdentifier))
            return [];

        var viewerIdResult = await _userRepository.GetUserIdByIdentifierAsync(viewerIdentifier, ctoken);

        return viewerIdResult.IsSuccess
            ? await GetHiddenUserIdsForReadAsync(viewerIdResult.Value, ctoken)
            : [];
    }

    public Task<int[]> GetHiddenUserIdsForReadAsync(int viewerId, CancellationToken ctoken)
    {
        return _userBlockRepository.GetHiddenUserIdsAsync(viewerId, ctoken);
    }

    private async Task<Result<(int CurrentUserId, int TargetUserId)>> ResolveBothAsync(
        string currentUserIdentifier, string targetIdentifier, CancellationToken ctoken)
    {
        var currentUserIdResult = await _userRepository.ResolveUserIdAsync(currentUserIdentifier, ctoken, "Current user not found.");

        if (currentUserIdResult.Message is not null)
            return Result.Fail<(int, int)>(currentUserIdResult.Message);

        var targetIdResult = await _userRepository.ResolveUserIdAsync(targetIdentifier, ctoken, "User not found.");

        if (targetIdResult.Message is not null)
            return Result.Fail<(int, int)>(targetIdResult.Message);

        if (currentUserIdResult.Value == targetIdResult.Value)
            return Result.Fail<(int, int)>(new Message(400, "You cannot block yourself."));

        return Result.Ok((currentUserIdResult.Value, targetIdResult.Value));
    }
}
