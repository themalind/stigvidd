// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Core.Validators.Trails;
using Infrastructure.Data.Entities;
using Infrastructure.Enums;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Logging;
using WebDataContracts.ResponseModels.TrailObstacle;

namespace Core.Services.Trails;

public class TrailObstaclesService : ITrailObstaclesService
{
    private readonly ITrailObstacleRepository _obstacleRepository;
    private readonly IUserBlockService _userBlockService;
    private readonly TrailObstaclesResponseFactory _responseFactory;
    private readonly IUserService _userService;
    private readonly ITrailService _trailService;
    private readonly IMediaUploadService _mediaUploadService;
    private readonly IWebDavService _webDavService;
    private readonly ILogger<TrailObstaclesService> _logger;

    public TrailObstaclesService(
        ITrailObstacleRepository obstacleResponseRepository,
        IUserBlockService userBlockService,
        TrailObstaclesResponseFactory responseFactory,
        IUserService userService,
        ITrailService trailService,
        IMediaUploadService mediaUploadService,
        IWebDavService webDavService,
        ILogger<TrailObstaclesService> logger)
    {
        _obstacleRepository = obstacleResponseRepository;
        _userBlockService = userBlockService;
        _responseFactory = responseFactory;
        _userService = userService;
        _trailService = trailService;
        _mediaUploadService = mediaUploadService;
        _webDavService = webDavService;
        _logger = logger;
    }

    public async Task<Result<IReadOnlyCollection<TrailObstacleResponse>>> GetTrailObstaclesByTrailIdentifierAsync(string identifier, string? viewerIdentifier, CancellationToken ctoken)
    {
        var hiddenUserIds = await _userBlockService.GetHiddenUserIdsForReadAsync(viewerIdentifier, ctoken);

        var result = await _obstacleRepository.GetTrailObstaclesByTrailIdentifierAsync(identifier, hiddenUserIds, to => to, ctoken);

        if (!result.IsSuccess)
            return Result.Fail<IReadOnlyCollection<TrailObstacleResponse>>(new Message(500, "An error occurred while fetching trail obstacles."));

        return Result.Ok(_responseFactory.Create(result.Value, hiddenUserIds));
    }

    public async Task<Result<TrailObstacleResponse?>> AddTrailObstacle(string userIdentifier, string trailIdentifier, string? description, string issueType, decimal? longitude, decimal? latitude, Guid? clientRequestId, IFormFileCollection? images, CancellationToken ctoken)
    {
        var imageCount = images?.Count ?? 0;

        if (string.IsNullOrWhiteSpace(description) && imageCount == 0)
            return Result.Fail<TrailObstacleResponse?>(new Message(400, "An obstacle needs a description or an image."));

        if (imageCount > TrailObstacleLimits.Images)
            return Result.Fail<TrailObstacleResponse?>(new Message(400, $"An obstacle can have at most {TrailObstacleLimits.Images} images."));

        var userIdResult = await _userService.GetUserIdByIdentifierAsync(userIdentifier, ctoken);

        if (!userIdResult.Success)
            return Result.Fail<TrailObstacleResponse?>(new Message(404, $"{userIdResult.Message}"));

        var trailIdResult = await _trailService.GetTrailIdByIdentifierAsync(trailIdentifier, ctoken);

        if (!trailIdResult.Success)
            return Result.Fail<TrailObstacleResponse?>(new Message(404, $"{trailIdResult.Message}"));

        var uploadedUrls = new List<string>();
        var logContext = $"UserIdentifier: {userIdentifier}, TrailIdentifier: {trailIdentifier}";

        if (!await MediaFiles.UploadAsync(_mediaUploadService, images, "obstacles", uploadedUrls))
        {
            await MediaFiles.DeleteAsync(_webDavService, _logger, uploadedUrls, $"Rollback of a failed obstacle upload. {logContext}");
            return Result.Fail<TrailObstacleResponse?>(new Message(500, "An error occurred while uploading the obstacle images."));
        }

        var isParsed = Enum.TryParse<TrailIssueType>(issueType, out var issueTypeResult);

        var obstacle = new TrailObstacle
        {
            Description = description?.Trim() ?? string.Empty,
            IssueType = isParsed ? issueTypeResult : TrailIssueType.Other,
            UserId = userIdResult.Value,
            TrailId = trailIdResult.Value,
            IncidentLocation = GeoPointFactory.FromLonLat(longitude, latitude),
            ClientRequestId = clientRequestId,
            Images = uploadedUrls.Select(url => new TrailObstacleImage { ImageUrl = url }).ToList(),
        };

        var result = await _obstacleRepository.AddTrailObstacleAsync(obstacle, ctoken);

        if (!result.IsSuccess)
        {
            await MediaFiles.DeleteAsync(_webDavService, _logger, uploadedUrls, $"Rollback of an obstacle that could not be saved. {logContext}");
            return Result.Fail<TrailObstacleResponse?>(new Message(500, "An error occurred while adding trail obstacle."));
        }

        // keep-comment: a retry returns the row the first attempt saved, so this attempt's uploads belong to nothing
        if (!ReferenceEquals(result.Value, obstacle))
            await MediaFiles.DeleteAsync(_webDavService, _logger, uploadedUrls, $"Uploads of a retried obstacle. {logContext}");

        return Result.Ok<TrailObstacleResponse?>(_responseFactory.Create(result.Value));
    }

