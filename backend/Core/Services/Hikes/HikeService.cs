// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Core.Telemetry;
using Infrastructure.Data.Entities;
using Infrastructure.Enums;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using System.Runtime.CompilerServices;
using WebDataContracts.RequestModels.Hike;
using WebDataContracts.ResponseModels.Hike;

namespace Core.Services.Hikes;

public class HikeService : IHikeService
{
    // keep-comment: a 12 h recording at ~3 s is ~14,400 points; mirrors the raw-string cap in CreateHikeRequestValidator
    private const int MaxCoordinates = 20_000;
    public const int MaxHikeImages = 10;

    private readonly HikeResponseFactory _hikeResponseFactory;
    private readonly IUserRepository _userRepository;
    private readonly IHikeRepository _hikeRepository;
    private readonly IHikeShareRecipientRepository _hikeShareRecipientRepository;
    private readonly IWebDavService _webDavService;
    private readonly IMediaUploadService _mediaUploadService;
    private readonly StigviddMetrics _metrics;
    private readonly HikeMetricsLimits _metricsLimits;
    private readonly TimeProvider _timeProvider;
    private readonly ILogger<HikeService> _logger;

    public HikeService(IHikeRepository hikeRepository,
        HikeResponseFactory hikeResponseFactory,
        IUserRepository userRepository,
        IHikeShareRecipientRepository hikeShareRecipientRepository,
        IWebDavService webDavService,
        IMediaUploadService mediaUploadService,
        StigviddMetrics metrics,
        IOptions<HikeMetricsLimits> metricsLimits,
        TimeProvider timeProvider,
        ILogger<HikeService> logger)
    {
        _metricsLimits = metricsLimits.Value;
        _timeProvider = timeProvider;
        _hikeRepository = hikeRepository;
        _hikeResponseFactory = hikeResponseFactory;
        _userRepository = userRepository;
        _hikeShareRecipientRepository = hikeShareRecipientRepository;
        _webDavService = webDavService;
        _mediaUploadService = mediaUploadService;
        _metrics = metrics;
        _logger = logger;
    }

    public async Task<Result<HikeResponse>> CreateHikeAsync(CreateHikeRequest request, string userIdentifier, CancellationToken ctoken)
    {
        var userResult = await _userRepository.GetUserByIdentifierAsync(userIdentifier, u => new UserProjection(u.Id, u.NickName), ctoken);

        if (!userResult.IsSuccess)
        {
            if (userResult.Status == RepositoryResultStatus.Error)
                return Result.Fail<HikeResponse>(new Message(500, "An error occurred while fetching the user."));

            return Result.Fail<HikeResponse>(new Message(404, "User not found"));
        }

        // keep-comment: a malformed blob is client input, so it is a 400 rather than an unhandled 500
        WebDataContracts.RecordedCoordinate[]? parsedCoordinates;
        try
        {
            parsedCoordinates = Newtonsoft.Json.JsonConvert.DeserializeObject<WebDataContracts.RecordedCoordinate[]>(request.Coordinates);
        }
        catch (Newtonsoft.Json.JsonException)
        {
            return Result.Fail<HikeResponse>(new Message(400, "Hike coordinates are invalid."));
        }

        if (parsedCoordinates is null || parsedCoordinates.Length < 2 || parsedCoordinates.Length > MaxCoordinates)
        {
            return Result.Fail<HikeResponse>(new Message(400, "Hike coordinates are invalid."));
        }

        // keep-comment: neither the column nor NetTopologySuite checks WGS84 ranges
        if (parsedCoordinates.Any(c =>
                !double.IsFinite(c.Latitude) || !double.IsFinite(c.Longitude) ||
                c.Latitude < -90 || c.Latitude > 90 ||
                c.Longitude < -180 || c.Longitude > 180))
        {
            return Result.Fail<HikeResponse>(new Message(400, "Hike coordinates are invalid."));
        }

        var coords = GeoPointFactory.FromLonLatPath(
            parsedCoordinates.Select(c => new NetTopologySuite.Geometries.Coordinate(c.Longitude, c.Latitude)));

        var trackTimes = HikeTrackTimesParser.Parse(parsedCoordinates, request.UtcOffsetMinutes);
        var hikeLengthKm = request.HikeLength / 1000;

        var hike = new Hike
        {
            Name = request.Name,
            HikeLength = hikeLengthKm,
            Duration = request.Duration,
            GeoPath = coords,
            CreatedBy = userIdentifier,
            UserId = userResult.Value.Id,
            ParkingInfo = request.ParkingInfo,
            GettingThere = request.GettingThere,
            Description = request.Description,
            CreatedByNickName = userResult.Value.NickName,
            ClientRequestId = request.ClientRequestId,
            TrackTimes = trackTimes,
            Metrics = await CalculateMetricsAsync(coords, trackTimes, hikeLengthKm, userResult.Value.Id, ctoken),
        };

        var result = await _hikeRepository.CreateHikeAsync(hike, request.TrailIdentifier, ctoken);

        if (!result.IsSuccess)
            return Result.Fail<HikeResponse>(new Message(500, "An error occurred while adding the hike."));

        return Result.Ok(_hikeResponseFactory.Create(result.Value));
    }

