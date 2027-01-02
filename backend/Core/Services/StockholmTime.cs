// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

namespace Core.Services;

public static class StockholmTime
{
    // keep-comment: stays UTC on a machine without the time zone data
    public static DateTime FromUtc(DateTime utc)
    {
        try
        {
            var zone = TimeZoneInfo.FindSystemTimeZoneById("Europe/Stockholm");
            return TimeZoneInfo.ConvertTimeFromUtc(DateTime.SpecifyKind(utc, DateTimeKind.Utc), zone);
        }
        catch (TimeZoneNotFoundException)
        {
            return utc;
        }
    }
}
