// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

namespace WebDataContracts.RequestModels.User;

// keep-comment: sent in a POST body, never a query string, so an e-mail address stays out of the access logs
public class FindUserRequest
{
    public required string Query { get; set; }
}
