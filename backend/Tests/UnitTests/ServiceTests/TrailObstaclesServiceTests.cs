// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using AwesomeAssertions;
using Infrastructure.Data.Entities;
using Infrastructure.Enums;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Logging.Abstractions;
using Moq;
using System.Linq.Expressions;
namespace UnitTests.ServiceTests;

public class TrailObstaclesServiceTests
{
    private const int UserId = 1;
    private const int ObstacleId = 1;
    private const int TrailId = 1;

    private TrailObstaclesService Build(
        Mock<ITrailObstacleRepository>? obstacleRepo = null,
        Mock<IUserService>? userService = null,
        Mock<ITrailService>? trailService = null,
        Mock<IUserBlockService>? userBlockService = null,
        Mock<IMediaUploadService>? mediaUpload = null,
        Mock<IWebDavService>? webDav = null)
    {
        return new(
            (obstacleRepo ?? new Mock<ITrailObstacleRepository>()).Object,
            (userBlockService ?? Utilities.MockFactory.UserBlockServiceHiding()).Object,
            Utilities.Stubs.TrailObstaclesResponseFactory(),
            (userService ?? Utilities.MockFactory.UserServiceFoundById(UserId)).Object,
            (trailService ?? Utilities.MockFactory.TrailServiceFound(TrailId)).Object,
            (mediaUpload ?? Utilities.MockFactory.MediaUploadService()).Object,
            (webDav ?? Utilities.MockFactory.WebDavService()).Object,
            NullLogger<TrailObstaclesService>.Instance);
    }

