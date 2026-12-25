// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using AwesomeAssertions;
using Core.Interfaces.Services;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Logging.Abstractions;
using Moq;
using StigviddAPI.BackgroundServices;

namespace UnitTests.BackgroundServices;

public class PeriodicJobTests
{
    private sealed class FailsTheFirstTime : PeriodicJob
    {
        private int _runs;

        public FailsTheFirstTime(ILogger logger)
            : base(new ServiceCollection().BuildServiceProvider().GetRequiredService<IServiceScopeFactory>(), Mock.Of<IMaintenanceGate>(), logger, TimeSpan.FromMilliseconds(20))
        {
        }

        public TaskCompletionSource RanAgain { get; } = new();

        protected override Task RunAsync(IServiceProvider services, CancellationToken stoppingToken)
        {
            if (++_runs == 1)
                throw new InvalidOperationException("The database is gone.");

            RanAgain.TrySetResult();
            return Task.CompletedTask;
        }
    }

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    [Fact]
    public async Task AFailedRun_IsLoggedAndTheNextOneStillRuns()
    {
        // Arrange
        var logger = new RecordingLogger<PeriodicJob>();
        using var job = new FailsTheFirstTime(logger);

        // Act
        await job.StartAsync(Token);
        await job.RanAgain.Task.WaitAsync(TimeSpan.FromSeconds(10), Token);
        await job.StopAsync(Token);

        // Assert
        var entry = logger.Entries.Should().ContainSingle().Subject;
        entry.Level.Should().Be(LogLevel.Error);
        entry.Values["Job"].Should().Be(nameof(FailsTheFirstTime));
    }

    [Theory]
    [InlineData("0")]
    [InlineData("-1")]
    public async Task ObstacleCleanup_WithAnIntervalThatIsNotPositive_StillRuns(string hours)
    {
        // Arrange
        var ran = new TaskCompletionSource();
        var repository = new Mock<ITrailObstacleRepository>();
        repository.Setup(r => r.DeleteExpiredObstaclesAsync(It.IsAny<CancellationToken>()))
            .Callback(() => ran.TrySetResult())
            .ReturnsAsync(new ExpiredObstacles(0, []));
        var scopes = new ServiceCollection()
            .AddSingleton(repository.Object)
            .AddSingleton(Mock.Of<IWebDavService>())
            .BuildServiceProvider()
            .GetRequiredService<IServiceScopeFactory>();
        var configuration = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?> { ["ObstacleRetention:CleanupIntervalHours"] = hours })
            .Build();
        using var cleanup = new ExpiredObstacleCleanupService(
            scopes, Mock.Of<IMaintenanceGate>(), NullLogger<ExpiredObstacleCleanupService>.Instance, configuration);

        // Act
        await cleanup.StartAsync(Token);

        // Assert
        await ran.Task.Awaiting(t => t.WaitAsync(TimeSpan.FromSeconds(10), Token)).Should().NotThrowAsync();
        await cleanup.StopAsync(Token);
    }
}
