// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using WebDataContracts.RequestModels.User;
using WebDataContracts.ResponseModels.Admin;

namespace Core.Interfaces.Services.Account;

public interface IAdminUserService
{
    // keep-comment: the accounts whose nickname or e-mail is exactly the query, ignoring case; empty when none
    Task<Result<List<AdminUserMatchResponse>>> FindAsync(FindUserRequest request, CancellationToken ctoken);

    /// <summary>Makes the account read-only and records who did it and why.</summary>
    Task<Result> BanAsync(string identifier, string bannedBy, string? reason, CancellationToken ctoken);

    /// <summary>Lets the account write again. The who and why of the lifted ban are kept.</summary>
    Task<Result> UnbanAsync(string identifier, string unbannedBy, CancellationToken ctoken);
}