    private static Mock<ITrailObstacleRepository> RepoSavingWhatItIsGiven()
    {
        var repo = new Mock<ITrailObstacleRepository>();
        repo.Setup(r => r.AddTrailObstacleAsync(It.IsAny<TrailObstacle>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync((TrailObstacle obstacle, CancellationToken _) =>
            {
                obstacle.User = Utilities.Stubs.Obstacle().User;
                return RepositoryResult<TrailObstacle>.Success(obstacle);
            });
        return repo;
    }

    [Theory]
    [InlineData(404, "User not found")]
    [InlineData(500, "An error occurred while fetching the user.")]
    public async Task AddSolvedVote_WhenTheUserLookupFails_PassesItsReasonOn(int statusCode, string reason)
    {
        // Arrange
        var users = new Mock<IUserService>();
        users.Setup(u => u.GetUserIdByIdentifierAsync(It.IsAny<string>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(Result.Fail<int>(new Message(statusCode, reason)));

        // Act
        var result = await Build(userService: users)
            .AddSolvedVoteAsync(Utilities.Identifiers.User, "obstacle-1", TestContext.Current.CancellationToken);

        // Assert
        result.Message.Should().NotBeNull();
        result.Message.StatusCode.Should().Be(statusCode);
        result.Message.ResultMessage.Should().Be(reason);
    }

    [Fact]
    public async Task AddTrailObstacle_WithImagesAndNoDescription_SavesTheImages()
    {
        // Arrange
        TrailObstacle? captured = null;
        var repo = RepoSavingWhatItIsGiven();
        repo.Setup(r => r.AddTrailObstacleAsync(It.IsAny<TrailObstacle>(), It.IsAny<CancellationToken>()))
            .Callback<TrailObstacle, CancellationToken>((obs, _) => captured = obs)
            .ReturnsAsync((TrailObstacle obstacle, CancellationToken _) => RepositoryResult<TrailObstacle>.Success(obstacle));

        // Act
        var result = await Build(repo).AddTrailObstacle(Utilities.Identifiers.User, Utilities.Identifiers.Trail1, null, "FallenTree", null, null, null, Utilities.Stubs.TwoImages(), TestContext.Current.CancellationToken);

        // Assert
        result.Success.Should().BeTrue();
        captured.Should().NotBeNull();
        captured.Description.Should().BeEmpty();
        captured.Images.Select(i => i.ImageUrl).Should().Equal("obstacles/test-image.jpg", "obstacles/test-image.jpg");
        result.Value.Should().NotBeNull();
        result.Value.Images.Should().HaveCount(2);
    }

    [Fact]
    public async Task AddTrailObstacle_WithOnlyWhitespaceBesideAnImage_StoresNoText()
    {
        // Arrange
        TrailObstacle? captured = null;
        var repo = new Mock<ITrailObstacleRepository>();
        repo.Setup(r => r.AddTrailObstacleAsync(It.IsAny<TrailObstacle>(), It.IsAny<CancellationToken>()))
            .Callback<TrailObstacle, CancellationToken>((obs, _) => captured = obs)
            .ReturnsAsync((TrailObstacle obstacle, CancellationToken _) => RepositoryResult<TrailObstacle>.Success(obstacle));

        // Act
        await Build(repo).AddTrailObstacle(Utilities.Identifiers.User, Utilities.Identifiers.Trail1, "   \n ", "FallenTree", null, null, null, Utilities.Stubs.TwoImages(), TestContext.Current.CancellationToken);

        // Assert
        captured.Should().NotBeNull();
        captured.Description.Should().BeEmpty();
    }

    [Fact]
    public async Task AddTrailObstacle_WithNeitherDescriptionNorImages_ReturnsBadRequestAndSavesNothing()
    {
        // Arrange
        var repo = RepoSavingWhatItIsGiven();
        var mediaUpload = Utilities.MockFactory.MediaUploadService();

        // Act
        var result = await Build(repo, mediaUpload: mediaUpload).AddTrailObstacle(Utilities.Identifiers.User, Utilities.Identifiers.Trail1, "   ", "FallenTree", null, null, null, new FormFileCollection(), TestContext.Current.CancellationToken);

        // Assert
        result.Success.Should().BeFalse();
        result.Message.Should().NotBeNull();
        result.Message.StatusCode.Should().Be(400);
        repo.Verify(r => r.AddTrailObstacleAsync(It.IsAny<TrailObstacle>(), It.IsAny<CancellationToken>()), Times.Never);
        mediaUpload.Verify(m => m.ProcessAndUploadAsync(It.IsAny<Stream>(), It.IsAny<string>(), It.IsAny<ImageProcessingOptions>()), Times.Never);
    }

    [Fact]
    public async Task AddTrailObstacle_WithTooManyImages_ReturnsBadRequestBeforeUploading()
    {
        // Arrange
        var mediaUpload = Utilities.MockFactory.MediaUploadService();
        var images = Utilities.Stubs.TwoImages();
        images.Add(Utilities.Stubs.FakeFile("img3.jpg"));
        images.Add(Utilities.Stubs.FakeFile("img4.jpg"));

        // Act
        var result = await Build(RepoSavingWhatItIsGiven(), mediaUpload: mediaUpload).AddTrailObstacle(Utilities.Identifiers.User, Utilities.Identifiers.Trail1, null, "FallenTree", null, null, null, images, TestContext.Current.CancellationToken);

        // Assert
        result.Success.Should().BeFalse();
        result.Message.Should().NotBeNull();
        result.Message.StatusCode.Should().Be(400);
        mediaUpload.Verify(m => m.ProcessAndUploadAsync(It.IsAny<Stream>(), It.IsAny<string>(), It.IsAny<ImageProcessingOptions>()), Times.Never);
    }

    [Fact]
    public async Task AddTrailObstacle_WhenSaveFails_DeletesTheUploadedImages()
    {
        // Arrange
        var repo = new Mock<ITrailObstacleRepository>();
        repo.Setup(r => r.AddTrailObstacleAsync(It.IsAny<TrailObstacle>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<TrailObstacle>.Error());
        var webDav = Utilities.MockFactory.WebDavService();

        // Act
        var result = await Build(repo, webDav: webDav).AddTrailObstacle(Utilities.Identifiers.User, Utilities.Identifiers.Trail1, null, "FallenTree", null, null, null, Utilities.Stubs.TwoImages(), TestContext.Current.CancellationToken);

        // Assert
        result.Success.Should().BeFalse();
        webDav.Verify(w => w.DeleteFileAsync("obstacles/test-image.jpg"), Times.Exactly(2));
    }

    [Fact]
    public async Task AddTrailObstacle_WhenAnUploadFails_DeletesTheOnesThatLandedAndSavesNothing()
    {
        // Arrange
        var repo = RepoSavingWhatItIsGiven();
        var webDav = Utilities.MockFactory.WebDavService();
        var mediaUpload = new Mock<IMediaUploadService>();
        mediaUpload.SetupSequence(m => m.ProcessAndUploadAsync(It.IsAny<Stream>(), It.IsAny<string>(), It.IsAny<ImageProcessingOptions>()))
            .ReturnsAsync(Result.Ok(new UploadedMedia("obstacles/first.jpg", 800, 600, 1)))
            .ReturnsAsync(Result.Fail<UploadedMedia>(new Message(500, "upload failed")));

        // Act
        var result = await Build(repo, mediaUpload: mediaUpload, webDav: webDav).AddTrailObstacle(Utilities.Identifiers.User, Utilities.Identifiers.Trail1, null, "FallenTree", null, null, null, Utilities.Stubs.TwoImages(), TestContext.Current.CancellationToken);

        // Assert
        result.Success.Should().BeFalse();
        webDav.Verify(w => w.DeleteFileAsync("obstacles/first.jpg"), Times.Once);
        repo.Verify(r => r.AddTrailObstacleAsync(It.IsAny<TrailObstacle>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task AddTrailObstacle_WhenARetryFindsTheFirstSave_DeletesThisAttemptsUploads()
    {
        // Arrange
        var firstSave = Utilities.Stubs.Obstacle();
        var repo = new Mock<ITrailObstacleRepository>();
        repo.Setup(r => r.AddTrailObstacleAsync(It.IsAny<TrailObstacle>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<TrailObstacle>.Success(firstSave));
        var webDav = Utilities.MockFactory.WebDavService();

        // Act
        var result = await Build(repo, webDav: webDav).AddTrailObstacle(Utilities.Identifiers.User, Utilities.Identifiers.Trail1, null, "FallenTree", null, null, Guid.NewGuid(), Utilities.Stubs.TwoImages(), TestContext.Current.CancellationToken);

        // Assert
        result.Success.Should().BeTrue();
        webDav.Verify(w => w.DeleteFileAsync("obstacles/test-image.jpg"), Times.Exactly(2));
    }

    [Fact]
    public async Task AddTrailObstacle_WhenSaved_KeepsTheUploadedImages()
    {
        // Arrange
        var webDav = Utilities.MockFactory.WebDavService();

        // Act
        var result = await Build(RepoSavingWhatItIsGiven(), webDav: webDav).AddTrailObstacle(Utilities.Identifiers.User, Utilities.Identifiers.Trail1, null, "FallenTree", null, null, null, Utilities.Stubs.TwoImages(), TestContext.Current.CancellationToken);

        // Assert
        result.Success.Should().BeTrue();
        webDav.Verify(w => w.DeleteFileAsync(It.IsAny<string>()), Times.Never);
    }

    [Fact]
    public async Task DeleteTrailObstacle_DeletesTheImageFilesAfterTheRow()
    {
        // Arrange
        var obstacle = Utilities.Stubs.Obstacle();
        obstacle.Images = [new TrailObstacleImage { ImageUrl = "obstacles/a.jpg" }];
        var repo = new Mock<ITrailObstacleRepository>();
        repo.Setup(r => r.GetTrailObstacleByIdentifierAndUserIdAsync(Utilities.Identifiers.Obstacle1, UserId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<TrailObstacle>.Success(obstacle));
        repo.Setup(r => r.DeleteTrailObstacleAsync(obstacle, It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult.Success());
        var webDav = Utilities.MockFactory.WebDavService();

        // Act
        var result = await Build(repo, webDav: webDav).DeleteTrailObstacleAsync(Utilities.Identifiers.User, Utilities.Identifiers.Obstacle1, TestContext.Current.CancellationToken);

        // Assert
        result.Success.Should().BeTrue();
        webDav.Verify(w => w.DeleteFileAsync("obstacles/a.jpg"), Times.Once);
    }

    [Fact]
    public async Task DeleteTrailObstacle_WhenTheRowStays_KeepsTheImageFiles()
    {
        // Arrange
        var obstacle = Utilities.Stubs.Obstacle();
        obstacle.Images = [new TrailObstacleImage { ImageUrl = "obstacles/a.jpg" }];
        var repo = new Mock<ITrailObstacleRepository>();
        repo.Setup(r => r.GetTrailObstacleByIdentifierAndUserIdAsync(Utilities.Identifiers.Obstacle1, UserId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<TrailObstacle>.Success(obstacle));
        repo.Setup(r => r.DeleteTrailObstacleAsync(obstacle, It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult.Error());
        var webDav = Utilities.MockFactory.WebDavService();

        // Act
        var result = await Build(repo, webDav: webDav).DeleteTrailObstacleAsync(Utilities.Identifiers.User, Utilities.Identifiers.Obstacle1, TestContext.Current.CancellationToken);

        // Assert
        result.Success.Should().BeFalse();
        webDav.Verify(w => w.DeleteFileAsync(It.IsAny<string>()), Times.Never);
    }

    [Fact]
    public async Task GetObstacles_WhenObstaclesExist_ReturnsSuccess()
    {
        // Arrange
        IReadOnlyCollection<TrailObstacle> obstacles = [Utilities.Stubs.Obstacle()];
        var repo = new Mock<ITrailObstacleRepository>();
        repo.Setup(r => r.GetTrailObstaclesByTrailIdentifierAsync(Utilities.Identifiers.Trail1, It.IsAny<int[]>(), It.IsAny<Expression<Func<TrailObstacle, TrailObstacle>>>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<IReadOnlyCollection<TrailObstacle>>.Success(obstacles));

        // Act
        var result = await Build(repo).GetTrailObstaclesByTrailIdentifierAsync(Utilities.Identifiers.Trail1, null, TestContext.Current.CancellationToken);

        // Assert
        result.Success.Should().BeTrue();
        result.Value.Should().HaveCount(1);
    }

    [Fact]
    public async Task GetObstacles_WhenNoneExist_ReturnsEmptyList()
    {
        // Arrange
        var repo = new Mock<ITrailObstacleRepository>();
        repo.Setup(r => r.GetTrailObstaclesByTrailIdentifierAsync(It.IsAny<string>(), It.IsAny<int[]>(), It.IsAny<Expression<Func<TrailObstacle, TrailObstacle>>>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<IReadOnlyCollection<TrailObstacle>>.Success([]));

        // Act
        var result = await Build(repo).GetTrailObstaclesByTrailIdentifierAsync(Utilities.Identifiers.Trail1, null, TestContext.Current.CancellationToken);

        // Assert
        result.Success.Should().BeTrue();
        result.Value.Should().BeEmpty();
    }

    [Fact]
    public async Task GetObstacles_WhenRepositoryFails_ReturnsInternalServerError()
    {
        // Arrange
        var repo = new Mock<ITrailObstacleRepository>();
        repo.Setup(r => r.GetTrailObstaclesByTrailIdentifierAsync(It.IsAny<string>(), It.IsAny<int[]>(), It.IsAny<Expression<Func<TrailObstacle, TrailObstacle>>>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<IReadOnlyCollection<TrailObstacle>>.Error());

        // Act
        var result = await Build(repo).GetTrailObstaclesByTrailIdentifierAsync(Utilities.Identifiers.Trail1, null, TestContext.Current.CancellationToken);

        // Assert
        result.Success.Should().BeFalse();
        result.Message.Should().NotBeNull();
        result.Message.StatusCode.Should().Be(500);
    }

    [Fact]
    public async Task AddTrailObstacle_WithValidData_ReturnsSuccess()
    {
        // Arrange
        var repo = new Mock<ITrailObstacleRepository>();
        repo.Setup(r => r.AddTrailObstacleAsync(It.IsAny<TrailObstacle>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<TrailObstacle>.Success(Utilities.Stubs.Obstacle()));

        // Act
        var result = await Build(repo).AddTrailObstacle(Utilities.Identifiers.User, Utilities.Identifiers.Trail1, "Big tree", "FallenTree", null, null, null, null, TestContext.Current.CancellationToken);

        // Assert
        result.Success.Should().BeTrue();
        result.Value.Should().NotBeNull();
    }

    [Fact]
    public async Task AddTrailObstacle_WhenUserNotFound_ReturnsNotFound()
    {
        // Arrange
        var service = Build(userService: Utilities.MockFactory.UserServiceNotFoundById());

        // Act
        var result = await service.AddTrailObstacle("invalid", Utilities.Identifiers.Trail1, "Desc", "FallenTree", null, null, null, null, TestContext.Current.CancellationToken);

        // Assert
        result.Success.Should().BeFalse();
        result.Message.Should().NotBeNull();
        result.Message.StatusCode.Should().Be(404);
    }

    [Fact]
    public async Task AddTrailObstacle_WhenTrailNotFound_ReturnsNotFound()
    {
        // Arrange
        var service = Build(trailService: Utilities.MockFactory.TrailServiceNotFound());

        // Act
        var result = await service.AddTrailObstacle(Utilities.Identifiers.User, "invalid", "Desc", "FallenTree", null, null, null, null, TestContext.Current.CancellationToken);

        // Assert
        result.Success.Should().BeFalse();
        result.Message.Should().NotBeNull();
        result.Message.StatusCode.Should().Be(404);
    }

    [Fact]
    public async Task AddTrailObstacle_WithUnknownIssueType_DefaultsToOther()
    {
        // Arrange
        TrailObstacle? captured = null;
        var repo = new Mock<ITrailObstacleRepository>();
        repo.Setup(r => r.AddTrailObstacleAsync(It.IsAny<TrailObstacle>(), It.IsAny<CancellationToken>()))
            .Callback<TrailObstacle, CancellationToken>((obs, _) => captured = obs)
            .ReturnsAsync(RepositoryResult<TrailObstacle>.Success(Utilities.Stubs.Obstacle()));

        // Act
        await Build(repo).AddTrailObstacle(Utilities.Identifiers.User, Utilities.Identifiers.Trail1, "Desc", "TotallyUnknown", null, null, null, null, TestContext.Current.CancellationToken);

        // Assert
        captured.Should().NotBeNull();
        captured.IssueType.Should().Be(TrailIssueType.Other);
    }

    [Fact]
    public async Task AddTrailObstacle_WhenRepositoryFails_ReturnsInternalServerError()
    {
        // Arrange
        var repo = new Mock<ITrailObstacleRepository>();
        repo.Setup(r => r.AddTrailObstacleAsync(It.IsAny<TrailObstacle>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<TrailObstacle>.Error());

        // Act
        var result = await Build(repo).AddTrailObstacle(Utilities.Identifiers.User, Utilities.Identifiers.Trail1, "Big tree", "FallenTree", null, null, null, null, TestContext.Current.CancellationToken);

        // Assert
        result.Success.Should().BeFalse();
        result.Message.Should().NotBeNull();
        result.Message.StatusCode.Should().Be(500);
    }

    [Fact]
    public async Task AddSolvedVote_WhenValid_ReturnsSuccess()
    {
        // Arrange
        var obstacle = Utilities.Stubs.Obstacle(votes: []);
        var repo = new Mock<ITrailObstacleRepository>();
        repo.Setup(r => r.GetTrailObstacleByIdentifierAsync(Utilities.Identifiers.Obstacle1, It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<TrailObstacle>.Success(obstacle));
        repo.Setup(r => r.AddSolvedVoteAsync(It.IsAny<TrailObstacleSolvedVote>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult.Success());

        // Act
        var result = await Build(repo).AddSolvedVoteAsync(Utilities.Identifiers.User, Utilities.Identifiers.Obstacle1, TestContext.Current.CancellationToken);

        // Assert
        result.Success.Should().BeTrue();
    }

    [Fact]
    public async Task AddSolvedVote_WhenUserNotFound_ReturnsNotFound()
    {
        // Arrange
        var service = Build(userService: Utilities.MockFactory.UserServiceNotFoundById());

        // Act
        var result = await service.AddSolvedVoteAsync("invalid", Utilities.Identifiers.Obstacle1, TestContext.Current.CancellationToken);

        // Assert
        result.Success.Should().BeFalse();
        result.Message.Should().NotBeNull();
        result.Message.StatusCode.Should().Be(404);
    }

    [Fact]
    public async Task AddSolvedVote_WhenObstacleNotFound_ReturnsNotFound()
    {
        // Arrange
        var repo = new Mock<ITrailObstacleRepository>();
        repo.Setup(r => r.GetTrailObstacleByIdentifierAsync(It.IsAny<string>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<TrailObstacle>.NotFound());

        // Act
        var result = await Build(repo).AddSolvedVoteAsync(Utilities.Identifiers.User, "invalid-obstacle", TestContext.Current.CancellationToken);

        // Assert
        result.Success.Should().BeFalse();
        result.Message.Should().NotBeNull();
        result.Message.StatusCode.Should().Be(404);
    }

    [Fact]
    public async Task AddSolvedVote_WhenUserAlreadyVoted_ReturnsConflict()
    {
        // Arrange
        var obstacle = Utilities.Stubs.Obstacle(votes: [new TrailObstacleSolvedVote { UserId = UserId, TrailObstacleId = ObstacleId }]);
        var repo = new Mock<ITrailObstacleRepository>();
        repo.Setup(r => r.GetTrailObstacleByIdentifierAsync(Utilities.Identifiers.Obstacle1, It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<TrailObstacle>.Success(obstacle));

        // Act
        var result = await Build(repo).AddSolvedVoteAsync(Utilities.Identifiers.User, Utilities.Identifiers.Obstacle1, TestContext.Current.CancellationToken);

        // Assert
        result.Success.Should().BeFalse();
        result.Message.Should().NotBeNull();
        result.Message.StatusCode.Should().Be(409);
    }

    [Fact]
    public async Task AddSolvedVote_WhenRepositoryThrows_ReturnsInternalServerError()
    {
        // Arrange
        var repo = new Mock<ITrailObstacleRepository>();
        repo.Setup(r => r.GetTrailObstacleByIdentifierAsync(Utilities.Identifiers.Obstacle1, It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<TrailObstacle>.Success(Utilities.Stubs.Obstacle(votes: [])));
        repo.Setup(r => r.AddSolvedVoteAsync(It.IsAny<TrailObstacleSolvedVote>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult.Error());

        // Act
        var result = await Build(repo).AddSolvedVoteAsync(Utilities.Identifiers.User, Utilities.Identifiers.Obstacle1, TestContext.Current.CancellationToken);

        // Assert
        result.Success.Should().BeFalse();
        result.Message.Should().NotBeNull();
        result.Message.StatusCode.Should().Be(500);
    }

    [Fact]
    public async Task DeleteSolvedVote_WhenValid_ReturnsSuccess()
    {
        // Arrange
        var vote = Utilities.Stubs.Vote();

        var userService = new Mock<IUserService>();
        userService.Setup(u => u.GetUserIdByIdentifierAsync(It.IsAny<string>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(Result.Ok(UserId));

        var repo = new Mock<ITrailObstacleRepository>();
        repo.Setup(r => r.GetTrailObstacleByIdentifierAsync(Utilities.Identifiers.Obstacle1, It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<TrailObstacle>.Success(Utilities.Stubs.Obstacle()));
        repo.Setup(r => r.GetSolvedVoteByObstacleIdAndUserIdAsync(It.IsAny<int>(), It.IsAny<int>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<TrailObstacleSolvedVote>.Success(vote));
        repo.Setup(r => r.DeleteSolvedVoteAsync(vote, It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult.Success());

        // Act
        var result = await Build(repo, userService).DeleteSolvedVoteByUserIdentifierAsync(Utilities.Identifiers.User, Utilities.Identifiers.Obstacle1, TestContext.Current.CancellationToken);

        // Assert
        result.Success.Should().BeTrue();
    }

    [Fact]
    public async Task DeleteSolvedVote_WhenUserNotFound_ReturnsNotFound()
    {
        // Arrange
        var service = Build(userService: Utilities.MockFactory.UserServiceNotFoundById());

        // Act
        var result = await service.DeleteSolvedVoteByUserIdentifierAsync("invalid", Utilities.Identifiers.Obstacle1, TestContext.Current.CancellationToken);

        // Assert
        result.Success.Should().BeFalse();
        result.Message.Should().NotBeNull();
        result.Message.StatusCode.Should().Be(404);
    }

    [Fact]
    public async Task DeleteSolvedVote_WhenObstacleNotFound_ReturnsNotFound()
    {
        // Arrange
        var repo = new Mock<ITrailObstacleRepository>();
        repo.Setup(r => r.GetTrailObstacleByIdentifierAsync(It.IsAny<string>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<TrailObstacle>.NotFound());

        // Act
        var result = await Build(repo).DeleteSolvedVoteByUserIdentifierAsync(Utilities.Identifiers.User, "invalid-obs", TestContext.Current.CancellationToken);

        // Assert
        result.Success.Should().BeFalse();
        result.Message.Should().NotBeNull();
        result.Message.StatusCode.Should().Be(404);
    }

    [Fact]
    public async Task DeleteSolvedVote_WhenVoteNotFound_ReturnsNotFound()
    {
        // Arrange
        var repo = new Mock<ITrailObstacleRepository>();
        repo.Setup(r => r.GetTrailObstacleByIdentifierAsync(Utilities.Identifiers.Obstacle1, It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<TrailObstacle>.Success(Utilities.Stubs.Obstacle()));
        repo.Setup(r => r.GetSolvedVoteByObstacleIdAndUserIdAsync(It.IsAny<int>(), It.IsAny<int>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<TrailObstacleSolvedVote>.NotFound());

        // Act
        var result = await Build(repo).DeleteSolvedVoteByUserIdentifierAsync(Utilities.Identifiers.User, Utilities.Identifiers.Obstacle1, TestContext.Current.CancellationToken);

        // Assert
        result.Success.Should().BeFalse();
        result.Message.Should().NotBeNull();
        result.Message.StatusCode.Should().Be(404);
    }

    [Fact]
    public async Task DeleteSolvedVote_WhenRepositoryThrows_ReturnsInternalServerError()
    {
        // Arrange
        var vote = Utilities.Stubs.Vote();
        var repo = new Mock<ITrailObstacleRepository>();
        repo.Setup(r => r.GetTrailObstacleByIdentifierAsync(Utilities.Identifiers.Obstacle1, It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<TrailObstacle>.Success(Utilities.Stubs.Obstacle()));
        repo.Setup(r => r.GetSolvedVoteByObstacleIdAndUserIdAsync(It.IsAny<int>(), It.IsAny<int>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<TrailObstacleSolvedVote>.Success(vote));
        repo.Setup(r => r.DeleteSolvedVoteAsync(vote, It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult.Error());

        // Act
        var result = await Build(repo).DeleteSolvedVoteByUserIdentifierAsync(Utilities.Identifiers.User, Utilities.Identifiers.Obstacle1, TestContext.Current.CancellationToken);

        // Assert
        result.Success.Should().BeFalse();
        result.Message.Should().NotBeNull();
        result.Message.StatusCode.Should().Be(500);
    }

    [Fact]
    public async Task UpdateTrailObstacle_WhenValid_ReturnsSuccess()
    {
        // Arrange
        var repo = new Mock<ITrailObstacleRepository>();
        repo.Setup(r => r.GetTrailObstacleByIdentifierAndUserIdAsync(Utilities.Identifiers.Obstacle1, UserId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<TrailObstacle>.Success(Utilities.Stubs.Obstacle()));
        repo.Setup(r => r.UpdateTrailObstacleAsync(It.IsAny<TrailObstacle>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<TrailObstacle>.Success(Utilities.Stubs.Obstacle()));

        // Act
        var result = await Build(repo).UpdateTrailObstacleAsync(Utilities.Identifiers.User, Utilities.Identifiers.Obstacle1, "New description", "Mud", TestContext.Current.CancellationToken);

        // Assert
        result.Success.Should().BeTrue();
    }

    [Fact]
    public async Task UpdateTrailObstacle_WhenUserNotFound_ReturnsNotFound()
    {
        // Arrange
        var service = Build(userService: Utilities.MockFactory.UserServiceNotFoundById());

        // Act
        var result = await service.UpdateTrailObstacleAsync("invalid", Utilities.Identifiers.Obstacle1, "desc", "Mud", TestContext.Current.CancellationToken);

        // Assert
        result.Success.Should().BeFalse();
        result.Message.Should().NotBeNull();
        result.Message.StatusCode.Should().Be(404);
    }

    [Fact]
    public async Task UpdateTrailObstacle_WhenObstacleNotFound_ReturnsNotFound()
    {
        // Arrange
        var repo = new Mock<ITrailObstacleRepository>();
        repo.Setup(r => r.GetTrailObstacleByIdentifierAndUserIdAsync(It.IsAny<string>(), It.IsAny<int>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<TrailObstacle>.NotFound());

        // Act
        var result = await Build(repo).UpdateTrailObstacleAsync(Utilities.Identifiers.User, "invalid-obs", "desc", "Mud", TestContext.Current.CancellationToken);

        // Assert
        result.Success.Should().BeFalse();
        result.Message.Should().NotBeNull();
        result.Message.StatusCode.Should().Be(404);
    }

    [Fact]
    public async Task UpdateTrailObstacle_WithUnknownIssueType_ReturnsBadRequestAndSavesNothing()
    {
        // Arrange
        var obstacle = Utilities.Stubs.Obstacle();
        var repo = new Mock<ITrailObstacleRepository>();
        repo.Setup(r => r.GetTrailObstacleByIdentifierAndUserIdAsync(Utilities.Identifiers.Obstacle1, UserId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<TrailObstacle>.Success(obstacle));

        // Act
        var result = await Build(repo).UpdateTrailObstacleAsync(Utilities.Identifiers.User, Utilities.Identifiers.Obstacle1, "New desc", "TotallyUnknown", TestContext.Current.CancellationToken);

        // Assert
        result.Success.Should().BeFalse();
        result.Message.Should().NotBeNull();
        result.Message.StatusCode.Should().Be(400);
        repo.Verify(r => r.UpdateTrailObstacleAsync(It.IsAny<TrailObstacle>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task UpdateTrailObstacle_WhenRepositoryThrows_ReturnsInternalServerError()
    {
        // Arrange
        var repo = new Mock<ITrailObstacleRepository>();
        repo.Setup(r => r.GetTrailObstacleByIdentifierAndUserIdAsync(Utilities.Identifiers.Obstacle1, UserId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<TrailObstacle>.Success(Utilities.Stubs.Obstacle()));
        repo.Setup(r => r.UpdateTrailObstacleAsync(It.IsAny<TrailObstacle>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<TrailObstacle>.Error());

        // Act
        var result = await Build(repo).UpdateTrailObstacleAsync(Utilities.Identifiers.User, Utilities.Identifiers.Obstacle1, "New desc", "Mud", TestContext.Current.CancellationToken);

        // Assert
        result.Success.Should().BeFalse();
        result.Message.Should().NotBeNull();
        result.Message.StatusCode.Should().Be(500);
    }

    [Fact]
    public async Task DeleteTrailObstacle_WhenValid_ReturnsSuccess()
    {
        // Arrange
        var obstacle = Utilities.Stubs.Obstacle();
        var repo = new Mock<ITrailObstacleRepository>();
        repo.Setup(r => r.GetTrailObstacleByIdentifierAndUserIdAsync(Utilities.Identifiers.Obstacle1, UserId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<TrailObstacle>.Success(obstacle));
        repo.Setup(r => r.DeleteTrailObstacleAsync(obstacle, It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult.Success());

        // Act
        var result = await Build(repo).DeleteTrailObstacleAsync(Utilities.Identifiers.User, Utilities.Identifiers.Obstacle1, TestContext.Current.CancellationToken);

        // Assert
        result.Success.Should().BeTrue();
    }

    [Fact]
    public async Task DeleteTrailObstacle_WhenUserNotFound_ReturnsNotFound()
    {
        // Arrange
        var service = Build(userService: Utilities.MockFactory.UserServiceNotFoundById());

        // Act
        var result = await service.DeleteTrailObstacleAsync("invalid", Utilities.Identifiers.Obstacle1, TestContext.Current.CancellationToken);

        // Assert
        result.Success.Should().BeFalse();
        result.Message.Should().NotBeNull();
        result.Message.StatusCode.Should().Be(404);
    }

    [Fact]
    public async Task DeleteTrailObstacle_WhenObstacleNotFound_ReturnsNotFound()
    {
        // Arrange
        var repo = new Mock<ITrailObstacleRepository>();
        repo.Setup(r => r.GetTrailObstacleByIdentifierAndUserIdAsync(It.IsAny<string>(), It.IsAny<int>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<TrailObstacle>.NotFound());

        // Act
        var result = await Build(repo).DeleteTrailObstacleAsync(Utilities.Identifiers.User, "invalid-obs", TestContext.Current.CancellationToken);

        // Assert
        result.Success.Should().BeFalse();
        result.Message.Should().NotBeNull();
        result.Message.StatusCode.Should().Be(404);
    }

    [Fact]
    public async Task DeleteTrailObstacle_WhenRepositoryThrows_ReturnsInternalServerError()
    {
        // Arrange
        var obstacle = Utilities.Stubs.Obstacle();
        var repo = new Mock<ITrailObstacleRepository>();
        repo.Setup(r => r.GetTrailObstacleByIdentifierAndUserIdAsync(Utilities.Identifiers.Obstacle1, UserId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<TrailObstacle>.Success(obstacle));
        repo.Setup(r => r.DeleteTrailObstacleAsync(obstacle, It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult.Error());

        // Act
        var result = await Build(repo).DeleteTrailObstacleAsync(Utilities.Identifiers.User, Utilities.Identifiers.Obstacle1, TestContext.Current.CancellationToken);

        // Assert
        result.Success.Should().BeFalse();
        result.Message.Should().NotBeNull();
        result.Message.StatusCode.Should().Be(500);
    }
}
