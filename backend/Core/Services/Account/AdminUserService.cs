// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Microsoft.Extensions.Logging;
using WebDataContracts.RequestModels.User;
using WebDataContracts.ResponseModels.Admin;

namespace Core.Services.Account;

public class AdminUserService : IAdminUserService
{
    private readonly IUserRepository _userRepository;
    private readonly IPushQueue _pushQueue;
    private readonly AdminUserMatchResponseFactory _matchFactory;
    private readonly ILogger<AdminUserService> _logger;

    public AdminUserService(
        IUserRepository userRepository,
        IPushQueue pushQueue,
        AdminUserMatchResponseFactory matchFactory,
        ILogger<AdminUserService> logger)
    {
        _userRepository = userRepository;
        _pushQueue = pushQueue;
        _matchFactory = matchFactory;
        _logger = logger;
    }

    public async Task<Result<List<AdminUserMatchResponse>>> FindAsync(FindUserRequest request, CancellationToken ctoken)
    {
        var found = await _userRepository.FindUsersByNickNameOrEmailAsync(request.Query, u => new AdminUserMatch(u.Identifier, u.NickName), ctoken);
        if (!found.IsSuccess || found.Value is not { } matches)
        {
            return Result.Fail<List<AdminUserMatchResponse>>(new Message(500, "An error occurred while looking up the user."));
        }

        return Result.Ok(matches.Select(_matchFactory.Create).ToList());
    }

    public async Task<Result> BanAsync(string identifier, string bannedBy, string? reason, CancellationToken ctoken)
    {
        var banned = await _userRepository.BanUserAsync(identifier, bannedBy, reason, ctoken);

        if (banned.IsSuccess)
        {
            foreach (var push in banned.Value.SelectMany(EventPushes.ForHandOver))
                _pushQueue.Enqueue(push);
        }

        return Report(banned.Status, identifier, "banned", bannedBy, "The user is already banned.");
    }

    public async Task<Result> UnbanAsync(string identifier, string unbannedBy, CancellationToken ctoken)
    {
        return Report((await _userRepository.UnbanUserAsync(identifier, unbannedBy, ctoken)).Status, identifier, "unbanned", unbannedBy, "The user is not banned.");
    }

    private Result Report(RepositoryResultStatus status, string identifier, string action, string moderator, string conflictMessage)
    {
        if (status == RepositoryResultStatus.NotFound)
            return Result.Fail(new Message(404, "User not found."));

        if (status == RepositoryResultStatus.Conflict)
            return Result.Fail(new Message(409, conflictMessage));

        if (status != RepositoryResultStatus.Success)
            return Result.Fail(new Message(500, $"An error occurred while the user was being {action}."));

        _logger.LogInformation("AdminUserService: user {identifier} was {action} by {moderator}.", identifier, action, moderator);

        return Result.Ok();
    }
}
