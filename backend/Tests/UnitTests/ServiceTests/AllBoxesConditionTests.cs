// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using AwesomeAssertions;
using Infrastructure.Enums;
using static UnitTests.TestData.TrailFacts;

namespace UnitTests.ServiceTests;

public class AllBoxesConditionTests
{
    private static readonly TrailFact Short = Trail(1, 3m);
    private static readonly TrailFact Long = Trail(2, 7m);

    private static readonly AllBoxesCondition ThreeBoxes = new(
    [
        new OneHikeBoxCondition(new TrailBox(Classification.Easy, 0m, 5m)),
        new OneHikeBoxCondition(new TrailBox(Classification.Easy, 5m, 10m)),
        new OneHikeBoxCondition(new TrailBox(Classification.Easy, 10m, null)),
    ]);

    [Fact]
    public void Progress_LeavesOutAnEmptyBoxThereIsNoTrailFor()
    {
        var progress = ThreeBoxes.Progress(Walked(Lap(Short)) with { Trails = [Short, Long] });

        progress.Should().Be(new AchievementProgress(1, 2));
    }

    [Fact]
    public void Progress_WithEveryBoxThereIsATrailForFilled_IsReached()
    {
        ThreeBoxes.Progress(Walked(Lap(Short), Lap(Long)) with { Trails = [Short, Long] }).Reached.Should().BeTrue();
    }

    [Fact]
    public void Progress_CountsAFilledBox_WhoseTrailIsDeleted()
    {
        var facts = Walked(Lap(Short) with { TrailId = null }) with { Trails = [Long] };

        ThreeBoxes.Progress(facts).Should().Be(new AchievementProgress(1, 2));
    }

    [Fact]
    public void WithoutATrailForAnyBox_ItIsNeitherReachedNorReachable()
    {
        ThreeBoxes.Progress(AchievementFacts.None).Reached.Should().BeFalse();
        ThreeBoxes.IsReachable(AchievementFacts.None).Should().BeFalse();
    }

    [Fact]
    public void WithATrailForOneBox_ItIsReachable()
    {
        ThreeBoxes.IsReachable(AchievementFacts.None with { Trails = [Long] }).Should().BeTrue();
    }
}