    // keep-comment: never fails the save; if the earlier hikes cannot be read the repository logs it and the hike counts as calculated
    private async Task<HikeMetrics> CalculateMetricsAsync(NetTopologySuite.Geometries.LineString path, HikeTrackTimes? trackTimes, decimal hikeLengthKm, int userId, CancellationToken ctoken)
    {
        var metrics = HikeMetricsCalculator.Calculate(path, trackTimes, hikeLengthKm, _timeProvider.GetUtcNow().UtcDateTime, _metricsLimits);

        var earlier = await _hikeRepository.GetCountingContextAsync(userId, metrics.LocalDate, metrics.PathFingerprint, ctoken);
        if (earlier.IsSuccess && earlier.Value is { } context)
        {
            metrics.CountedKm = HikeCountingRules.CountedKm(metrics, context, _metricsLimits);
        }

        return metrics;
    }

    public async Task<Result<HikeResponse>> GetHikeByIdentifierAsync(string identifier, string userIdentifier, CancellationToken ctoken)
    {
        var result = await _hikeRepository.GetHikeByIdentifierAsync(identifier, ctoken);

        if (result.Status == RepositoryResultStatus.Error)
            return Result.Fail<HikeResponse>(new Message(500, "An error occurred while fetching the hike."));

        if (!result.IsSuccess)
            return Result.Fail<HikeResponse>(new Message(404, "Hike not found"));

        // keep-comment: readable by the creator and by anyone it is shared with, pending or accepted
        if (result.Value.CreatedBy != userIdentifier)
        {
            var userIdResult = await _userRepository.GetUserIdByIdentifierAsync(userIdentifier, ctoken);

            if (userIdResult.Status == RepositoryResultStatus.Error)
                return Result.Fail<HikeResponse>(new Message(500, "An error occurred while fetching the hike."));

            // keep-comment: authenticated but without a user row, so no share can point at them
            if (!userIdResult.IsSuccess)
                return Result.Fail<HikeResponse>(new Message(403, "Hike does not belong to the user"));

            var shareResult = await _hikeShareRecipientRepository.HasHikeSharedWithUserAsync(userIdResult.Value, result.Value.Id, ctoken);

            // keep-comment: this one never reports NotFound
            if (!shareResult.IsSuccess)
                return Result.Fail<HikeResponse>(new Message(500, "An error occurred while fetching the hike."));

            if (!shareResult.Value)
                return Result.Fail<HikeResponse>(new Message(403, "Hike does not belong to the user"));
        }

        return Result.Ok(_hikeResponseFactory.Create(result.Value));
    }

