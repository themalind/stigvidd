// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using AwesomeAssertions;
using Infrastructure.Data;
using Infrastructure.Data.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Moq;

namespace UnitTests.RepositoryTests;

public class RepositoryBaseTests : TestBase
{
    private readonly RecordingLogger<FriendRepository> _logger = new();

    [Fact]
    public async Task AFailure_IsLoggedWithItsExceptionAndReturnedAsAnError()
    {
        // Arrange
        var broken = new InvalidOperationException("the database is gone");
        var factory = new Mock<IDbContextFactory<StigViddDbContext>>();
        factory.Setup(f => f.CreateDbContextAsync(It.IsAny<CancellationToken>())).ThrowsAsync(broken);
        var repo = new FriendRepository(factory.Object, _logger);

        // Act
        var friends = await repo.GetFriendsAsync(1, [], (User u) => u.NickName, TestContext.Current.CancellationToken);
        var removed = await repo.RemoveFriendShipOrFriendRequestAsync(1, 2, TestContext.Current.CancellationToken);

        // Assert
        friends.Status.Should().Be(RepositoryResultStatus.Error);
        removed.Status.Should().Be(RepositoryResultStatus.Error);
        _logger.Entries.Should().HaveCount(2).And.OnlyContain(e => e.Level == LogLevel.Error && e.Exception == broken);
        _logger.Entries.Select(e => e.Values["Operation"]).Should().Equal(
            nameof(FriendRepository.GetFriendsAsync), nameof(FriendRepository.RemoveFriendShipOrFriendRequestAsync));
        _logger.Entries.Should().OnlyContain(e => Equals(e.Values["Repository"], nameof(FriendRepository)));
    }

    [Fact]
    public async Task ACancelledCall_ReturnsAnErrorWithoutLoggingOne()
    {
        // Arrange
        var repo = new FriendRepository(CreateSeededFactory(), _logger);

        // Act
        var result = await repo.FriendshipExistsAsync(1, 2, new CancellationToken(canceled: true));

        // Assert
        result.Status.Should().Be(RepositoryResultStatus.Error);
        _logger.Entries.Should().ContainSingle().Which.Level.Should().Be(LogLevel.Debug);
    }
}
