// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using AwesomeAssertions;
using Core.Spatial;
using Infrastructure.Data.Entities;
using NetTopologySuite.Geometries;

namespace UnitTests.ServiceTests;

public class WalkedDistanceTests
{
    private static readonly HikeMetricsLimits Limits = new();

    // keep-comment: builds a recorded track step by step, as steps in metres and seconds
    private sealed class Track
    {
        private readonly List<double> _steps = [];
        private readonly List<int> _offsets = [0];
        private readonly List<int> _segmentStarts = [0];

        public Track Move(int count, double metres, int seconds)
        {
            for (var i = 0; i < count; i++)
            {
                _steps.Add(metres);
                _offsets.Add(_offsets[^1] + seconds);
            }

            return this;
        }

        public Track PauseThenMove(double metres, int seconds)
        {
            _segmentStarts.Add(_offsets.Count);
            return Move(1, metres, seconds);
        }

        public double CountedMetres()
        {
            var times = new HikeTrackTimes
            {
                StartedAt = new DateTime(2026, 12, 5, 9, 0, 0, DateTimeKind.Utc),
                PointOffsetsSeconds = _offsets,
                SegmentStarts = _segmentStarts,
            };

            return WalkedDistance.Metres(_steps, times, Limits);
        }
    }

    [Fact]
    public void Metres_ForAWalk_CountsAllOfIt()
    {
        // Arrange: 2 km at about 5 km/h
        var track = new Track().Move(200, 10, 7);

        // Act
        var counted = track.CountedMetres();

        // Assert
        counted.Should().BeApproximately(2000, 0.001);
    }

    [Fact]
    public void Metres_ForARunAt18KmH_CountsAllOfIt()
    {
        // Arrange: 5 km at 18 km/h
        var track = new Track().Move(500, 10, 2);

        // Act
        var counted = track.CountedMetres();

        // Assert
        counted.Should().BeApproximately(5000, 0.001);
    }

    // keep-comment: 2 km in steps of 100 m; 15 s a step is 24 km/h, 14 s is 25.7 km/h
    [Theory]
    [InlineData(15, 2000)]
    [InlineData(14, 0)]
    public void Metres_AtTheSpeedLimit_StrikesOnlyWhatIsOverIt(int secondsPerStep, double expected)
    {
        // Arrange
        var track = new Track().Move(20, 100, secondsPerStep);

        // Act
        var counted = track.CountedMetres();

        // Assert
        counted.Should().BeApproximately(expected, 0.001);
    }

    [Fact]
    public void Metres_WithACarRideInsideASegment_StrikesTheRide()
    {
        // Arrange: 1 km walked, 3 km by car at 50 km/h without a pause, 1 km walked
        var track = new Track()
            .Move(100, 10, 7)
            .Move(214, 14, 1)
            .Move(100, 10, 7);

        // Act
        var counted = track.CountedMetres();

        // Assert: the ride is gone; at most a window's edge of the walk next to it goes with it
        counted.Should().BeInRange(1700, 2000);
    }

    [Fact]
    public void Metres_WithOneGpsJump_StrikesTheJumpButNotTheWalkAroundIt()
    {
        // Arrange: a fix 300 m off and straight back, in the middle of 2 km walked
        var track = new Track()
            .Move(100, 10, 7)
            .Move(1, 300, 1)
            .Move(1, 300, 2)
            .Move(100, 10, 7);

        // Act
        var counted = track.CountedMetres();

        // Assert
        counted.Should().BeApproximately(2000, 0.001);
    }

    [Fact]
    public void Metres_WithALongSlowGap_CountsIt()
    {
        // Arrange: no fix for 6 minutes while walking 500 m, as when the phone suspends the recording
        var track = new Track()
            .Move(100, 10, 7)
            .Move(1, 500, 360)
            .Move(100, 10, 7);

        // Act
        var counted = track.CountedMetres();

        // Assert
        counted.Should().BeApproximately(2500, 0.001);
    }

    [Fact]
    public void Metres_WithACarRideDuringAPause_LeavesOutTheRide()
    {
        // Arrange: 1 km walked, 5 km to the next start during the pause, 1 km walked
        var track = new Track()
            .Move(100, 10, 7)
            .PauseThenMove(5000, 600)
            .Move(100, 10, 7);

        // Act
        var counted = track.CountedMetres();

        // Assert
        counted.Should().BeApproximately(2000, 0.001);
    }

    [Fact]
    public void Metres_DoesNotLetASlowSegmentHideAFastOne()
    {
        // Arrange: a long walk, a pause, then a short car ride as its own segment
        var track = new Track()
            .Move(300, 10, 7)
            .PauseThenMove(14, 1)
            .Move(70, 14, 1);

        // Act
        var counted = track.CountedMetres();

        // Assert
        counted.Should().BeApproximately(3000, 0.001);
    }

    // keep-comment: about 10 m between points along a meridian, with one 500 m gap after the third point
    private static readonly LineString PathWithAGap = GeoPointFactory.FromLonLatPath([
        new Coordinate(15.0, 58.0),
        new Coordinate(15.0, 58.00009),
        new Coordinate(15.0, 58.00018),
        new Coordinate(15.0, 58.00468),
        new Coordinate(15.0, 58.00477),
    ]);

    private static HikeTrackTimes Times(params int[] offsets)
    {
        return new HikeTrackTimes
        {
            StartedAt = new DateTime(2026, 12, 5, 9, 0, 0, DateTimeKind.Utc),
            PointOffsetsSeconds = [.. offsets],
            SegmentStarts = [0],
        };
    }

    [Fact]
    public void CountedSteps_WithoutTimes_LeaveOutOnlyAStepLongerThanAGpsStep()
    {
        WalkedDistance.CountedSteps(PathWithAGap, null, Limits).Should().Equal(true, true, false, true);
    }

    [Fact]
    public void CountedSteps_ALongStepWalkedSlowly_Counts()
    {
        // Arrange: the 500 m gap took 6 minutes, as when the phone paused the recording
        var times = Times(0, 7, 14, 374, 381);

        // Act
        var counted = WalkedDistance.CountedSteps(PathWithAGap, times, Limits);

        // Assert
        counted.Should().Equal(true, true, true, true);
    }

    [Fact]
    public void CountedSteps_AJumpFasterThanTheLimit_IsLeftOut()
    {
        // Arrange: the 500 m gap took 2 seconds, a GPS jump
        var times = Times(0, 7, 14, 16, 23);

        // Act
        var counted = WalkedDistance.CountedSteps(PathWithAGap, times, Limits);

        // Assert
        counted[2].Should().BeFalse();
    }

    [Fact]
    public void Metres_IsTheSumOfTheCountedSteps()
    {
        // Arrange
        var times = Times(0, 7, 14, 16, 23);
        var steps = PathMetrics.StepMetres(PathWithAGap);

        // Act
        var counted = WalkedDistance.CountedSteps(PathWithAGap, times, Limits);

        // Assert
        WalkedDistance.Metres(steps, times, Limits).Should().BeApproximately(steps.Where((_, i) => counted[i]).Sum(), 0.001);
    }
}
