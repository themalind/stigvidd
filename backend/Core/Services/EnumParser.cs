// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

namespace Core.Services;

public static class EnumParser
{
    // keep-comment: an empty value is allowed and gives null; IsDefined is needed because TryParse also takes any number
    public static bool TryParseOptional<T>(string? value, out T? parsed) where T : struct, Enum
    {
        parsed = null;

        if (string.IsNullOrWhiteSpace(value))
            return true;

        if (!Enum.TryParse<T>(value, ignoreCase: true, out var result) || !Enum.IsDefined(result))
            return false;

        parsed = result;
        return true;
    }

    public static Message Unknown<T>(string name) where T : struct, Enum
    {
        return new Message(400, $"Unknown {name}. Use one of: {string.Join(", ", Enum.GetNames<T>())}.");
    }
}
