// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

namespace StigviddAPI.Authorization;

// The signed-in user of this request, looked up once.
public interface ICurrentUser
{
    // Only for actions with [RequireUser]; anywhere else it throws.
    string Identifier { get; }

    // Null when nobody is signed in, or when the signed-in person has no account.
    Task<string?> FindIdentifierAsync(CancellationToken ctoken);
}
