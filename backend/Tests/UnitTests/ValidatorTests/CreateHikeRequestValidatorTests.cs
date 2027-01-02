// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Core.Validators.Hikes;
using AwesomeAssertions;
using WebDataContracts.RequestModels.Hike;

namespace UnitTests.ValidatorTests;

public class CreateHikeRequestValidatorTests
{
    private readonly CreateHikeRequestValidator _validator = new();

    private static CreateHikeRequest ValidRequest()
    {
        return new()
        {
            Name = "Sommarleden",
            HikeLength = 5.0m,
            Duration = 90,
            Coordinates = "59.3293,18.0686",
        };
    }

    // --- Name ---

    [Fact]
    public void Validate_WithValidName_ShouldPass()
    {
        var result = _validator.Validate(ValidRequest());

        result.IsValid.Should().BeTrue();
    }

    [Fact]
    public void Validate_WithEmptyName_ShouldFail()
    {
        var request = ValidRequest();
        request.Name = string.Empty;

        var result = _validator.Validate(request);

        result.IsValid.Should().BeFalse();
    }

    [Fact]
    public void Validate_WithNameAtMaxLength_ShouldPass()
    {
        var request = ValidRequest();
        request.Name = new string('a', 40);

        var result = _validator.Validate(request);

        result.IsValid.Should().BeTrue();
    }

    [Fact]
    public void Validate_WithNameExceedingMaxLength_ShouldFail()
    {
        var request = ValidRequest();
        request.Name = new string('a', 41);

        var result = _validator.Validate(request);

        result.IsValid.Should().BeFalse();
    }

    // --- HikeLength ---

    [Fact]
    public void Validate_WithHikeLengthGreaterThanZero_ShouldPass()
    {
        var request = ValidRequest();
        request.HikeLength = 0.1m;

        var result = _validator.Validate(request);

        result.IsValid.Should().BeTrue();
    }

    [Fact]
    public void Validate_WithHikeLengthZero_ShouldFail()
    {
        var request = ValidRequest();
        request.HikeLength = 0;

        var result = _validator.Validate(request);

        result.IsValid.Should().BeFalse();
    }

    [Fact]
    public void Validate_WithNegativeHikeLength_ShouldFail()
    {
        var request = ValidRequest();
        request.HikeLength = -1m;

        var result = _validator.Validate(request);

        result.IsValid.Should().BeFalse();
    }

    // --- Duration ---

    [Fact]
    public void Validate_WithDurationGreaterThanZero_ShouldPass()
    {
        var request = ValidRequest();
        request.Duration = 1;

        var result = _validator.Validate(request);

        result.IsValid.Should().BeTrue();
    }

    [Fact]
    public void Validate_WithDurationZero_ShouldFail()
    {
        var request = ValidRequest();
        request.Duration = 0;

        var result = _validator.Validate(request);

        result.IsValid.Should().BeFalse();
    }

    [Fact]
    public void Validate_WithNegativeDuration_ShouldFail()
    {
        var request = ValidRequest();
        request.Duration = -1;

        var result = _validator.Validate(request);

        result.IsValid.Should().BeFalse();
    }

    // --- Coordinates ---

    [Fact]
    public void Validate_WithValidCoordinates_ShouldPass()
    {
        var request = ValidRequest();
        request.Coordinates = "59.3293,18.0686";

        var result = _validator.Validate(request);

        result.IsValid.Should().BeTrue();
    }

    [Fact]
    public void Validate_WithEmptyCoordinates_ShouldFail()
    {
        var request = ValidRequest();
        request.Coordinates = string.Empty;

        var result = _validator.Validate(request);

        result.IsValid.Should().BeFalse();
    }

    [Fact]
    public void Validate_WithCoordinatesExceedingMaxLength_ShouldFail()
    {
        var request = ValidRequest();
        request.Coordinates = new string('0', Core.Spatial.CoordinatePathParser.MaxJsonLength + 1);

        var result = _validator.Validate(request);

        result.IsValid.Should().BeFalse();
    }

    // --- ParkingInfo ---

