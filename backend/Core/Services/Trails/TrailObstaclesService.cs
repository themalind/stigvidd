// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Core.Validators.Trails;
using Infrastructure.Data.Entities;
using Infrastructure.Enums;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Logging;
using WebDataContracts.RequestModels.TrailObstacle;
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

        var obstacles = await _obstacleRepository.GetTrailObstaclesByTrailIdentifierAsync(identifier, hiddenUserIds, to => to, ctoken);

        return Result.Ok(_responseFactory.Create(obstacles, hiddenUserIds));
    }

    public async Task<Result<TrailObstacleResponse?>> AddTrailObstacle(string userIdentifier, string trailIdentifier, string? description, string issueType, decimal? longitude, decimal? latitude, Guid? clientRequestId, IFormFileCollection? images, CancellationToken ctoken)
    {
        var imageCount = images?.Count ?? 0;

        if (string.IsNullOrWhiteSpace(description) && imageCount == 0)
            return Result.Fail<TrailObstacleResponse?>(DescriptionOrImageRequired());

        if (imageCount > TrailObstacleLimits.Images)
            return Result.Fail<TrailObstacleResponse?>(TooManyImages());

        var userIdResult = await _userService.GetUserIdByIdentifierAsync(userIdentifier, ctoken);

        if (userIdResult.Message is not null)
            return Result.Fail<TrailObstacleResponse?>(userIdResult.Message);

        var trailIdResult = await _trailService.GetTrailIdByIdentifierAsync(trailIdentifier, ctoken);

        if (trailIdResult.Message is not null)
            return Result.Fail<TrailObstacleResponse?>(trailIdResult.Message);

        var uploadedUrls = new List<string>();
        var logContext = $"UserIdentifier: {userIdentifier}, TrailIdentifier: {trailIdentifier}";
        TrailObstacle obstacle;
        TrailObstacle saved;

        try
        {
            if (!await MediaFiles.UploadAsync(_mediaUploadService, images, "obstacles", uploadedUrls))
            {
                await RollBackUploadsAsync(uploadedUrls, logContext);
                return Result.Fail<TrailObstacleResponse?>(new Message(500, "An error occurred while uploading the obstacle images."));
            }

            obstacle = new TrailObstacle
            {
                Description = description?.Trim() ?? string.Empty,
                IssueType = TryParseIssueType(issueType, out var parsedIssueType) ? parsedIssueType : TrailIssueType.Other,
                UserId = userIdResult.Value,
                TrailId = trailIdResult.Value,
                IncidentLocation = GeoPointFactory.FromLonLat(longitude, latitude),
                ClientRequestId = clientRequestId,
                Images = uploadedUrls.Select(url => new TrailObstacleImage { ImageUrl = url }).ToList(),
            };

            saved = await _obstacleRepository.AddTrailObstacleAsync(obstacle, ctoken);
        }
        catch
        {
            await RollBackUploadsAsync(uploadedUrls, logContext);
            throw;
        }

        // keep-comment: a retry returns the row the first attempt saved, so this attempt's uploads belong to nothing
        if (!ReferenceEquals(saved, obstacle))
            await MediaFiles.DeleteAsync(_webDavService, _logger, uploadedUrls, $"Uploads of a retried obstacle. {logContext}");

        return Result.Ok<TrailObstacleResponse?>(_responseFactory.Create(saved));
    }

    public async Task<Result> AddSolvedVoteAsync(string userIdentifier, string trailObstacleIdentifier, CancellationToken ctoken)
    {
        var userIdResult = await _userService.GetUserIdByIdentifierAsync(userIdentifier, ctoken);

        if (userIdResult.Message is not null)
            return Result.Fail(userIdResult.Message);

        var obstacleResult = await _obstacleRepository.GetTrailObstacleByIdentifierAsync(trailObstacleIdentifier, ctoken);

        if (!obstacleResult.IsSuccess)
            return Result.Fail(ObstacleNotFound(trailObstacleIdentifier));

        if (obstacleResult.Value.SolvedVotes.Any(sv => sv.UserId == userIdResult.Value))
            return Result.Fail(AlreadyVoted(trailObstacleIdentifier));

        var solvedVote = new TrailObstacleSolvedVote
        {
            UserId = userIdResult.Value,
            TrailObstacleId = obstacleResult.Value.Id
        };

        var addResult = await _obstacleRepository.AddSolvedVoteAsync(solvedVote, ctoken);

        return addResult.IsSuccess ? Result.Ok() : Result.Fail(AlreadyVoted(trailObstacleIdentifier));
    }

    public async Task<Result> UpdateTrailObstacleAsync(string userIdentifier, string trailObstacleIdentifier, string? description, string? issueType, CancellationToken ctoken)
    {
        var issueTypeResult = TrailIssueType.Other;

        if (!string.IsNullOrEmpty(issueType) && !TryParseIssueType(issueType, out issueTypeResult))
            return Result.Fail(UnknownIssueType(issueType));

        var userIdResult = await _userService.GetUserIdByIdentifierAsync(userIdentifier, ctoken);

        if (userIdResult.Message is not null)
            return Result.Fail(userIdResult.Message);

        var obstacleResult = await _obstacleRepository.GetTrailObstacleByIdentifierAndUserIdAsync(trailObstacleIdentifier, userIdResult.Value, ctoken);

        if (!obstacleResult.IsSuccess)
            return Result.Fail(ObstacleNotFound(trailObstacleIdentifier));

        var obstacle = obstacleResult.Value;

        if (!string.IsNullOrEmpty(description))
            obstacle.Description = description;

        if (!string.IsNullOrEmpty(issueType))
            obstacle.IssueType = issueTypeResult;

        await _obstacleRepository.UpdateTrailObstacleAsync(obstacle, ctoken);

        return Result.Ok();
    }

    public async Task<Result<TrailObstacleResponse>> UpdateTrailObstacleWithImagesAsync(string userIdentifier, string trailObstacleIdentifier, UpdateTrailObstacleRequest request, IFormFileCollection? newImages, CancellationToken ctoken)
    {
        if (!TryParseIssueType(request.IssueType, out var issueType))
            return Result.Fail<TrailObstacleResponse>(UnknownIssueType(request.IssueType));

        var userIdResult = await _userService.GetUserIdByIdentifierAsync(userIdentifier, ctoken);

        if (userIdResult.Message is not null)
            return Result.Fail<TrailObstacleResponse>(userIdResult.Message);

        var obstacleResult = await _obstacleRepository.GetTrailObstacleByIdentifierAndUserIdAsync(trailObstacleIdentifier, userIdResult.Value, ctoken);

        if (!obstacleResult.IsSuccess)
            return Result.Fail<TrailObstacleResponse>(ObstacleNotFound(trailObstacleIdentifier));

        var currentImages = obstacleResult.Value.Images;
        // keep-comment: an id that is not one of this obstacle's images is skipped, so a resent edit whose removals already went through still saves
        var removedIdentifiers = currentImages
            .Select(image => image.Identifier)
            .Intersect(request.RemovedImageIdentifiers ?? [])
            .ToHashSet();

        var description = request.Description?.Trim() ?? string.Empty;
        var imageCountAfterEdit = currentImages.Count - removedIdentifiers.Count + (newImages?.Count ?? 0);

        if (imageCountAfterEdit > TrailObstacleLimits.Images)
            return Result.Fail<TrailObstacleResponse>(TooManyImages());

        if (imageCountAfterEdit == 0 && description.Length == 0)
            return Result.Fail<TrailObstacleResponse>(DescriptionOrImageRequired());

        var uploadedUrls = new List<string>();
        var logContext = $"TrailObstacleIdentifier: {trailObstacleIdentifier}, UserIdentifier: {userIdentifier}";
        RepositoryResult<UpdatedTrailObstacle> updateResult;

        try
        {
            if (!await MediaFiles.UploadAsync(_mediaUploadService, newImages, "obstacles", uploadedUrls))
            {
                await RollBackUploadsAsync(uploadedUrls, logContext);
                return Result.Fail<TrailObstacleResponse>(new Message(500, "An error occurred while uploading the obstacle images."));
            }

            var update = new TrailObstacleUpdate(
                obstacleResult.Value.Id,
                description,
                issueType,
                removedIdentifiers,
                uploadedUrls,
                TrailObstacleLimits.Images,
                DateTime.UtcNow);

            updateResult = await _obstacleRepository.UpdateTrailObstacleWithImagesAsync(update, ctoken);
        }
        catch
        {
            await RollBackUploadsAsync(uploadedUrls, logContext);
            throw;
        }

        if (!updateResult.IsSuccess)
        {
            await RollBackUploadsAsync(uploadedUrls, logContext);

            // keep-comment: a conflict is a concurrent edit that changed the images between the checks above and the locked save
            return Result.Fail<TrailObstacleResponse>(updateResult.Status == RepositoryResultStatus.Conflict
                ? new Message(409, "The obstacle's images changed while saving. Try again.")
                : ObstacleNotFound(trailObstacleIdentifier));
        }

        await MediaFiles.DeleteAsync(_webDavService, _logger, updateResult.Value.RemovedImageUrls, logContext);

        var hiddenUserIds = await _userBlockService.GetHiddenUserIdsForReadAsync(userIdentifier, ctoken);

        return Result.Ok(_responseFactory.Create(updateResult.Value.Obstacle, hiddenUserIds));
    }

    public async Task<Result> DeleteSolvedVoteByUserIdentifierAsync(string userIdentifier, string trailObstacleIdentifier, CancellationToken ctoken)
    {
        var userIdResult = await _userService.GetUserIdByIdentifierAsync(userIdentifier, ctoken);

        if (userIdResult.Message is not null)
            return Result.Fail(userIdResult.Message);

        var obstacleResult = await _obstacleRepository.GetTrailObstacleByIdentifierAsync(trailObstacleIdentifier, ctoken);

        if (!obstacleResult.IsSuccess)
            return Result.Fail(new Message(404, $"No trail obstacle found for user {userIdentifier} with identifier: {trailObstacleIdentifier}"));

        var solvedVoteResult = await _obstacleRepository.GetSolvedVoteByObstacleIdAndUserIdAsync(obstacleResult.Value.Id, userIdResult.Value, ctoken);

        if (!solvedVoteResult.IsSuccess)
            return Result.Fail(new Message(404, $"No solved vote found for obstacle {trailObstacleIdentifier} and user {userIdentifier}"));

        await _obstacleRepository.DeleteSolvedVoteAsync(solvedVoteResult.Value, ctoken);

        return Result.Ok();
    }

    public async Task<Result> DeleteTrailObstacleAsync(string userIdentifier, string trailObstacleIdentifier, CancellationToken ctoken)
    {
        var userIdResult = await _userService.GetUserIdByIdentifierAsync(userIdentifier, ctoken);

        if (userIdResult.Message is not null)
            return Result.Fail(userIdResult.Message);

        var obstacleResult = await _obstacleRepository.GetTrailObstacleByIdentifierAndUserIdAsync(trailObstacleIdentifier, userIdResult.Value, ctoken);

        if (!obstacleResult.IsSuccess)
            return Result.Fail(new Message(404, $"No trail obstacle found for user {userIdentifier} with identifier: {trailObstacleIdentifier}"));

        var imageUrls = obstacleResult.Value.Images.Select(image => image.ImageUrl).ToList();

        await _obstacleRepository.DeleteTrailObstacleAsync(obstacleResult.Value, ctoken);
        await MediaFiles.DeleteAsync(_webDavService, _logger, imageUrls, $"Deleted obstacle {trailObstacleIdentifier}");

        return Result.Ok();
    }

    // keep-comment: only a category's own name; Enum.TryParse alone also takes numbers and comma-joined names ("Mud,Flooding" ORs to Flooding)
    private static bool TryParseIssueType(string? value, out TrailIssueType issueType)
    {
        return Enum.TryParse(value, out issueType) && Enum.GetName(issueType) == value;
    }

    private static Message UnknownIssueType(string? issueType)
    {
        return new Message(400, $"Unknown issue type: {issueType}");
    }

    private Task RollBackUploadsAsync(IEnumerable<string> uploadedUrls, string logContext)
    {
        return MediaFiles.DeleteAsync(_webDavService, _logger, uploadedUrls, $"Rollback of an obstacle that was not saved. {logContext}");
    }

    private static Message AlreadyVoted(string trailObstacleIdentifier)
    {
        return new Message(409, $"User already voted on trail obstacle: {trailObstacleIdentifier}");
    }

    private static Message ObstacleNotFound(string trailObstacleIdentifier)
    {
        return new Message(404, $"No trail obstacle found with identifier: {trailObstacleIdentifier}");
    }

    private static Message TooManyImages()
    {
        return new Message(400, $"An obstacle can have at most {TrailObstacleLimits.Images} images.");
    }

    private static Message DescriptionOrImageRequired()
    {
        return new Message(400, "An obstacle needs a description or an image.");
    }
}