    public async Task<Result> AddSolvedVoteAsync(string userIdentifier, string trailObstacleIdentifier, CancellationToken ctoken)
    {
        var userIdResult = await _userService.GetUserIdByIdentifierAsync(userIdentifier, ctoken);

        if (!userIdResult.Success)
            return Result.Fail(new Message(404, $"{userIdResult.Message}"));

        var obstacleResult = await _obstacleRepository.GetTrailObstacleByIdentifierAsync(trailObstacleIdentifier, ctoken);

        if (obstacleResult.Status == RepositoryResultStatus.Error)
            return Result.Fail(new Message(500, "An error occurred while adding solved vote for trail obstacle."));

        if (!obstacleResult.IsSuccess)
            return Result.Fail(new Message(404, $"No trail obstacle found with identifier: {trailObstacleIdentifier}"));

        if (obstacleResult.Value.SolvedVotes.Any(sv => sv.UserId == userIdResult.Value))
            return Result.Fail(new Message(409, $"User already voted on trail obstacle: {trailObstacleIdentifier}"));

        var solvedVote = new TrailObstacleSolvedVote
        {
            UserId = userIdResult.Value,
            TrailObstacleId = obstacleResult.Value.Id
        };

        var addResult = await _obstacleRepository.AddSolvedVoteAsync(solvedVote, ctoken);

        if (addResult.Status == RepositoryResultStatus.Error)
            return Result.Fail(new Message(500, "An error occurred while adding solved vote for trail obstacle."));

        return Result.Ok();
    }

    public async Task<Result> UpdateTrailObstacleAsync(string userIdentifier, string trailObstacleIdentifier, string? description, string? issueType, CancellationToken ctoken)
    {
        var userIdResult = await _userService.GetUserIdByIdentifierAsync(userIdentifier, ctoken);

        if (!userIdResult.Success)
            return Result.Fail(new Message(404, $"{userIdResult.Message}"));

        var obstacleResult = await _obstacleRepository.GetTrailObstacleByIdentifierAndUserIdAsync(trailObstacleIdentifier, userIdResult.Value, ctoken);

        if (obstacleResult.Status == RepositoryResultStatus.Error)
            return Result.Fail(new Message(500, "An error occurred while updating trail obstacle."));

        if (!obstacleResult.IsSuccess)
            return Result.Fail(new Message(404, $"No trail obstacle found for user {userIdentifier} with identifier: {trailObstacleIdentifier}"));

        var obstacle = obstacleResult.Value;

        if (!string.IsNullOrEmpty(description))
            obstacle.Description = description;

        if (!string.IsNullOrEmpty(issueType) && Enum.TryParse<TrailIssueType>(issueType, out var issueTypeResult))
            obstacle.IssueType = issueTypeResult;

        var updateResult = await _obstacleRepository.UpdateTrailObstacleAsync(obstacle, ctoken);

        if (updateResult.Status == RepositoryResultStatus.Error)
            return Result.Fail(new Message(500, "An error occurred while updating trail obstacle."));

        return Result.Ok();
    }

