// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using AwesomeAssertions;
using Core.Interfaces.Services;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging.Abstractions;
using Moq;
using StigviddAPI.BackgroundServices;

namespace UnitTests.BackgroundServices;

public class MediaReprocessDispatcherTests
{
    private static CancellationToken Token => TestContext.Current.CancellationToken;

    [Fact]
    public async Task WhenTheResetFails_StillQueuesThePendingItems()
    {
        // Arrange
        var queued = new TaskCompletionSource<int>();
        var repository = new Mock<IMediaReprocessRepository>();
        repository.Setup(r => r.ResetInterruptedAsync(It.IsAny<CancellationToken>()))
            .ThrowsAsync(new InvalidOperationException("The database is gone."));
        repository.Setup(r => r.GetPendingItemIdsAsync(It.IsAny<CancellationToken>())).ReturnsAsync([7]);
        var queue = new Mock<IMediaReprocessQueue>();
        queue.Setup(q => q.Enqueue(It.IsAny<int>())).Callback<int>(queued.SetResult);
        queue.Setup(q => q.DequeueAllAsync(It.IsAny<CancellationToken>())).Returns(AsyncEnumerable.Empty<int>());
        var scopes = new ServiceCollection().AddSingleton(repository.Object).BuildServiceProvider().GetRequiredService<IServiceScopeFactory>();
        using var dispatcher = new MediaReprocessDispatcher(
            queue.Object, scopes, Mock.Of<IMaintenanceGate>(), NullLogger<MediaReprocessDispatcher>.Instance);

        // Act
        await dispatcher.StartAsync(Token);

        // Assert
        (await queued.Task.WaitAsync(TimeSpan.FromSeconds(10), Token)).Should().Be(7);
    }
}