    public async Task<Result<IReadOnlyCollection<HikeOverviewResponse>>> GetHikesAsync(string createdBy, CancellationToken ctoken)
    {
        var userIdResult = await _userRepository.GetUserIdByIdentifierAsync(createdBy, ctoken);

        if (userIdResult.Status == RepositoryResultStatus.Error)
            return Result.Fail<IReadOnlyCollection<HikeOverviewResponse>>(new Message(500, "An error occurred while fetching the user."));

        if (!userIdResult.IsSuccess)
            return Result.Fail<IReadOnlyCollection<HikeOverviewResponse>>(new Message(404, "User not found"));

        int userId = userIdResult.Value;
        var baseUrl = _hikeResponseFactory.PresentableBaseUrl;

        // keep-comment: EF evaluates the top-level projection client-side, after the geometry is materialized
        var result = await _hikeRepository.GetHikesAsync(
            userId,
            h => HikeOverviewResponse.Create(
                h.Identifier,
                h.Name,
                h.HikeLength,
                h.Duration,
                GeoPathSerializer.ToCoordinateJson(h.GeoPath),
                h.CreatedBy ?? string.Empty,
                h.GettingThere,
                h.ParkingInfo,
                h.Description,
                h.CreatedAt,
                HikeResponseFactory.CreateImages(baseUrl, h.Images)),
            ctoken);

        if (!result.IsSuccess)
            return Result.Fail<IReadOnlyCollection<HikeOverviewResponse>>(new Message(500, "An error occurred while fetching hikes."));

        return Result.Ok(result.Value);
    }

    public async Task<Result<HikeResponse>> UpdateHikeAsync(
        string hikeIdentifier,
        string userIdentifier,
        string? name,
        string? description,
        string? gettingThere,
        string? parkingInfo,
        CancellationToken ctoken)
    {
        var userIdResult = await _userRepository.GetUserByIdentifierAsync(userIdentifier, u => u.Id, ctoken);

        if (userIdResult.Status == RepositoryResultStatus.Error)
            return Result.Fail<HikeResponse>(new Message(500, "An error occurred while fetching the user."));

        if (!userIdResult.IsSuccess)
            return Result.Fail<HikeResponse>(new Message(404, "User not found"));

        var hikeResult = await _hikeRepository.GetHikeByIdentifierAsync(hikeIdentifier, ctoken);

        if (hikeResult.Status == RepositoryResultStatus.Error)
            return Result.Fail<HikeResponse>(new Message(500, "An error occurred while fetching the hike."));

        // keep-comment: every other unsuccessful status ends here too, before Value is read
        if (!hikeResult.IsSuccess || hikeResult.Value is null)
            return Result.Fail<HikeResponse>(new Message(404, "Hike not found"));

        if (hikeResult.Value.UserId != userIdResult.Value)
            return Result.Fail<HikeResponse>(new Message(403, "Hike does not belong to the user"));


        // keep-comment: a missing name keeps the current one; null clears an optional field
        if (!string.IsNullOrEmpty(name))
        {
            hikeResult.Value.Name = name;
        }

        hikeResult.Value.Description = string.IsNullOrWhiteSpace(description) ? null : description;
        hikeResult.Value.GettingThere = string.IsNullOrWhiteSpace(gettingThere) ? null : gettingThere;
        hikeResult.Value.ParkingInfo = string.IsNullOrWhiteSpace(parkingInfo) ? null : parkingInfo;

        await _hikeRepository.UpdateHikeAsync(hikeResult.Value, ctoken);

        return Result.Ok(_hikeResponseFactory.Create(hikeResult.Value));
    }

