// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using AwesomeAssertions;
using Core.DomainEvents;
using Infrastructure.Data.Entities;

using Moq;

namespace UnitTests.DomainEvents;

public class DomainEventPublisherTests
{
    [Fact]
    public async Task PublishAsync_StoresTheRowBeforePokingTheSignal()
    {
        var signal = new RecordingSignal();
        var repository = new Mock<IDomainEventRepository>();
        repository.Setup(r => r.AddAsync(It.IsAny<DomainEventRecord>(), It.IsAny<CancellationToken>()))
            .Callback(() => signal.Log.Add("write"))
            .Returns(Task.CompletedTask);
        var publisher = new DomainEventPublisher(repository.Object, signal);

        await publisher.PublishAsync(new TestPing(7), TestContext.Current.CancellationToken, "user:7");

        signal.Log.Should().Equal("write", "poke");
    }

    [Fact]
    public async Task PublishAsync_WhenTheWriteThrows_NeverPokes()
    {
        var signal = new RecordingSignal();
        var repository = new Mock<IDomainEventRepository>();
        repository.Setup(r => r.AddAsync(It.IsAny<DomainEventRecord>(), It.IsAny<CancellationToken>()))
            .ThrowsAsync(new InvalidOperationException("The database is gone."));

        var publish = () => new DomainEventPublisher(repository.Object, signal).PublishAsync(new TestPing(7), TestContext.Current.CancellationToken);

        await publish.Should().ThrowAsync<InvalidOperationException>();
        signal.Pokes.Should().Be(0);
    }

    [Fact]
    public async Task PublishAsync_StoresTheStableNameThePayloadAndTheEntityKey()
    {
        DomainEventRecord? stored = null;
        var repository = new Mock<IDomainEventRepository>();
        repository.Setup(r => r.AddAsync(It.IsAny<DomainEventRecord>(), It.IsAny<CancellationToken>()))
            .Callback((DomainEventRecord record, CancellationToken _) => stored = record)
            .Returns(Task.CompletedTask);
        var publisher = new DomainEventPublisher(repository.Object, new RecordingSignal());

        await publisher.PublishAsync(new TestPing(7), TestContext.Current.CancellationToken, "user:7");

        stored.Should().NotBeNull();
        stored?.EventType.Should().Be("test.ping");
        stored?.Payload.Should().Be("{\"id\":7}");
        stored?.EntityKey.Should().Be("user:7");
    }
}
