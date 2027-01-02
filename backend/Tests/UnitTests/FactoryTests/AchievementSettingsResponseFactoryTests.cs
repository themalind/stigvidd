// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using AwesomeAssertions;
using Infrastructure.Data.Entities;

namespace UnitTests.FactoryTests;

public class AchievementSettingsResponseFactoryTests
{
    [Fact]
    public void Create_WithoutARow_IsOff()
    {
        // Act
        var response = new AchievementSettingsResponseFactory().Create(null);

        // Assert
        response.Enabled.Should().BeFalse();
        response.ShowTitleToFriends.Should().BeFalse();
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public void Create_WithARow_GivesItsState(bool enabled)
    {
        // Act
        var response = new AchievementSettingsResponseFactory().Create(
            new UserAchievementSettings { UserId = 1, Enabled = enabled });

        // Assert
        response.Enabled.Should().Be(enabled);
    }
}
