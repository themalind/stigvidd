// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

namespace Core.Services.Account;

// Turns a user's identifier into their id, with one mapping to 404 for every service.
public static class UserIdLookup
{
    public static async Task<Result<int>> ResolveUserIdAsync(
        this IUserRepository users,
        string identifier,
        CancellationToken ctoken,
        string notFoundMessage = "User not found")
    {
        var result = await users.GetUserIdByIdentifierAsync(identifier, ctoken);

        return result.IsSuccess
            ? Result.Ok(result.Value)
            : Result.Fail<int>(new Message(404, notFoundMessage));
    }
}
