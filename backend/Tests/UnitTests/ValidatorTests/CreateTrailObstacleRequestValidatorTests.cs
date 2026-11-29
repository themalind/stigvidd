// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using AwesomeAssertions;
using Core.Validators.Trails;
using WebDataContracts.RequestModels.TrailObstacle;

namespace UnitTests.ValidatorTests;

public class CreateTrailObstacleRequestValidatorTests
{
    private readonly CreateTrailObstacleRequestValidator _validator = new();

    private static CreateTrailObstacleRequest Request(string? description)
    {
        return new()
        {
            TrailIdentifier = "11a1b2c3-d4e5-4f6a-7b8c-9d0e1f2a3b4c",
            Description = description,
            IssueType = "FallenTree",
        };
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("   ")]
    public void Validate_WithoutDescription_ShouldPass(string? description)
    {
        // Act
        var result = _validator.Validate(Request(description));

        // Assert
        result.IsValid.Should().BeTrue();
    }

    [Fact]
    public void Validate_WithLongEnoughDescription_ShouldPass()
    {
        // Act
        var result = _validator.Validate(Request("Stort träd blockerar stigen."));

        // Assert
        result.IsValid.Should().BeTrue();
    }

    [Fact]
    public void Validate_WithDescriptionPaddedToTheMinimum_ShouldFail()
    {
        // Act
        var result = _validator.Validate(Request("              x"));

        // Assert
        result.IsValid.Should().BeFalse();
    }

    [Fact]
    public void Validate_WithDescriptionOverTheMaximum_ShouldFail()
    {
        // Act
        var result = _validator.Validate(Request(new string('a', TrailObstacleLimits.DescriptionMax + 1)));

        // Assert
        result.IsValid.Should().BeFalse();
    }
}
