// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using AwesomeAssertions;
using Infrastructure.Enums;
using static UnitTests.TestData.TrailFacts;

namespace UnitTests.ServiceTests;

public class OneHikeBoxConditionTests
{
    private static readonly OneHikeBoxCondition MediumFiveToTen = new(new TrailBox(Classification.Medium, 5m, 10m));
    private static readonly OneHikeBoxCondition HardFromThirty = new(new TrailBox(Classification.Hard, 30m, null));

    [Theory]
    [InlineData(4.99, false)]
    [InlineData(5.0, true)]
    [InlineData(9.99, true)]
    [InlineData(10.0, false)]
    public void Progress_TakesATrailFromTheLowerLimit_UpToButNotIncludingTheUpper(double lengthKm, bool reached)
    {
        MediumFiveToTen.Progress(Walked(Lap(Trail(1, (decimal)lengthKm, Classification.Medium)))).Reached.Should().Be(reached);
    }

    [Theory]
    [InlineData(Classification.NotClassified, false)]
    [InlineData(Classification.Easy, false)]
    [InlineData(Classification.Medium, true)]
    [InlineData(Classification.Hard, false)]
    public void Progress_TakesATrailOfItsOwnDifficulty(Classification difficulty, bool reached)
    {
        MediumFiveToTen.Progress(Walked(Lap(Trail(1, 7m, difficulty)))).Reached.Should().Be(reached);
    }

    [Fact]
    public void Progress_LeavesOutALapWalkedInSeveralHikes()
    {
        var lap = Lap(Trail(1, 7m, Classification.Medium)) with { SingleHike = false };

        MediumFiveToTen.Progress(Walked(lap)).Should().Be(new AchievementProgress(0, 1));
    }

    [Fact]
    public void Progress_GoesByTheTrailAsItWasWalked_NotAsItIsNow()
    {
        var walked = Trail(1, 7m, Classification.Medium);
        var facts = Walked(Lap(walked)) with { Trails = [walked with { LengthKm = 12m, Classification = Classification.Hard }] };

        MediumFiveToTen.Progress(facts).Reached.Should().BeTrue();
    }

    [Fact]
    public void ABoxWithoutAnUpperLimit_TakesAnyLongerTrail()
    {
        HardFromThirty.Progress(Walked(Lap(Trail(1, 80m, Classification.Hard)))).Reached.Should().BeTrue();
    }

    [Theory]
    [InlineData(7.0, true)]
    [InlineData(12.0, false)]
    public void IsReachable_WhenATrailFitsTheBoxToday(double lengthKm, bool reachable)
    {
        var facts = AchievementFacts.None with { Trails = [Trail(1, (decimal)lengthKm, Classification.Medium)] };

        MediumFiveToTen.IsReachable(facts).Should().Be(reachable);
    }
}