    public async Task<Result> DeleteHikeAsync(string hikeIdentifier, string userIdentifier, CancellationToken ctoken)
    {
        var userResult = await _userRepository.GetUserByIdentifierAsync(userIdentifier, u => u, ctoken);

        if (userResult.Status == RepositoryResultStatus.Error)
            return Result.Fail(new Message(500, "An error occurred while deleting the hike."));

        if (!userResult.IsSuccess || userResult.Value is null)
            return Result.Fail<HikeResponse>(new Message(404, "User not found"));

        var result = await _hikeRepository.GetHikeByIdentifierAsync(hikeIdentifier, ctoken);

        if (result.Status == RepositoryResultStatus.Error)
            return Result.Fail(new Message(500, "An error occurred while deleting the hike."));

        if (!result.IsSuccess)
            return Result.Fail(new Message(404, $"Could not remove hike with id {hikeIdentifier}."));

        if (result.Value.UserId != userResult.Value.Id)
            return Result.Fail(new Message(403, $"Hike {hikeIdentifier} does not belong to {userResult.Value.Id}"));

        var isSharedResult = await _hikeRepository.HikeHasSharesAsync(result.Value.Id, ctoken);

        if (!isSharedResult.IsSuccess)
            return Result.Fail(new Message(500, "An error occurred while deleting the hike."));

        // keep-comment: a shared hike is only detached from its owner and keeps its images for the recipients
        IEnumerable<string> imageUrls = [];

        if (!isSharedResult.Value)
        {
            var imageUrlsResult = await _hikeRepository.GetHikeImageUrlsByHikeIdAsync(result.Value.Id, ctoken);

            if (!imageUrlsResult.IsSuccess)
                return Result.Fail(new Message(500, "An error occurred while fetching the hike image URLs."));

            imageUrls = imageUrlsResult.Value;
        }

        var deleteResult = await _hikeRepository.DeleteHikeAsync(result.Value, ctoken);

        if (!deleteResult.IsSuccess)
            return Result.Fail(new Message(500, "An error occurred while deleting the hike."));

        await DeleteImageFilesAsync(imageUrls, $"HikeIdentifier: {hikeIdentifier}, UserIdentifier: {userIdentifier}");

        return Result.Ok();
    }

    public async Task<Result<HikeImageResponse>> AddHikeImageAsync(string hikeIdentifier, string userIdentifier, IFormFile image, CancellationToken ctoken)
    {
        var result = await AddHikeImageCoreAsync(hikeIdentifier, userIdentifier, image, ctoken);
        _metrics.RecordHikeImageChange(MetricTags.Values.OperationAdd, MetricOutcome.From(result));
        return result;
    }

    public async Task<Result> DeleteHikeImageAsync(string hikeIdentifier, string imageIdentifier, string userIdentifier, CancellationToken ctoken)
    {
        var result = await DeleteHikeImageCoreAsync(hikeIdentifier, imageIdentifier, userIdentifier, ctoken);
        _metrics.RecordHikeImageChange(MetricTags.Values.OperationRemove, MetricOutcome.From(result));
        return result;
    }

    private async Task<Result<HikeImageResponse>> AddHikeImageCoreAsync(string hikeIdentifier, string userIdentifier, IFormFile image, CancellationToken ctoken)
    {
        var ownedResult = await GetOwnedHikeAsync(hikeIdentifier, userIdentifier, ctoken);

        if (!ownedResult.Success || ownedResult.Value is null)
            return Result.Fail<HikeImageResponse>(ownedResult.Message ?? new Message(500, "An error occurred while fetching the hike."));

        var hike = ownedResult.Value;

        // keep-comment: a reported photo is hidden from the owner too, so it must not take one of their slots
        var visibleCount = hike.Images?.Count(i => i.ModerationState == ModerationState.Visible) ?? 0;

        if (visibleCount >= MaxHikeImages)
            return Result.Fail<HikeImageResponse>(new Message(409, $"A hike can have at most {MaxHikeImages} images."));

        // keep-comment: the media upload service strips EXIF and GPS
        await using var stream = image.OpenReadStream();
        var uploadResult = await _mediaUploadService.ProcessAndUploadAsync(stream, "hikes", ImageProcessingOptions.StripMetadataOnly);

        if (uploadResult.IsFailure || uploadResult.Value is null)
            return Result.Fail<HikeImageResponse>(new Message(500, "Could not upload the image. Try again later."));

        var addResult = await _hikeRepository.AddHikeImageAsync(new HikeImage { HikeId = hike.Id, ImageUrl = uploadResult.Value.Path }, ctoken);

        if (!addResult.IsSuccess)
        {
            await DeleteImageFilesAsync([uploadResult.Value.Path], $"Rollback of a hike image that could not be saved. HikeIdentifier: {hikeIdentifier}, UserIdentifier: {userIdentifier}");
            return Result.Fail<HikeImageResponse>(new Message(500, "An error occurred while adding the image."));
        }

        return Result.Ok(HikeImageResponse.Create(_hikeResponseFactory.PresentableBaseUrl, addResult.Value.Identifier, addResult.Value.ImageUrl));
    }