    public async Task<Result> DeleteSolvedVoteByUserIdentifierAsync(string userIdentifier, string trailObstacleIdentifier, CancellationToken ctoken)
    {
        var userIdResult = await _userService.GetUserIdByIdentifierAsync(userIdentifier, ctoken);

        if (!userIdResult.Success)
            return Result.Fail(new Message(404, $"{userIdResult.Message}"));

        var obstacleResult = await _obstacleRepository.GetTrailObstacleByIdentifierAsync(trailObstacleIdentifier, ctoken);

        if (obstacleResult.Status == RepositoryResultStatus.Error)
            return Result.Fail(new Message(500, "An error occurred while deleting solved vote for trail obstacle."));

        if (!obstacleResult.IsSuccess)
            return Result.Fail(new Message(404, $"No trail obstacle found for user {userIdentifier} with identifier: {trailObstacleIdentifier}"));

        var solvedVoteResult = await _obstacleRepository.GetSolvedVoteByObstacleIdAndUserIdAsync(obstacleResult.Value.Id, userIdResult.Value, ctoken);

        if (solvedVoteResult.Status == RepositoryResultStatus.Error)
            return Result.Fail(new Message(500, "An error occurred while deleting solved vote for trail obstacle."));

        if (!solvedVoteResult.IsSuccess)
            return Result.Fail(new Message(404, $"No solved vote found for obstacle {trailObstacleIdentifier} and user {userIdentifier}"));

        var deleteVoteResult = await _obstacleRepository.DeleteSolvedVoteAsync(solvedVoteResult.Value, ctoken);

        if (deleteVoteResult.Status == RepositoryResultStatus.Error)
            return Result.Fail(new Message(500, "An error occurred while deleting solved vote for trail obstacle."));

        return Result.Ok();
    }

    public async Task<Result> DeleteTrailObstacleAsync(string userIdentifier, string trailObstacleIdentifier, CancellationToken ctoken)
    {
        var userIdResult = await _userService.GetUserIdByIdentifierAsync(userIdentifier, ctoken);

        if (!userIdResult.Success)
            return Result.Fail(new Message(404, $"{userIdResult.Message}"));

        var obstacleResult = await _obstacleRepository.GetTrailObstacleByIdentifierAndUserIdAsync(trailObstacleIdentifier, userIdResult.Value, ctoken);

        if (obstacleResult.Status == RepositoryResultStatus.Error)
            return Result.Fail(new Message(500, "An error occurred while deleting trail obstacle."));

        if (!obstacleResult.IsSuccess)
            return Result.Fail(new Message(404, $"No trail obstacle found for user {userIdentifier} with identifier: {trailObstacleIdentifier}"));

        var imageUrls = obstacleResult.Value.Images.Select(image => image.ImageUrl).ToList();

        var deleteResult = await _obstacleRepository.DeleteTrailObstacleAsync(obstacleResult.Value, ctoken);

        if (deleteResult.Status == RepositoryResultStatus.Error)
            return Result.Fail(new Message(500, "An error occurred while deleting trail obstacle."));

        await MediaFiles.DeleteAsync(_webDavService, _logger, imageUrls, $"Deleted obstacle {trailObstacleIdentifier}");

        return Result.Ok();
    }
}
