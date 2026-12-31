// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using AwesomeAssertions;
using UnitTests.TestData;

namespace UnitTests.ServiceTests;

public class HikeLocalTimeTests
{
    private static readonly DateTime Saved = new(2026, 12, 31, 20, 0, 0, DateTimeKind.Utc);

    [Fact]
    public void StartOf_IsTheWalkersClockTime()
    {
        var hike = HikeFacts.StartedUtc(Saved.AddHours(-3), 60) with { SavedAt = Saved };

        HikeLocalTime.StartOf(hike).Should().Be(new DateTime(2026, 12, 31, 18, 0, 0));
    }

    [Fact]
    public void StartOf_WithThePhonesClockAhead_IsMovedBackByAsMuch()
    {
        // keep-comment: a two-hour walk saved as it ended, by a phone a day ahead
        var hike = HikeFacts.StartedUtc(Saved.AddDays(1).AddHours(-2), 60) with { EndedAt = Saved.AddDays(1), SavedAt = Saved };

        HikeLocalTime.StartOf(hike).Should().Be(new DateTime(2026, 12, 31, 19, 0, 0));
    }

    [Fact]
    public void StartOf_WithOnlyTheEndAfterTheSave_IsTheRecordedStart()
    {
        // keep-comment: the last point of an otherwise right recording is stamped three months ahead
        var hike = HikeFacts.StartedUtc(Saved.AddHours(-2), 60) with { EndedAt = Saved.AddDays(90), SavedAt = Saved };

        HikeLocalTime.StartOf(hike).Should().Be(new DateTime(2026, 12, 31, 19, 0, 0));
    }
}
