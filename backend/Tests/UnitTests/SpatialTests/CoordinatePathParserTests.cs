// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using System.Globalization;
using AwesomeAssertions;
using Core.Spatial;
using Core.Validators.Hikes;
using FluentValidation.TestHelper;
using WebDataContracts.RequestModels.Hike;

namespace UnitTests.SpatialTests;

public class CoordinatePathParserTests
{
    private const int FixesInTheLongestRecording = 12 * 60 * 60;

    private static string Path(int points)
    {
        return "[" + string.Join(',', Enumerable.Range(0, points).Select(i => string.Create(
            CultureInfo.InvariantCulture, $"{{\"latitude\":57.7209612345678{i % 10},\"longitude\":12.9402123456789{i % 10},\"time\":{1_765_000_000_000 + i * 1000L},\"segment\":{i / 1000}}}"))) + "]";
    }

    [Fact]
    public void TheLongestRecording_IsAcceptedByTheValidatorAndTheParser()
    {
        // Arrange
        var json = Path(FixesInTheLongestRecording);

        // Act
        var path = CoordinatePathParser.TryParse(json);
        var validation = new CreateHikeRequestValidator().TestValidate(new CreateHikeRequest
        {
            Name = "Långtur", HikeLength = 80, Duration = 43_200_000, Coordinates = json,
        });

        // Assert
        path.Should().NotBeNull();
        path.NumPoints.Should().Be(FixesInTheLongestRecording);
        validation.ShouldNotHaveValidationErrorFor(r => r.Coordinates);
    }

    [Fact]
    public void MoreThanTheLimit_IsRefused()
    {
        CoordinatePathParser.TryParse(Path(CoordinatePathParser.MaxCoordinates + 1)).Should().BeNull();
    }
}
