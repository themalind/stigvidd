// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

namespace Core.Services.Achievements;

public static class SwedishHolidays
{
    // keep-comment: midsommarafton is the Friday from 19 to 25 June, midsommardagen the Saturday after
    public static bool IsMidsummer(DateOnly day)
    {
        if (day.Month != 6)
        {
            return false;
        }

        return (day.DayOfWeek == DayOfWeek.Friday && day.Day is >= 19 and <= 25)
            || (day.DayOfWeek == DayOfWeek.Saturday && day.Day is >= 20 and <= 26);
    }

    public static bool IsChristmas(DateOnly day)
    {
        return day.Month == 12 && day.Day is >= 24 and <= 26;
    }

    public static bool IsNewYear(DateOnly day)
    {
        return (day.Month == 12 && day.Day == 31) || (day.Month == 1 && day.Day == 1);
    }
}
