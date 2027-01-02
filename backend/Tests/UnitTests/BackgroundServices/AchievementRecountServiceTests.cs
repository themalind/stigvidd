// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using AwesomeAssertions;
using Core.Interfaces.Services;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Moq;
using StigviddAPI.BackgroundServices;

namespace UnitTests.BackgroundServices;

public class AchievementRecountServiceTests
{
    private readonly Mock<IAchievementSettingsRepository> _settings = new();
    private readonly Mock<IAchievementService> _achievements = new();
    private readonly Mock<IMaintenanceGate> _maintenance = new();
    private readonly RecordingLogger<AchievementRecountService> _logger = new();
    private readonly TaskCompletionSource _lastRecounted = new();

    public AchievementRecountServiceTests()
    {
        _settings.Setup(r => r.GetEnabledUserIdsAsync(It.IsAny<CancellationToken>())).ReturnsAsync([1, 2]);
        _achievements.Setup(s => s.RecountAsync(2, It.IsAny<CancellationToken>()))
            .Callback(() => _lastRecounted.TrySetResult()).Returns(Task.CompletedTask);
    }

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    private async Task RunToTheLastUserAsync()
    {
        var scopes = new ServiceCollection().AddSingleton(_settings.Object).AddSingleton(_achievements.Object)
            .BuildServiceProvider().GetRequiredService<IServiceScopeFactory>();
        using var job = new AchievementRecountService(scopes, _maintenance.Object, _logger, new ConfigurationBuilder().Build());

        await job.StartAsync(Token);
        await _lastRecounted.Task.WaitAsync(TimeSpan.FromSeconds(10), Token);
        await job.StopAsync(Token);
    }

    [Fact]
    public async Task OneUserThatFails_IsLogged_AndTheRestAreStillRecounted()
    {
        // Arrange
        _achievements.Setup(s => s.RecountAsync(1, It.IsAny<CancellationToken>())).ThrowsAsync(new InvalidOperationException("Broken."));

        // Act
        await RunToTheLastUserAsync();

        // Assert
        var entry = _logger.Entries.Should().ContainSingle().Subject;
        entry.Level.Should().Be(LogLevel.Error);
        entry.Values["userId"].Should().Be(1);
    }

    [Fact]
    public async Task EveryUser_WaitsForMaintenanceToEnd()
    {
        // Act
        await RunToTheLastUserAsync();

        // Assert
        _maintenance.Verify(m => m.WaitWhilePausedAsync(It.IsAny<CancellationToken>()), Times.Exactly(3));
    }
}
