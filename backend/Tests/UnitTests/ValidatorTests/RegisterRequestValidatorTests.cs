// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Core.Validators.Account;
using AwesomeAssertions;
using WebDataContracts.RequestModels.Account;

namespace UnitTests.ValidatorTests;

public class RegisterRequestValidatorTests
{
    private readonly RegisterRequestValidator _validator = new();

    [Fact]
    public void Validate_WithValidData_ShouldPass()
    {
        // Arrange
        var request = new RegisterRequest { Password = "Password123!",Email = "test@example.com", NickName = "Vandrar" };

        // Act
        var result = _validator.Validate(request);

        // Assert
        result.IsValid.Should().BeTrue();
    }

    [Fact]
    public void Validate_WithEmptyEmail_ShouldFail()
    {
        // Arrange
        var request = new RegisterRequest { Password = "Password123!",Email = string.Empty, NickName = "Vandrar" };

        // Act
        var result = _validator.Validate(request);

        // Assert
        result.IsValid.Should().BeFalse();
    }

    [Fact]
    public void Validate_WithInvalidEmailFormat_ShouldFail()
    {
        // Arrange
        var request = new RegisterRequest { Password = "Password123!",Email = "not-an-email", NickName = "Vandrar" };

        // Act
        var result = _validator.Validate(request);

        // Assert
        result.IsValid.Should().BeFalse();
    }

    [Fact]
    public void Validate_WithEmptyNickName_ShouldFail()
    {
        // Arrange
        var request = new RegisterRequest { Password = "Password123!",Email = "test@example.com", NickName = string.Empty };

        // Act
        var result = _validator.Validate(request);

        // Assert
        result.IsValid.Should().BeFalse();
    }

    [Theory]
    [InlineData("B", false)]
    [InlineData("Bo", true)]
    public void Validate_NickNameMinimumIsTwoCharacters(string nickName, bool expectedValid)
    {
        // Arrange
        var request = new RegisterRequest { Password = "Password123!",Email = "test@example.com", NickName = nickName };

        // Act
        var result = _validator.Validate(request);

        // Assert
        result.IsValid.Should().Be(expectedValid);
    }

    [Theory]
    [InlineData("Åsa_Örn-75", true)]
    [InlineData("Vandrar ", false)]
    [InlineData("Vandrar\n", false)]
    [InlineData("Vand\u200Brar", false)]
    [InlineData("Vand rar", false)]
    public void Validate_NickNameAllowsOnlyLettersDigitsUnderscoreAndHyphen(string nickName, bool expectedValid)
    {
        // Arrange
        var request = new RegisterRequest { Password = "Password123!", Email = "test@example.com", NickName = nickName };

        // Act
        var result = _validator.Validate(request);

        // Assert
        result.IsValid.Should().Be(expectedValid);
    }

    [Fact]
    public void Validate_WithNickNameExceeding20Characters_ShouldFail()
    {
        // Arrange
        var request = new RegisterRequest { Password = "Password123!",Email = "test@example.com", NickName = new string('a', 21) };

        // Act
        var result = _validator.Validate(request);

        // Assert
        result.IsValid.Should().BeFalse();
    }

    [Fact]
    public void Validate_WithNickNameExactly20Characters_ShouldPass()
    {
        // Arrange
        var request = new RegisterRequest { Password = "Password123!",Email = "test@example.com", NickName = new string('a', 20) };

        // Act
        var result = _validator.Validate(request);

        // Assert
        result.IsValid.Should().BeTrue();
    }
}
