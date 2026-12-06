// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using AwesomeAssertions;

namespace UnitTests.ServiceTests;

public class SwedishHolidaysTests
{
    [Theory]
    [InlineData(2026, 19)]
    [InlineData(2027, 25)]
    [InlineData(2028, 23)]
    [InlineData(2029, 22)]
    [InlineData(2030, 21)]
    [InlineData(2031, 20)]
    [InlineData(2032, 25)]
    [InlineData(2033, 24)]
    public void Midsummer_IsTheEveAndTheDayAfter_AndNothingAround(int year, int eve)
    {
        var midsummerEve = new DateOnly(year, 6, eve);

        SwedishHolidays.IsMidsummer(midsummerEve.AddDays(-1)).Should().BeFalse();
        SwedishHolidays.IsMidsummer(midsummerEve).Should().BeTrue();
        SwedishHolidays.IsMidsummer(midsummerEve.AddDays(1)).Should().BeTrue();
        SwedishHolidays.IsMidsummer(midsummerEve.AddDays(2)).Should().BeFalse();
    }

    [Fact]
    public void Midsummer_IsNeverAFridayOutsideTheWeek()
    {
        // keep-comment: Fridays 2026-06-12 and 2026-06-26 fall just outside 19-25 June
        SwedishHolidays.IsMidsummer(new DateOnly(2026, 6, 12)).Should().BeFalse();
        SwedishHolidays.IsMidsummer(new DateOnly(2026, 6, 26)).Should().BeFalse();
    }

    [Theory]
    [InlineData(23, false)]
    [InlineData(24, true)]
    [InlineData(26, true)]
    [InlineData(27, false)]
    public void Christmas_IsTheTwentyFourthToTheTwentySixth(int day, bool expected)
    {
        SwedishHolidays.IsChristmas(new DateOnly(2026, 12, day)).Should().Be(expected);
    }

    [Theory]
    [InlineData(2026, 12, 30, false)]
    [InlineData(2026, 12, 31, true)]
    [InlineData(2027, 1, 1, true)]
    [InlineData(2027, 1, 2, false)]
    public void NewYear_IsNewYearsEveAndDay(int year, int month, int day, bool expected)
    {
        SwedishHolidays.IsNewYear(new DateOnly(year, month, day)).Should().Be(expected);
    }
}
