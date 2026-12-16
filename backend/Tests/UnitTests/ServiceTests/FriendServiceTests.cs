// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using AwesomeAssertions;
using Infrastructure.Data.Entities;
using Moq;
using System.Linq.Expressions;
using WebDataContracts.ResponseModels.Friend;

namespace UnitTests.ServiceTests;

public class FriendServiceTests
{
    public static FriendService Build(
        Mock<IFriendRepository>? friendRepositoryMock = null,
        Mock<IUserRepository>? userRepositoryMock = null,
        Mock<IPushQueue>? pushQueueMock = null,
        Mock<IUserBlockService>? userBlockServiceMock = null)
    {
        return new FriendService(
            friendRepositoryMock?.Object ?? new Mock<IFriendRepository>().Object,
            (userBlockServiceMock ?? Utilities.MockFactory.UserBlockServiceHiding()).Object,
            userRepositoryMock?.Object ?? new Mock<IUserRepository>().Object,
            pushQueueMock?.Object ?? new Mock<IPushQueue>().Object
        );
    }

    [Fact]
    public async Task AcceptFriendRequestAsync_WhenCurrentUserNotFound_ReturnsNotFound()
    {
        // Arrange
        var userRepoMock = new Mock<IUserRepository>();
        userRepoMock.Setup(r => r.GetUserIdByIdentifierAsync(It.IsAny<string>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<int>.NotFound());

        var friendsRepoMock = new Mock<IFriendRepository>();
        friendsRepoMock.Setup(r => r.AcceptRequestAsync(It.IsAny<int>(), It.IsAny<int>(), It.IsAny<CancellationToken>()))
           .ReturnsAsync(RepositoryResult.Success());

        var service = Build(userRepositoryMock: userRepoMock);

        // Act
        var result = await service.AcceptFriendRequestAsync("current-user-identifier", "requester-identifier", TestContext.Current.CancellationToken);

        // Assert
        result.Success.Should().BeFalse();
        result.Message.Should().NotBeNull();
        result.Message.StatusCode.Should().Be(404);
        result.Message.ResultMessage.Should().Be("Current user not found.");
    }

    [Fact]
    public async Task AcceptFriendRequestAsync_WhenRequesterNotFound_ReturnsNotFound()
    {
        // Arrange
        var userRepoMock = new Mock<IUserRepository>();
        userRepoMock.SetupSequence(r => r.GetUserIdByIdentifierAsync(It.IsAny<string>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<int>.Success(1))
            .ReturnsAsync(RepositoryResult<int>.NotFound());

        var friendsRepoMock = new Mock<IFriendRepository>();
        friendsRepoMock.Setup(r => r.AcceptRequestAsync(It.IsAny<int>(), It.IsAny<int>(), It.IsAny<CancellationToken>()))
           .ReturnsAsync(RepositoryResult.Success());

        var service = Build(userRepositoryMock: userRepoMock);

        // Act
        var result = await service.AcceptFriendRequestAsync("current-user-identifier", "requester-identifier", TestContext.Current.CancellationToken);

        // Assert
        result.Success.Should().BeFalse();
        result.Message.Should().NotBeNull();
        result.Message.StatusCode.Should().Be(404);
        result.Message.ResultMessage.Should().Be("Requester user not found.");
    }

    [Fact]
    public async Task AcceptFriendRequestAsync_WhenFriendRequestNotFound_ReturnsNotFound()
    {
        // Arrange
        var userRepoMock = new Mock<IUserRepository>();
        userRepoMock.SetupSequence(r => r.GetUserIdByIdentifierAsync(It.IsAny<string>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<int>.Success(1))
            .ReturnsAsync(RepositoryResult<int>.Success(2));

        var friendsRepoMock = new Mock<IFriendRepository>();
        friendsRepoMock.Setup(r => r.AcceptRequestAsync(It.IsAny<int>(), It.IsAny<int>(), It.IsAny<CancellationToken>()))
           .ReturnsAsync(RepositoryResult.NotFound());

        var service = Build(userRepositoryMock: userRepoMock, friendRepositoryMock: friendsRepoMock);

        // Act
        var result = await service.AcceptFriendRequestAsync("current-user-identifier", "requester-identifier", TestContext.Current.CancellationToken);

        // Assert
        result.Success.Should().BeFalse();
        result.Message.Should().NotBeNull();
        result.Message.StatusCode.Should().Be(404);
        result.Message.ResultMessage.Should().Be("Friend request not found.");
    }

    [Fact]
    public async Task AcceptFriendRequestAsync_WhenSuccessful_ReturnsOk()
    {
        // Arrange
        var userRepoMock = new Mock<IUserRepository>();
        userRepoMock.SetupSequence(r => r.GetUserIdByIdentifierAsync(It.IsAny<string>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<int>.Success(1))
            .ReturnsAsync(RepositoryResult<int>.Success(2));

        var friendsRepoMock = new Mock<IFriendRepository>();
        friendsRepoMock.Setup(r => r.AcceptRequestAsync(It.IsAny<int>(), It.IsAny<int>(), It.IsAny<CancellationToken>()))
           .ReturnsAsync(RepositoryResult.Success());

        var service = Build(userRepositoryMock: userRepoMock, friendRepositoryMock: friendsRepoMock);

        // Act
        var result = await service.AcceptFriendRequestAsync("current-user-identifier", "requester-identifier", TestContext.Current.CancellationToken);

        // Assert
        result.Success.Should().BeTrue();
        result.Message.Should().BeNull();
    }

    [Fact]
    public async Task GetFriendsAsync_WhenUserNotFound_ReturnsNotFound()
    {
        // Arrange
        var userRepoMock = new Mock<IUserRepository>();
        userRepoMock.Setup(r => r.GetUserIdByIdentifierAsync(It.IsAny<string>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<int>.NotFound());

        var service = Build(userRepositoryMock: userRepoMock);

        // Act
        var result = await service.GetFriendsAsync("current-user-identifier", TestContext.Current.CancellationToken);

        // Assert
        result.Success.Should().BeFalse();
        result.Message.Should().NotBeNull();
        result.Message.StatusCode.Should().Be(404);
        result.Message.ResultMessage.Should().Be("User not found.");
    }

    [Fact]
    public async Task GetFriendsAsync_WhenSuccessful_ReturnsFriends()
    {
        // Arrange
        var friends = new List<FriendResponse>
        {
               new FriendResponse { Identifier = "Hobbit-identifier-1", NickName = "Frodo" },
               new FriendResponse { Identifier = "Hobbit-identifier-2", NickName = "Sam" }
        };

        var userRepoMock = new Mock<IUserRepository>();
        userRepoMock.Setup(r => r.GetUserIdByIdentifierAsync(It.IsAny<string>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<int>.Success(1));

        var friendsRepoMock = new Mock<IFriendRepository>();
        friendsRepoMock.Setup(r => r.GetFriendsAsync(It.IsAny<int>(), It.IsAny<int[]>(), It.IsAny<Expression<Func<User, FriendResponse>>>(), It.IsAny<CancellationToken>()))
           .ReturnsAsync(friends);
        friendsRepoMock.Setup(r => r.GetNotesByFriendIdentifierAsync(1, It.IsAny<CancellationToken>()))
           .ReturnsAsync(
               new Dictionary<string, string> { ["Hobbit-identifier-2"] = "Trädgårdsmästaren" });
        var since = new DateTime(2026, 3, 1, 0, 0, 0, DateTimeKind.Utc);
        friendsRepoMock.Setup(r => r.GetFriendsSinceByIdentifierAsync(1, It.IsAny<CancellationToken>()))
           .ReturnsAsync(
               new Dictionary<string, DateTime> { ["Hobbit-identifier-1"] = since });

        var service = Build(userRepositoryMock: userRepoMock, friendRepositoryMock: friendsRepoMock);

        // Act
        var result = await service.GetFriendsAsync("current-user-identifier", TestContext.Current.CancellationToken);

        // Assert
        result.Success.Should().BeTrue();
        result.Message.Should().BeNull();
        result.Value.Should().NotBeNull();
        (result.Value ?? []).Select(f => f.Note).Should().Equal(null, "Trädgårdsmästaren");
        (result.Value ?? []).Select(f => f.FriendsSince).Should().Equal(since, null);
    }

    [Fact]
    public async Task SetNoteAsync_OnSomeoneWhoIsNotAFriend_ReturnsNotFoundAndSavesNothing()
    {
        // Arrange
        var userRepoMock = new Mock<IUserRepository>();
        userRepoMock.Setup(r => r.GetUserIdByIdentifierAsync("me", It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<int>.Success(1));
        userRepoMock.Setup(r => r.GetUserIdByIdentifierAsync("stranger", It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<int>.Success(2));
        var friendsRepoMock = new Mock<IFriendRepository>();
        friendsRepoMock.Setup(r => r.FriendshipExistsAsync(1, 2, It.IsAny<CancellationToken>()))
            .ReturnsAsync(false);
        var service = Build(userRepositoryMock: userRepoMock, friendRepositoryMock: friendsRepoMock);

        // Act
        var result = await service.SetNoteAsync("me", "stranger", "Kusin", TestContext.Current.CancellationToken);

        // Assert
        result.Success.Should().BeFalse();
        result.Message.Should().NotBeNull();
        result.Message.StatusCode.Should().Be(404);
        friendsRepoMock.Verify(r => r.SetNoteAsync(It.IsAny<int>(), It.IsAny<int>(), It.IsAny<string?>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task SetNoteAsync_SavesTheTrimmedNoteForAFriend()
    {
        // Arrange
        var userRepoMock = new Mock<IUserRepository>();
        userRepoMock.Setup(r => r.GetUserIdByIdentifierAsync("me", It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<int>.Success(1));
        userRepoMock.Setup(r => r.GetUserIdByIdentifierAsync("friend", It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<int>.Success(2));
        var friendsRepoMock = new Mock<IFriendRepository>();
        friendsRepoMock.Setup(r => r.FriendshipExistsAsync(1, 2, It.IsAny<CancellationToken>()))
            .ReturnsAsync(true);
        friendsRepoMock.Setup(r => r.SetNoteAsync(1, 2, "Kusin", It.IsAny<CancellationToken>()))
            .Returns(Task.CompletedTask);
        var service = Build(userRepositoryMock: userRepoMock, friendRepositoryMock: friendsRepoMock);

        // Act
        var result = await service.SetNoteAsync("me", "friend", "  Kusin ", TestContext.Current.CancellationToken);

        // Assert
        result.Success.Should().BeTrue();
        friendsRepoMock.Verify(r => r.SetNoteAsync(1, 2, "Kusin", It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task GetIncomingRequestsAsync_WhenSuccessful_ReturnsRequests()
    {
        // Arrange
        var requests = new List<FriendRequestResponse>
        {
               new FriendRequestResponse { RequesterIdentifier = "Hobbit-identifier-1", RequesterNickName = "Merry" },
               new FriendRequestResponse { RequesterIdentifier = "Hobbit-identifier-2", RequesterNickName = "Pippin" }
        };

        var userRepoMock = new Mock<IUserRepository>();
        userRepoMock.Setup(r => r.GetUserIdByIdentifierAsync(It.IsAny<string>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<int>.Success(1));

        var requestsRepoMock = new Mock<IFriendRepository>();
        requestsRepoMock.Setup(r => r.GetIncomingRequestsAsync(It.IsAny<int>(), It.IsAny<int[]>(), It.IsAny<Expression<Func<FriendRequest, FriendRequestResponse>>>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(requests);

        var service = Build(userRepositoryMock: userRepoMock, friendRepositoryMock: requestsRepoMock);

        // Act
        var result = await service.GetIncomingRequestsAsync("current-user-identifier", TestContext.Current.CancellationToken);

        // Assert
        result.Success.Should().BeTrue();
        result.Message.Should().BeNull();
        result.Value.Should().HaveCount(2);
    }

    [Fact]
    public async Task GetIncomingRequestsAsync_WhenUserNotFound_ReturnsNotFound()
    {
        // Arrange
        var userRepoMock = new Mock<IUserRepository>();
        userRepoMock.Setup(r => r.GetUserIdByIdentifierAsync(It.IsAny<string>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<int>.NotFound());

        var service = Build(userRepositoryMock: userRepoMock);

        // Act
        var result = await service.GetIncomingRequestsAsync("current-user-identifier", TestContext.Current.CancellationToken);

        // Assert
        result.Success.Should().BeFalse();
        result.Message.Should().NotBeNull();
        result.Message.StatusCode.Should().Be(404);
        result.Message.ResultMessage.Should().Be("User not found.");
    }

    [Fact]
    public async Task GetOutgoingRequestsAsync_WhenUserNotFound_ReturnsNotFound()
    {
        // Arrange
        var userRepoMock = new Mock<IUserRepository>();
        userRepoMock.Setup(r => r.GetUserIdByIdentifierAsync(It.IsAny<string>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<int>.NotFound());

        var service = Build(userRepositoryMock: userRepoMock);

        // Act

        var result = await service.GetOutgoingRequestsAsync("current-user-identifier", TestContext.Current.CancellationToken);

        // Assert
        result.Success.Should().BeFalse();
        result.Message.Should().NotBeNull();
        result.Message.StatusCode.Should().Be(404);
        result.Message.ResultMessage.Should().Be("User not found.");
    }

    [Fact]
    public async Task GetOutgoingRequestsAsync_WhenSuccessful_ReturnsRequests()
    {
        // Arrange
        var requests = new List<OutgoingFriendRequestResponse>
        {
               new OutgoingFriendRequestResponse { ReceiverIdentifier = "Fellowship-identifier-1", ReceiverNickName = "Legolas" },
               new OutgoingFriendRequestResponse { ReceiverIdentifier = "Fellowship-identifier-2", ReceiverNickName = "Gimli" }
        };

        var userRepoMock = new Mock<IUserRepository>();
        userRepoMock.Setup(r => r.GetUserIdByIdentifierAsync(It.IsAny<string>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<int>.Success(1));

        var requestsRepoMock = new Mock<IFriendRepository>();
        requestsRepoMock.Setup(r => r.GetOutgoingRequestsAsync(It.IsAny<int>(), It.IsAny<int[]>(), It.IsAny<Expression<Func<FriendRequest, OutgoingFriendRequestResponse>>>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(requests);

        var service = Build(userRepositoryMock: userRepoMock, friendRepositoryMock: requestsRepoMock);

        // Act
        var result = await service.GetOutgoingRequestsAsync("current-user-identifier", TestContext.Current.CancellationToken);

        // Assert
        result.Success.Should().BeTrue();
        result.Message.Should().BeNull();
        result.Value.Should().HaveCount(2);
    }

    [Fact]
    public async Task RemoveConnectionAsync_ShouldReturnNotFound_WhenUserNotFound()
    {
        // Arrange
        var userRepoMock = new Mock<IUserRepository>();
        userRepoMock.Setup(r => r.GetUserIdByIdentifierAsync(It.IsAny<string>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<int>.NotFound());

        var service = Build(userRepositoryMock: userRepoMock);

        // Act
        var result = await service.RemoveConnectionAsync("current-user-identifier", "friend-identifier", TestContext.Current.CancellationToken);

        // Assert
        result.Success.Should().BeFalse();
        result.Message.Should().NotBeNull();
        result.Message.StatusCode.Should().Be(404);
    }

    [Fact]
    public async Task RemoveConnectionAsync_ShouldReturnNotFound_WhenFriendNotFound()
    {
        // Arrange
        var userRepoMock = new Mock<IUserRepository>();
        userRepoMock.SetupSequence(r => r.GetUserIdByIdentifierAsync(It.IsAny<string>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<int>.Success(1))
            .ReturnsAsync(RepositoryResult<int>.NotFound());

        var service = Build(userRepositoryMock: userRepoMock);

        // Act
        var result = await service.RemoveConnectionAsync("current-user-identifier", "friend-identifier", TestContext.Current.CancellationToken);

        // Assert
        result.Success.Should().BeFalse();
        result.Message.Should().NotBeNull();
        result.Message.StatusCode.Should().Be(404);
    }

    [Fact]
    public async Task RemoveConnectionAsync_ShouldReturnOk_WhenSuccessful()
    {
        // Arrange
        var userRepoMock = new Mock<IUserRepository>();
        userRepoMock.SetupSequence(r => r.GetUserIdByIdentifierAsync(It.IsAny<string>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<int>.Success(1))
            .ReturnsAsync(RepositoryResult<int>.Success(2));

        var friendRepoMock = new Mock<IFriendRepository>();
        friendRepoMock.Setup(r => r.RemoveFriendShipOrFriendRequestAsync(It.IsAny<int>(), It.IsAny<int>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult.Success());

        var service = Build(userRepositoryMock: userRepoMock, friendRepositoryMock: friendRepoMock);

        // Act
        var result = await service.RemoveConnectionAsync("current-user-identifier", "friend-identifier", TestContext.Current.CancellationToken);

        // Assert
        result.Success.Should().BeTrue();
        result.Message.Should().BeNull();
    }

    [Fact]
    public async Task RemoveConnectionAsync_ShouldReturnNotFound_WhenNoExistingConnection()
    {
        // Arrange
        var userRepoMock = new Mock<IUserRepository>();
        userRepoMock.SetupSequence(r => r.GetUserIdByIdentifierAsync(It.IsAny<string>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<int>.Success(1))
            .ReturnsAsync(RepositoryResult<int>.Success(2));

        var friendRepoMock = new Mock<IFriendRepository>();
        friendRepoMock.Setup(r => r.RemoveFriendShipOrFriendRequestAsync(It.IsAny<int>(), It.IsAny<int>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult.NotFound());

        var service = Build(userRepositoryMock: userRepoMock, friendRepositoryMock: friendRepoMock);

        // Act
        var result = await service.RemoveConnectionAsync("current-user-identifier", "friend-identifier", TestContext.Current.CancellationToken);

        // Assert
        result.Success.Should().BeFalse();
        result.Message.Should().NotBeNull();
        result.Message.StatusCode.Should().Be(404);
    }

    [Fact]
    public async Task SendFriendRequestAsync_ShouldReturnNotFound_WhenCurrentUserNotFound()
    {
        // Arrange
        var userRepoMock = new Mock<IUserRepository>();
        userRepoMock.Setup(r => r.GetUserByIdentifierAsync(It.IsAny<string>(), It.IsAny<Expression<Func<User, SenderProjection>>>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<SenderProjection>.NotFound());

        var service = Build(userRepositoryMock: userRepoMock);

        // Act
        var result = await service.SendFriendRequestAsync("current-user-identifier", "receiver-identifier", TestContext.Current.CancellationToken);

        // Assert
        result.Success.Should().BeFalse();
        result.Message.Should().NotBeNull();
        result.Message.StatusCode.Should().Be(404);
    }

    [Fact]
    public async Task SendFriendRequestAsync_ShouldReturnNotFound_WhenReceiverNotFound()
    {
        // Arrange
        var userRepoMock = new Mock<IUserRepository>();
        userRepoMock.Setup(r => r.GetUserByIdentifierAsync(It.IsAny<string>(), It.IsAny<Expression<Func<User, SenderProjection>>>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<SenderProjection>.Success(new SenderProjection(1, "TestUser")));
        userRepoMock.Setup(r => r.GetUserByNickNameAsync(It.IsAny<string>(), It.IsAny<Expression<Func<User, ReceiverProjection>>>(), It.IsAny<CancellationToken>()))
           .ReturnsAsync(RepositoryResult<ReceiverProjection>.NotFound());

        var service = Build(userRepositoryMock: userRepoMock);

        // Act
        var result = await service.SendFriendRequestAsync("current-user-identifier", "receiver-identifier", TestContext.Current.CancellationToken);

        // Assert
        result.Success.Should().BeFalse();
        result.Message.Should().NotBeNull();
        result.Message.StatusCode.Should().Be(404);
        result.Message.ResultMessage.Should().Be("Receiver not found.");
    }

    [Fact]
    public async Task SendFriendRequestAsync_ShouldReturnBadRequest_WhenUserSendsRequestToSelf()
    {
        // Arrange
        var userRepoMock = new Mock<IUserRepository>();
        userRepoMock.Setup(r => r.GetUserByIdentifierAsync(It.IsAny<string>(), It.IsAny<Expression<Func<User, SenderProjection>>>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<SenderProjection>.Success(new SenderProjection(1, "TestUser")));
        userRepoMock.Setup(r => r.GetUserByNickNameAsync(It.IsAny<string>(), It.IsAny<Expression<Func<User, ReceiverProjection>>>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<ReceiverProjection>.Success(new ReceiverProjection(1)));

        var service = Build(userRepositoryMock: userRepoMock);

        // Act
        var result = await service.SendFriendRequestAsync("current-user-identifier", "current-user-identifier", TestContext.Current.CancellationToken);

        // Assert
        result.Success.Should().BeFalse();
        result.Message.Should().NotBeNull();
        result.Message.StatusCode.Should().Be(400);
        result.Message.ResultMessage.Should().Be("You cannot send a friend request to yourself.");
    }

    [Fact]
    public async Task SendFriendRequestAsync_ShouldReturnConflict_WhenFriendshipAlreadyExists()
    {
        // Arrange
        var userRepoMock = new Mock<IUserRepository>();
        userRepoMock.Setup(r => r.GetUserByIdentifierAsync(It.IsAny<string>(), It.IsAny<Expression<Func<User, SenderProjection>>>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<SenderProjection>.Success(new SenderProjection(1, "TestUser")));
        userRepoMock.Setup(r => r.GetUserByNickNameAsync(It.IsAny<string>(), It.IsAny<Expression<Func<User, ReceiverProjection>>>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<ReceiverProjection>.Success(new ReceiverProjection(2)));

        var friendRepoMock = new Mock<IFriendRepository>();
        friendRepoMock.Setup(r => r.SendRequestAsync(1, 2, It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult.Conflict());

        var service = Build(userRepositoryMock: userRepoMock, friendRepositoryMock: friendRepoMock);

        // Act
        var result = await service.SendFriendRequestAsync("current-user-identifier", "receiver-identifier", TestContext.Current.CancellationToken);

        // Assert
        result.Success.Should().BeFalse();
        result.Message.Should().NotBeNull();
        result.Message.StatusCode.Should().Be(409);
        result.Message.ResultMessage.Should().Be("A friend request or friendship already exists.");
    }

    // Not refused: a refusal would tell the sender they were blocked.
    [Fact]
    public async Task SendFriendRequestAsync_ShouldStillBeRecorded_WhenTheReceiverHasBlockedTheSender()
    {
        // Arrange
        var userRepoMock = new Mock<IUserRepository>();
        userRepoMock.Setup(r => r.GetUserByIdentifierAsync(It.IsAny<string>(), It.IsAny<Expression<Func<User, SenderProjection>>>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<SenderProjection>.Success(new SenderProjection(1, "TestUser")));
        userRepoMock.Setup(r => r.GetUserByNickNameAsync(It.IsAny<string>(), It.IsAny<Expression<Func<User, ReceiverProjection>>>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<ReceiverProjection>.Success(new ReceiverProjection(2)));

        var friendRepoMock = new Mock<IFriendRepository>();
        friendRepoMock.Setup(r => r.SendRequestAsync(It.IsAny<int>(), It.IsAny<int>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult.Success());

        var blocks = Utilities.MockFactory.UserBlockServiceHiding(1, 2);

        var service = Build(userRepositoryMock: userRepoMock, friendRepositoryMock: friendRepoMock, userBlockServiceMock: blocks);

        // Act
        var result = await service.SendFriendRequestAsync("current-user-identifier", "receiver-identifier", TestContext.Current.CancellationToken);

        // Assert
        result.Success.Should().BeTrue();
        friendRepoMock.Verify(r => r.SendRequestAsync(It.IsAny<int>(), It.IsAny<int>(), It.IsAny<CancellationToken>()), Times.Once);
    }

    // The push layer needs the sender to check for a block.
    [Fact]
    public async Task SendFriendRequestAsync_ShouldNameTheSender_SoTheNotificationCanBeSuppressed()
    {
        // Arrange
        var userRepoMock = new Mock<IUserRepository>();
        userRepoMock.Setup(r => r.GetUserByIdentifierAsync(It.IsAny<string>(), It.IsAny<Expression<Func<User, SenderProjection>>>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<SenderProjection>.Success(new SenderProjection(1, "TestUser")));
        userRepoMock.Setup(r => r.GetUserByNickNameAsync(It.IsAny<string>(), It.IsAny<Expression<Func<User, ReceiverProjection>>>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<ReceiverProjection>.Success(new ReceiverProjection(2)));

        var friendRepoMock = new Mock<IFriendRepository>();
        friendRepoMock.Setup(r => r.SendRequestAsync(It.IsAny<int>(), It.IsAny<int>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult.Success());

        var pushMock = new Mock<IPushQueue>();

        var service = Build(userRepositoryMock: userRepoMock, friendRepositoryMock: friendRepoMock, pushQueueMock: pushMock);

        // Act
        await service.SendFriendRequestAsync("current-user-identifier", "receiver-identifier", TestContext.Current.CancellationToken);

        // Assert
        pushMock.Verify(p => p.Enqueue(It.Is<PushMessage>(m =>
            m.UserIds.SequenceEqual(new[] { 2 }) && m.FromUserId == 1
            && (string)m.Data["type"] == "friend_request")), Times.Once);
    }

    [Fact]
    public async Task AcceptFriendRequestAsync_QueuesAPushToTheRequesterFromTheAccepter()
    {
        // Arrange
        var userRepoMock = new Mock<IUserRepository>();
        userRepoMock.Setup(r => r.GetUserIdByIdentifierAsync("current-user-identifier", It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<int>.Success(1));
        userRepoMock.Setup(r => r.GetUserIdByIdentifierAsync("requester-identifier", It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<int>.Success(2));

        var friendRepoMock = new Mock<IFriendRepository>();
        friendRepoMock.Setup(r => r.AcceptRequestAsync(2, 1, It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult.Success());

        var pushMock = new Mock<IPushQueue>();

        var service = Build(userRepositoryMock: userRepoMock, friendRepositoryMock: friendRepoMock, pushQueueMock: pushMock);

        // Act
        var result = await service.AcceptFriendRequestAsync("current-user-identifier", "requester-identifier", TestContext.Current.CancellationToken);

        // Assert
        result.Success.Should().BeTrue();
        pushMock.Verify(p => p.Enqueue(It.Is<PushMessage>(m =>
            m.UserIds.SequenceEqual(new[] { 2 }) && m.FromUserId == 1
            && (string)m.Data["type"] == "friend_request_accepted")), Times.Once);
    }

    [Fact]
    public async Task SendFriendRequestAsync_ShouldReturnOk_WhenSuccessful()
    {
        // Arrange
        var userRepoMock = new Mock<IUserRepository>();
        userRepoMock.Setup(r => r.GetUserByIdentifierAsync(It.IsAny<string>(), It.IsAny<Expression<Func<User, SenderProjection>>>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<SenderProjection>.Success(new SenderProjection(1, "TestUser")));
        userRepoMock.Setup(r => r.GetUserByNickNameAsync(It.IsAny<string>(), It.IsAny<Expression<Func<User, ReceiverProjection>>>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<ReceiverProjection>.Success(new ReceiverProjection(2)));

        var friendRepoMock = new Mock<IFriendRepository>();
        friendRepoMock.Setup(r => r.SendRequestAsync(It.IsAny<int>(), It.IsAny<int>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult.Success());

        var service = Build(userRepositoryMock: userRepoMock, friendRepositoryMock: friendRepoMock);

        // Act
        var result = await service.SendFriendRequestAsync("current-user-identifier", "receiver-identifier", TestContext.Current.CancellationToken);

        // Assert
        result.Success.Should().BeTrue();
        result.Message.Should().BeNull();
    }
}
