// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using AwesomeAssertions;
using Infrastructure.Data.Entities;
using Microsoft.EntityFrameworkCore;
using UnitTests.DomainEvents;

namespace UnitTests.RepositoryTests;

public class AchievementSettingsRepositoryTests : TestBase
{
    private const int UserId = 1;

    [Fact]
    public async Task TurningOn_SavesAnAchievementsEnabledEventWithTheSetting_ThenPokesTheDispatcher()
    {
        // Arrange
        var factory = CreateSeededFactory();
        var signal = new RecordingSignal();
        var repo = new AchievementSettingsRepository(factory, signal);

        // Act
        await repo.UpdateAsync(UserId, true, null, [], TestContext.Current.CancellationToken);

        // Assert
        signal.Pokes.Should().Be(1);
        using var db = await factory.CreateDbContextAsync(TestContext.Current.CancellationToken);
        (await db.UserAchievementSettings.SingleAsync(TestContext.Current.CancellationToken)).Enabled.Should().BeTrue();
        var stored = db.DomainEvents.Should().ContainSingle().Which;
        stored.EventType.Should().Be("achievements.enabled");
        stored.EntityKey.Should().Be("user:1");
    }

    [Fact]
    public async Task TurningOff_RaisesNoEvent()
    {
        // Arrange
        var factory = CreateSeededFactory();
        var signal = new RecordingSignal();
        var repo = new AchievementSettingsRepository(factory, signal);

        // Act
        await repo.UpdateAsync(UserId, false, null, [], TestContext.Current.CancellationToken);

        // Assert
        signal.Pokes.Should().Be(0);
        using var db = await factory.CreateDbContextAsync(TestContext.Current.CancellationToken);
        db.DomainEvents.Should().BeEmpty();
    }

    [Fact]
    public async Task SavingWhileAlreadyOn_RaisesNoSecondEvent_AndStoresNoBackfill()
    {
        // Arrange
        var factory = CreateSeededFactory();
        var signal = new RecordingSignal();
        var repo = new AchievementSettingsRepository(factory, signal);
        var ctoken = TestContext.Current.CancellationToken;
        await repo.UpdateAsync(UserId, true, null, [], ctoken);

        // Act
        await repo.UpdateAsync(UserId, true, true, [new HikeMetrics { HikeId = 1, PathFingerprint = "x", CountedKm = 1m }], ctoken);

        // Assert
        signal.Pokes.Should().Be(1);
        using var db = await factory.CreateDbContextAsync(ctoken);
        db.DomainEvents.Should().ContainSingle();
        db.HikeMetrics.Should().NotContain(m => m.PathFingerprint == "x");
        (await db.UserAchievementSettings.SingleAsync(ctoken)).ShowSecret.Should().BeTrue();
    }

    [Fact]
    public async Task ANullShowSecret_KeepsTheStoredChoice()
    {
        // Arrange
        var factory = CreateSeededFactory();
        var repo = new AchievementSettingsRepository(factory, new RecordingSignal());
        var ctoken = TestContext.Current.CancellationToken;
        await repo.UpdateAsync(UserId, true, true, [], ctoken);

        // Act
        await repo.UpdateAsync(UserId, false, null, [], ctoken);

        // Assert
        using var db = await factory.CreateDbContextAsync(ctoken);
        var settings = await db.UserAchievementSettings.SingleAsync(ctoken);
        settings.Enabled.Should().BeFalse();
        settings.ShowSecret.Should().BeTrue();
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task ANullEnabled_KeepsAchievementsAsTheyWere(bool enabled)
    {
        // Arrange
        var factory = CreateSeededFactory();
        var signal = new RecordingSignal();
        var repo = new AchievementSettingsRepository(factory, signal);
        var ctoken = TestContext.Current.CancellationToken;
        await repo.UpdateAsync(UserId, enabled, null, [], ctoken);
        var pokes = signal.Pokes;

        // Act
        await repo.UpdateAsync(UserId, null, true, [], ctoken);

        // Assert
        signal.Pokes.Should().Be(pokes);
        using var db = await factory.CreateDbContextAsync(ctoken);
        var settings = await db.UserAchievementSettings.SingleAsync(ctoken);
        settings.Enabled.Should().Be(enabled);
        settings.ShowSecret.Should().BeTrue();
    }

    [Fact]
    public async Task FirstEnabledAt_IsSetOnTheFirstTurnOn_AndNeverMoved()
    {
        // Arrange
        var ctoken = TestContext.Current.CancellationToken;
        var factory = CreateSeededFactory();
        var repo = new AchievementSettingsRepository(factory, new RecordingSignal());
        await repo.UpdateAsync(UserId, false, true, [], ctoken);
        DateTime? beforeOn;
        using (var db = await factory.CreateDbContextAsync(ctoken))
        {
            beforeOn = (await db.UserAchievementSettings.SingleAsync(ctoken)).FirstEnabledAt;
        }

        // Act
        await repo.UpdateAsync(UserId, true, null, [], ctoken);
        DateTime? firstOn;
        using (var db = await factory.CreateDbContextAsync(ctoken))
        {
            firstOn = (await db.UserAchievementSettings.SingleAsync(ctoken)).FirstEnabledAt;
        }
        await repo.UpdateAsync(UserId, false, null, [], ctoken);
        await repo.UpdateAsync(UserId, true, null, [], ctoken);

        // Assert
        beforeOn.Should().BeNull();
        firstOn.Should().NotBeNull();
        using var after = await factory.CreateDbContextAsync(ctoken);
        (await after.UserAchievementSettings.SingleAsync(ctoken)).FirstEnabledAt.Should().Be(firstOn);
    }
}
