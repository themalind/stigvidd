// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using AwesomeAssertions;
using Core.Interfaces.Services;
using Infrastructure.Data.Entities;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging.Abstractions;
using Moq;
using StigviddAPI.BackgroundServices;

namespace UnitTests.BackgroundServices;

public class MailJobsTests
{
    private static readonly InvalidOperationException Broken = new("The database is gone.");

    private readonly Mock<IMailOutboxRepository> _repository = new();
    private readonly Mock<IMailSender> _sender = new();

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    private IServiceScopeFactory Scopes()
    {
        return new ServiceCollection().AddSingleton(_repository.Object).AddSingleton(_sender.Object)
            .BuildServiceProvider().GetRequiredService<IServiceScopeFactory>();
    }

    [Fact]
    public async Task Dispatcher_MarksASentMailEvenWhenTheApiIsStopping()
    {
        // Arrange
        using var stopping = CancellationTokenSource.CreateLinkedTokenSource(Token);
        var marked = new TaskCompletionSource<CancellationToken>();
        _repository.Setup(r => r.GetPendingIdsAsync(It.IsAny<CancellationToken>())).ReturnsAsync([]);
        _repository.Setup(r => r.ClaimAsync(1, It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<OutboxEmail>.Success(new OutboxEmail
            {
                Id = 1,
                ToAddress = "a@example.com",
                Subject = "Hej",
                BodyHtml = "Hej",
                BodyText = "Hej",
                NextAttemptAt = DateTime.UtcNow.AddMinutes(-1),
            }));
        _repository.Setup(r => r.MarkSentAsync(1, It.IsAny<CancellationToken>()))
            .Callback((int _, CancellationToken token) => marked.SetResult(token))
            .ReturnsAsync(RepositoryResult.Success());
        _sender.Setup(s => s.SendAsync(It.IsAny<OutboxEmail>(), It.IsAny<CancellationToken>()))
            .Callback(stopping.Cancel)
            .ReturnsAsync(MailSendResult.Ok());
        var queue = new Mock<IMailOutboxQueue>();
        queue.Setup(q => q.DequeueAllAsync(It.IsAny<CancellationToken>())).Returns(new[] { 1 }.ToAsyncEnumerable());
        using var dispatcher = new MailOutboxDispatcher(
            queue.Object, Scopes(), Mock.Of<IMaintenanceGate>(), NullLogger<MailOutboxDispatcher>.Instance, new ConfigurationBuilder().Build());

        // Act
        await dispatcher.StartAsync(stopping.Token);
        var token = await marked.Task.WaitAsync(TimeSpan.FromSeconds(10), Token);

        // Assert
        token.IsCancellationRequested.Should().BeFalse();
    }

    [Fact]
    public async Task Retention_WhenOneStepFails_StillRunsTheOthers()
    {
        // Arrange
        var last = new TaskCompletionSource();
        _repository.Setup(r => r.RedactBodiesBeforeAsync(It.IsAny<DateTime>(), It.IsAny<CancellationToken>())).ThrowsAsync(Broken);
        _repository.Setup(r => r.PurgeSentBeforeAsync(It.IsAny<DateTime>(), It.IsAny<CancellationToken>())).ThrowsAsync(Broken);
        _repository.Setup(r => r.PurgeSettledBeforeAsync(It.IsAny<DateTime>(), It.IsAny<CancellationToken>()))
            .Callback(last.SetResult).ReturnsAsync(0);
        using var retention = new MailOutboxRetentionService(
            Scopes(), Mock.Of<IMaintenanceGate>(), NullLogger<MailOutboxRetentionService>.Instance, new ConfigurationBuilder().Build());

        // Act
        await retention.StartAsync(Token);

        // Assert
        await last.Task.Awaiting(t => t.WaitAsync(TimeSpan.FromSeconds(10), Token)).Should().NotThrowAsync();
        await retention.StopAsync(Token);
    }

    [Fact]
    public async Task Dispatcher_WhenTheResetFails_StillQueuesThePendingMail()
    {
        // Arrange
        var queued = new TaskCompletionSource<int>();
        _repository.Setup(r => r.ResetInterruptedAsync(It.IsAny<CancellationToken>())).ThrowsAsync(Broken);
        _repository.Setup(r => r.GetPendingIdsAsync(It.IsAny<CancellationToken>())).ReturnsAsync([7]);
        var queue = new Mock<IMailOutboxQueue>();
        queue.Setup(q => q.Enqueue(It.IsAny<int>())).Callback<int>(queued.SetResult);
        queue.Setup(q => q.DequeueAllAsync(It.IsAny<CancellationToken>())).Returns(AsyncEnumerable.Empty<int>());
        using var dispatcher = new MailOutboxDispatcher(
            queue.Object, Scopes(), Mock.Of<IMaintenanceGate>(), NullLogger<MailOutboxDispatcher>.Instance, new ConfigurationBuilder().Build());

        // Act
        await dispatcher.StartAsync(Token);

        // Assert
        (await queued.Task.WaitAsync(TimeSpan.FromSeconds(10), Token)).Should().Be(7);
    }
}
