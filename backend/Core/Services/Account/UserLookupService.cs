// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

namespace Core.Services.Account;

public class UserLookupService : IUserLookupService
{
    private readonly IUserRepository _userRepository;

    public UserLookupService(IUserRepository userRepository)
    {
        _userRepository = userRepository;
    }

    public async Task<Result<string>> GetIdentifierBySubjectAsync(string subjectId, CancellationToken ctoken)
    {
        var result = await _userRepository.GetUserBySubjectAsync(subjectId, u => u.Identifier, ctoken);

        return result.IsSuccess
            ? Result.Ok(result.Value)
            : Result.Fail<string>(new Message(404, "User not found"));
    }

    public async Task<Result<bool>> IsBannedAsync(string subjectId, CancellationToken ctoken)
    {
        var result = await _userRepository.GetUserBySubjectAsync(subjectId, u => u.Bans.Any(b => b.LiftedAt == null), ctoken);

        return Result.Ok(result.IsSuccess && result.Value);
    }
}