    private async Task<Result> DeleteHikeImageCoreAsync(string hikeIdentifier, string imageIdentifier, string userIdentifier, CancellationToken ctoken)
    {
        var ownedResult = await GetOwnedHikeAsync(hikeIdentifier, userIdentifier, ctoken);

        if (!ownedResult.Success || ownedResult.Value is null)
            return Result.Fail(ownedResult.Message ?? new Message(500, "An error occurred while fetching the hike."));

        var image = ownedResult.Value.Images?.FirstOrDefault(i => i.Identifier == imageIdentifier);

        if (image is null)
            return Result.Fail(new Message(404, "Image not found"));

        var deleteResult = await _hikeRepository.DeleteHikeImageAsync(image, ctoken);

        if (!deleteResult.IsSuccess)
            return Result.Fail(new Message(500, "An error occurred while deleting the image."));

        await DeleteImageFilesAsync([image.ImageUrl], $"HikeIdentifier: {hikeIdentifier}, ImageIdentifier: {imageIdentifier}");

        return Result.Ok();
    }

    private async Task<Result<Hike>> GetOwnedHikeAsync(string hikeIdentifier, string userIdentifier, CancellationToken ctoken)
    {
        var userIdResult = await _userRepository.GetUserIdByIdentifierAsync(userIdentifier, ctoken);

        if (userIdResult.Status == RepositoryResultStatus.Error)
            return Result.Fail<Hike>(new Message(500, "An error occurred while fetching the user."));

        if (!userIdResult.IsSuccess)
            return Result.Fail<Hike>(new Message(404, "User not found"));

        var hikeResult = await _hikeRepository.GetHikeByIdentifierAsync(hikeIdentifier, ctoken);

        if (hikeResult.Status == RepositoryResultStatus.Error)
            return Result.Fail<Hike>(new Message(500, "An error occurred while fetching the hike."));

        if (!hikeResult.IsSuccess || hikeResult.Value is null)
            return Result.Fail<Hike>(new Message(404, "Hike not found"));

        if (hikeResult.Value.UserId != userIdResult.Value)
            return Result.Fail<Hike>(new Message(403, "Hike does not belong to the user"));

        return Result.Ok(hikeResult.Value);
    }

    // keep-comment: call after any path that removes shares; removes hikes kept for nobody, with their files
    // keep-comment: housekeeping, so a failure is logged and left for the next sweep, never reported to the caller
    public async Task CleanUpOrphanedHikesAsync(CancellationToken ctoken)
    {
        var imageUrlsResult = await _hikeRepository.GetOrphanedHikeImageUrlsAsync(ctoken);

        if (!imageUrlsResult.IsSuccess)
        {
            _logger.LogWarning("HikeService: CleanUpOrphanedHikesAsync -> Could not read the image URLs of orphaned hikes; leaving them for the next sweep.");
            return;
        }

        var result = await _hikeRepository.DeleteOrphanedHikesAsync(ctoken);

        if (!result.IsSuccess)
        {
            _logger.LogWarning("HikeService: CleanUpOrphanedHikesAsync -> Could not delete orphaned hikes; leaving them for the next sweep.");
            return;
        }

        await DeleteImageFilesAsync(imageUrlsResult.Value, "Orphaned hike cleanup: no owner and no shares left.");
    }

    // keep-comment: best effort; a leftover file is found again only through the log line, so the caller passes identifiers
    private async Task DeleteImageFilesAsync(
        IEnumerable<string> urls,
        string context,
        [CallerMemberName] string operation = "")
    {
        foreach (var url in urls)
        {
            try
            {
                var result = await _webDavService.DeleteFileAsync(url);

                // keep-comment: WebDAV answered but refused, so there is no exception to catch
                if (result.IsFailure)
                    _logger.LogError("{Operation}: WebDAV refused to delete hike image {Url}. {Context}", operation, url, context);
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "{Operation}: Failed to delete hike image {Url}. {Context}", operation, url, context);
            }
        }
    }
}