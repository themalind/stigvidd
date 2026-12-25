// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using System.Security.Claims;

namespace StigviddAPI.Authorization;

public static class ClaimsPrincipalExtensions
{
    public static string AdminName(this ClaimsPrincipal user)
    {
        return user.Identity?.Name ?? RequestLoggingMiddleware.SubjectId(user) ?? "unknown";
    }
}
