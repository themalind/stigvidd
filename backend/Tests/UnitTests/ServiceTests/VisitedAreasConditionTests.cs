// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using AwesomeAssertions;
using static UnitTests.TestData.TrailFacts;

namespace UnitTests.ServiceTests;

public class VisitedAreasConditionTests
{
    private static readonly VisitedAreasCondition Two = new(2);

    [Fact]
    public void Progress_NamesTheAreasWithACompletedTrail()
    {
        var facts = Walked(Lap(1), Lap(2)) with { Areas = [Area(10, 1, 2), Area(11, 3)] };

        var progress = Two.Progress(facts);

        progress.Should().BeEquivalentTo(new AchievementProgress(1, 2, Areas: ["Area 10"]));
        progress.Reached.Should().BeFalse();
    }

    [Fact]
    public void Progress_CountsATrailInTwoAreasInBoth()
    {
        var facts = Walked(Lap(1)) with { Areas = [Area(10, 1), Area(11, 1, 2)] };

        Two.Progress(facts).Reached.Should().BeTrue();
    }

    [Fact]
    public void IsReachable_CountsOnlyAreasWithTrails()
    {
        Two.IsReachable(AchievementFacts.None with { Areas = [Area(10, 1), Area(11)] }).Should().BeFalse();
        Two.IsReachable(AchievementFacts.None with { Areas = [Area(10, 1), Area(11, 2)] }).Should().BeTrue();
    }
}