    [Fact]
    public void Validate_WithNullParkingInfo_ShouldPass()
    {
        var request = ValidRequest();
        request.ParkingInfo = null;

        var result = _validator.Validate(request);

        result.IsValid.Should().BeTrue();
    }

    [Fact]
    public void Validate_WithValidParkingInfo_ShouldPass()
    {
        var request = ValidRequest();
        request.ParkingInfo = "Gratis parkering vid entrén.";

        var result = _validator.Validate(request);

        result.IsValid.Should().BeTrue();
    }

    [Fact]
    public void Validate_WithEmptyParkingInfo_ShouldFail()
    {
        var request = ValidRequest();
        request.ParkingInfo = string.Empty;

        var result = _validator.Validate(request);

        result.IsValid.Should().BeFalse();
    }

    [Fact]
    public void Validate_WithParkingInfoExceedingMaxLength_ShouldFail()
    {
        var request = ValidRequest();
        request.ParkingInfo = new string('a', 201);

        var result = _validator.Validate(request);

        result.IsValid.Should().BeFalse();
    }

    // --- GettingThere ---

    [Fact]
    public void Validate_WithNullGettingThere_ShouldPass()
    {
        var request = ValidRequest();
        request.GettingThere = null;

        var result = _validator.Validate(request);

        result.IsValid.Should().BeTrue();
    }

    [Fact]
    public void Validate_WithValidGettingThere_ShouldPass()
    {
        var request = ValidRequest();
        request.GettingThere = "Ta buss 500 och gå 200 m.";

        var result = _validator.Validate(request);

        result.IsValid.Should().BeTrue();
    }

    [Fact]
    public void Validate_WithEmptyGettingThere_ShouldFail()
    {
        var request = ValidRequest();
        request.GettingThere = string.Empty;

        var result = _validator.Validate(request);

        result.IsValid.Should().BeFalse();
    }

    [Fact]
    public void Validate_WithGettingThereExceedingMaxLength_ShouldFail()
    {
        var request = ValidRequest();
        request.GettingThere = new string('a', 201);

        var result = _validator.Validate(request);

        result.IsValid.Should().BeFalse();
    }

    // --- Description ---

    [Fact]
    public void Validate_WithNullDescription_ShouldPass()
    {
        var request = ValidRequest();
        request.Description = null;

        var result = _validator.Validate(request);

        result.IsValid.Should().BeTrue();
    }

    [Fact]
    public void Validate_WithValidDescription_ShouldPass()
    {
        var request = ValidRequest();
        request.Description = "En fin promenad längs sjön.";

        var result = _validator.Validate(request);

        result.IsValid.Should().BeTrue();
    }

    [Fact]
    public void Validate_WithEmptyDescription_ShouldFail()
    {
        var request = ValidRequest();
        request.Description = string.Empty;

        var result = _validator.Validate(request);

        result.IsValid.Should().BeFalse();
    }

    [Fact]
    public void Validate_WithDescriptionExceedingMaxLength_ShouldFail()
    {
        var request = ValidRequest();
        request.Description = new string('a', 501);

        var result = _validator.Validate(request);

        result.IsValid.Should().BeFalse();
    }

    [Theory]
    [InlineData(null, true)]
    [InlineData("11a1b2c3-d4e5-4f6a-7b8c-9d0e1f2a3b4c", true)]
    [InlineData("", false)]
    public void Validate_TheWalkedRoutesIdentifier_IsOptionalButNeverEmpty(string? identifier, bool valid)
    {
        var request = ValidRequest();
        request.TrailIdentifier = identifier;
        _validator.Validate(request).IsValid.Should().Be(valid);

        request.TrailIdentifier = null;
        request.SharedHikeIdentifier = identifier;
        _validator.Validate(request).IsValid.Should().Be(valid);
    }

    [Fact]
    public void Validate_WithTheWalkedRoutesIdentifierExceedingMaxLength_ShouldFail()
    {
        var request = ValidRequest();
        request.TrailIdentifier = new string('a', 101);
        _validator.Validate(request).IsValid.Should().BeFalse();

        request.TrailIdentifier = null;
        request.SharedHikeIdentifier = new string('a', 101);
        _validator.Validate(request).IsValid.Should().BeFalse();
    }
}
