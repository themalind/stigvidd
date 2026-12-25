// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Microsoft.Extensions.Configuration;

namespace Core.Services;

public static class ConfigurationReader
{
    // keep-comment: zero or less would mean "never wait" or "delete everything", so it falls back to the default
    public static int ReadPositive(this IConfiguration configuration, string key, int fallback)
    {
        return int.TryParse(configuration[key], out var configured) && configured > 0 ? configured : fallback;
    }
}
