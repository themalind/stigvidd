// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using WebDataContracts.Enums;

namespace Core.Services.Achievements;

// keep-comment: winter is December to February, then spring, summer and autumn, three months each
public static class SeasonCalendar
{
    public static int SeasonCount { get; } = Enum.GetValues<Season>().Length;

    // keep-comment: each season once, in the order of the year from winter
    public static IReadOnlyList<Season> SeasonsOf(IEnumerable<DateOnly> days)
    {
        return days.Select(day => (Season)(day.Month % 12 / 3)).Distinct().Order().ToList();
    }
}
