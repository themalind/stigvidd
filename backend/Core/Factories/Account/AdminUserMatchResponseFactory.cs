// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using WebDataContracts.ResponseModels.Admin;

namespace Core.Factories.Account;

public class AdminUserMatchResponseFactory
{
    public AdminUserMatchResponse Create(AdminUserMatch match)
    {
        return new AdminUserMatchResponse
        {
            Identifier = match.Identifier,
            NickName = match.NickName,
        };
    }
}
