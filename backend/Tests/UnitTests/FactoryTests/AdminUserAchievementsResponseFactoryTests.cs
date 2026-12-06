// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using AwesomeAssertions;
using Infrastructure.Data.Entities;

namespace UnitTests.FactoryTests;

public class AdminUserAchievementsResponseFactoryTests
{
    [Fact]
    public void Create_CopiesEveryBadgeField()
    {
        var unlockedAt = new DateTime(2026, 12, 5, 18, 0, 0, DateTimeKind.Utc);
        var badge = new UserAchievement
        {
            UserId = 7,
            Key = "distance.total.5",
            UnlockedAt = unlockedAt,
            KmTotalAtUnlock = 5.25m,
            SeenAt = unlockedAt.AddHours(1),
            Backdated = true,
        };

        var response = new AdminUserAchievementsResponseFactory().Create(new UserAchievementSettings { UserId = 7, Enabled = true }, [badge]);

        response.Enabled.Should().BeTrue();
        var only = response.Achievements.Should().ContainSingle().Which;
        only.Key.Should().Be("distance.total.5");
        only.UnlockedAt.Should().Be(unlockedAt);
        only.KmTotalAtUnlock.Should().Be(5.25m);
        only.SeenAt.Should().Be(unlockedAt.AddHours(1));
        only.Backdated.Should().BeTrue();
    }

    [Fact]
    public void Create_WithoutASettingsRow_IsOff()
    {
        new AdminUserAchievementsResponseFactory().Create(null, []).Enabled.Should().BeFalse();
    }
}
