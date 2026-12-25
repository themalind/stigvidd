// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using AwesomeAssertions;
using WebDataContracts;

namespace UnitTests.ServiceTests;

public class HikeTrackTimesParserTests
{
    // keep-comment: 2026-12-05 10:00:00 UTC
    private const double Start = 1_796_464_800_000;

    private static RecordedCoordinate Point(double? time, double? segment = 0)
    {
        return new RecordedCoordinate(12.9, 57.7, time, segment);
    }

    [Fact]
    public void Parse_WithTimesAndSegments_StoresStartOffsetsAndSegmentStarts()
    {
        // Arrange
        RecordedCoordinate[] points =
        [
            Point(Start, 0),
            Point(Start + 3_000, 0),
            Point(Start + 600_000, 1),
            Point(Start + 603_400, 1),
            Point(Start + 1_200_000, 3),
        ];

        // Act
        var times = HikeTrackTimesParser.Parse(points, 60);

        // Assert
        times.Should().NotBeNull();
        times.StartedAt.Should().Be(new DateTime(2026, 12, 5, 10, 0, 0, DateTimeKind.Utc));
        times.StartedAt.Kind.Should().Be(DateTimeKind.Utc);
        times.UtcOffsetMinutes.Should().Be(60);
        times.PointOffsetsSeconds.Should().Equal(0, 3, 600, 603, 1200);
        times.SegmentStarts.Should().Equal(0, 2, 4);
    }

    [Fact]
    public void Parse_WithoutTimes_ReturnsNull()
    {
        // Arrange
        RecordedCoordinate[] points = [Point(null, null), Point(null, null)];

        // Act
        var times = HikeTrackTimesParser.Parse(points, 60);

        // Assert
        times.Should().BeNull();
    }

    [Fact]
    public void Parse_WhenOnePointLacksATime_ReturnsNull()
    {
        // Arrange
        RecordedCoordinate[] points = [Point(Start), Point(null), Point(Start + 6_000)];

        // Act
        var times = HikeTrackTimesParser.Parse(points, null);

        // Assert
        times.Should().BeNull();
    }

    [Fact]
    public void Parse_WhenOnePointLacksASegment_ReturnsNull()
    {
        // Arrange
        RecordedCoordinate[] points = [Point(Start), Point(Start + 3_000, null)];

        // Act
        var times = HikeTrackTimesParser.Parse(points, null);

        // Assert
        times.Should().BeNull();
    }

    [Fact]
    public void Parse_WhenTimeGoesBackwards_ReturnsNull()
    {
        // Arrange
        RecordedCoordinate[] points = [Point(Start), Point(Start + 3_000), Point(Start + 2_000)];

        // Act
        var times = HikeTrackTimesParser.Parse(points, null);

        // Assert
        times.Should().BeNull();
    }

    [Fact]
    public void Parse_WhenTwoPointsShareATime_KeepsTheTimes()
    {
        // Arrange
        RecordedCoordinate[] points = [Point(Start), Point(Start), Point(Start + 3_000)];

        // Act
        var times = HikeTrackTimesParser.Parse(points, null);

        // Assert
        times.Should().NotBeNull();
    }

    [Fact]
    public void Parse_WhenSegmentGoesBackwards_ReturnsNull()
    {
        // Arrange
        RecordedCoordinate[] points = [Point(Start, 0), Point(Start + 3_000, 1), Point(Start + 6_000, 0)];

        // Act
        var times = HikeTrackTimesParser.Parse(points, null);

        // Assert
        times.Should().BeNull();
    }

    [Theory]
    [InlineData(1_796_464_800_000.5)]
    [InlineData(-1)]
    [InlineData(double.NaN)]
    [InlineData(double.PositiveInfinity)]
    [InlineData(1e20)]
    public void Parse_WhenATimeIsNotAWholeEpochMillisecond_ReturnsNull(double badTime)
    {
        // Arrange
        RecordedCoordinate[] points = [Point(Start), Point(badTime)];

        // Act
        var times = HikeTrackTimesParser.Parse(points, null);

        // Assert
        times.Should().BeNull();
    }

    [Fact]
    public void Parse_WhenATimeIsTooLateForTheWalkersClock_ReturnsNull()
    {
        // Arrange: 9999-12-31 23:59 UTC is past the last DateTime at UTC+14
        RecordedCoordinate[] points = [Point(253_402_300_740_000), Point(253_402_300_743_000)];

        // Act
        var times = HikeTrackTimesParser.Parse(points, 840);

        // Assert
        times.Should().BeNull();
    }

    [Theory]
    [InlineData(0.5)]
    [InlineData(-1)]
    [InlineData(double.NaN)]
    public void Parse_WhenASegmentIsNotAWholeNonNegativeNumber_ReturnsNull(double badSegment)
    {
        // Arrange
        RecordedCoordinate[] points = [Point(Start, 0), Point(Start + 3_000, badSegment)];

        // Act
        var times = HikeTrackTimesParser.Parse(points, null);

        // Assert
        times.Should().BeNull();
    }

    [Theory]
    [InlineData(841)]
    [InlineData(-841)]
    public void Parse_WithAnImpossibleUtcOffset_KeepsTheTimesAndDropsTheOffset(int offset)
    {
        // Arrange
        RecordedCoordinate[] points = [Point(Start), Point(Start + 3_000)];

        // Act
        var times = HikeTrackTimesParser.Parse(points, offset);

        // Assert
        times.Should().NotBeNull();
        times.UtcOffsetMinutes.Should().BeNull();
    }

    [Theory]
    [InlineData(840)]
    [InlineData(-720)]
    [InlineData(0)]
    public void Parse_WithAPossibleUtcOffset_KeepsIt(int offset)
    {
        // Arrange
        RecordedCoordinate[] points = [Point(Start), Point(Start + 3_000)];

        // Act
        var times = HikeTrackTimesParser.Parse(points, offset);

        // Assert
        times.Should().NotBeNull();
        times.UtcOffsetMinutes.Should().Be(offset);
    }

    [Fact]
    public void Parse_WithoutPoints_ReturnsNull()
    {
        // Act
        var times = HikeTrackTimesParser.Parse([], 60);

        // Assert
        times.Should().BeNull();
    }
}
