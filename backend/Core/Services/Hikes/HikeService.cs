// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Core.Telemetry;
using Infrastructure.Data.Entities;
using Infrastructure.Enums;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using NetTopologySuite.Geometries;
using WebDataContracts.RequestModels.Hike;
using WebDataContracts.ResponseModels.Hike;

namespace Core.Services.Hikes;

public class HikeService : IHikeService
{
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
        _hikeRepository = hikeRepository;
        _hikeResponseFactory = hikeResponseFactory;
        _userRepository = userRepository;
        _hikeShareRecipientRepository = hikeShareRecipientRepository;
        _webDavService = webDavService;
        _mediaUploadService = mediaUploadService;
        _metrics = metrics;
        _metricsLimits = metricsLimits.Value;
        _timeProvider = timeProvider;
        _logger = logger;
    }

    public async Task<Result<HikeResponse>> CreateHikeAsync(CreateHikeRequest request, string userIdentifier, CancellationToken ctoken)
    {
        var userResult = await _userRepository.GetUserByIdentifierAsync(userIdentifier, u => new UserProjection(u.Id, u.NickName), ctoken);

        if (!userResult.IsSuccess)
            return Result.Fail<HikeResponse>(new Message(404, "User not found"));

        // Name/HikeLength/Duration/Coordinates are validated by CreateHikeRequestValidator,
        // which SharpGrip auto-validation runs before this service is reached.

        var points = CoordinatePathParser.TryParsePoints(request.Coordinates);
        if (points is null)
            return Result.Fail<HikeResponse>(new Message(400, "Hike coordinates are invalid."));

        var coords = CoordinatePathParser.ToPath(points);
        var trackTimes = HikeTrackTimesParser.Parse(points, request.UtcOffsetMinutes);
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

        return Result.Ok(_hikeResponseFactory.Create(await _hikeRepository.CreateHikeAsync(hike, request.TrailIdentifier, ctoken)));
    }

    // keep-comment: never fails the save; if the earlier hikes cannot be read the hike counts as calculated
    private async Task<HikeMetrics> CalculateMetricsAsync(LineString path, HikeTrackTimes? trackTimes, decimal hikeLengthKm, int userId, CancellationToken ctoken)
    {
        var metrics = HikeMetricsCalculator.Calculate(path, trackTimes, hikeLengthKm, _timeProvider.GetUtcNow().UtcDateTime, _metricsLimits);

        try
        {
            var earlier = await _hikeRepository.GetCountingContextAsync(userId, metrics.LocalDate, metrics.PathFingerprint, ctoken);
            metrics.CountedKm = HikeCountingRules.CountedKm(metrics, earlier, _metricsLimits);
        }
        catch (Exception ex) when (ex is not OperationCanceledException || !ctoken.IsCancellationRequested)
        {
            _logger.LogError(ex, "HikeService: CalculateMetricsAsync -> Could not read the earlier hikes of user {userId}; the hike counts as calculated.", userId);
        }

        return metrics;
    }

    public async Task<Result<HikeResponse>> GetHikeByIdentifierAsync(string identifier, string userIdentifier, CancellationToken ctoken)
    {
        var result = await _hikeRepository.GetHikeByIdentifierAsync(identifier, ctoken);

        if (!result.IsSuccess)
            return Result.Fail<HikeResponse>(new Message(404, "Hike not found"));

        // Hikes are private: readable by the creator, or by a user the hike has been
        // shared with (pending or accepted). Everyone else is forbidden.
        if (result.Value.CreatedBy != userIdentifier)
        {
            var userIdResult = await _userRepository.GetUserIdByIdentifierAsync(userIdentifier, ctoken);

            // No user row: authenticated, but unknown here, so no share can point at them.
            if (!userIdResult.IsSuccess)
                return Result.Fail<HikeResponse>(new Message(403, "Hike does not belong to the user"));

            if (!await _hikeShareRecipientRepository.HasHikeSharedWithUserAsync(userIdResult.Value, result.Value.Id, ctoken))
                return Result.Fail<HikeResponse>(new Message(403, "Hike does not belong to the user"));
        }

        return Result.Ok(_hikeResponseFactory.Create(result.Value));
    }

    public async Task<Result<IReadOnlyCollection<HikeOverviewResponse>>> GetHikesAsync(string createdBy, CancellationToken ctoken)
    {
        var userIdResult = await _userRepository.ResolveUserIdAsync(createdBy, ctoken);

        if (userIdResult.Message is not null)
            return Result.Fail<IReadOnlyCollection<HikeOverviewResponse>>(userIdResult.Message);

        int userId = userIdResult.Value;
        var baseUrl = _hikeResponseFactory.PresentableBaseUrl;

        // GeoPathSerializer runs in the top-level projection, which EF Core evaluates
        // client-side after materializing the geometry column.
        var hikes = await _hikeRepository.GetHikesAsync(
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

        return Result.Ok(hikes);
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

        if (!userIdResult.IsSuccess)
            return Result.Fail<HikeResponse>(new Message(404, "User not found"));

        var hikeResult = await _hikeRepository.GetHikeByIdentifierAsync(hikeIdentifier, ctoken);

        if (!hikeResult.IsSuccess)
            return Result.Fail<HikeResponse>(new Message(404, "Hike not found"));

        if (hikeResult.Value.UserId != userIdResult.Value)
            return Result.Fail<HikeResponse>(new Message(403, "Hike does not belong to the user"));

        // A missing name keeps the current one; the optional fields are replaced, so null clears them.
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

        if (!userResult.IsSuccess || userResult.Value is null)
            return Result.Fail<HikeResponse>(new Message(404, "User not found"));

        var result = await _hikeRepository.GetHikeByIdentifierAsync(hikeIdentifier, ctoken);

        if (!result.IsSuccess)
            return Result.Fail(new Message(404, $"Could not remove hike with id {hikeIdentifier}."));

        if (result.Value.UserId != userResult.Value.Id)
            return Result.Fail(new Message(403, $"Hike {hikeIdentifier} does not belong to {userResult.Value.Id}"));

        var imageUrls = await _hikeRepository.DeleteHikeAsync(result.Value, ctoken);
        await MediaFiles.DeleteAsync(_webDavService, _logger, imageUrls, $"HikeIdentifier: {hikeIdentifier}, UserIdentifier: {userIdentifier}");

        return Result.Ok();
    }

    public async Task<Result<HikeImageResponse>> AddHikeImageAsync(string hikeIdentifier, string userIdentifier, IFormFile image, CancellationToken ctoken)
    {
        return await MetricOutcome.RecordAsync(
            () => AddHikeImageCoreAsync(hikeIdentifier, userIdentifier, image, ctoken),
            outcome => _metrics.RecordHikeImageChange(MetricTags.Values.OperationAdd, outcome),
            ctoken);
    }

    public async Task<Result> DeleteHikeImageAsync(string hikeIdentifier, string imageIdentifier, string userIdentifier, CancellationToken ctoken)
    {
        return await MetricOutcome.RecordAsync(
            () => DeleteHikeImageCoreAsync(hikeIdentifier, imageIdentifier, userIdentifier, ctoken),
            outcome => _metrics.RecordHikeImageChange(MetricTags.Values.OperationRemove, outcome),
            ctoken);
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

        await using var uploads = new PendingUploads(_mediaUploadService, _webDavService, _logger, $"HikeIdentifier: {hikeIdentifier}, UserIdentifier: {userIdentifier}");
        var uploaded = await uploads.AddAsync([image], "hikes");

        if (uploaded is null)
            return Result.Fail<HikeImageResponse>(new Message(500, "Could not upload the image. Try again later."));

        var hikeImage = new HikeImage { HikeId = hike.Id, ImageUrl = uploaded.Single().Path };
        await _hikeRepository.AddHikeImageAsync(hikeImage, ctoken);
        uploads.Keep();

        return Result.Ok(HikeImageResponse.Create(_hikeResponseFactory.PresentableBaseUrl, hikeImage.Identifier, hikeImage.ImageUrl));
    }

    private async Task<Result> DeleteHikeImageCoreAsync(string hikeIdentifier, string imageIdentifier, string userIdentifier, CancellationToken ctoken)
    {
        var ownedResult = await GetOwnedHikeAsync(hikeIdentifier, userIdentifier, ctoken);

        if (!ownedResult.Success || ownedResult.Value is null)
            return Result.Fail(ownedResult.Message ?? new Message(500, "An error occurred while fetching the hike."));

        var image = ownedResult.Value.Images?.FirstOrDefault(i => i.Identifier == imageIdentifier);

        if (image is null)
            return Result.Fail(new Message(404, "Image not found"));

        await _hikeRepository.DeleteHikeImageAsync(image, ctoken);
        await MediaFiles.DeleteAsync(_webDavService, _logger, [image.ImageUrl], $"HikeIdentifier: {hikeIdentifier}, ImageIdentifier: {imageIdentifier}");

        return Result.Ok();
    }

    private async Task<Result<Hike>> GetOwnedHikeAsync(string hikeIdentifier, string userIdentifier, CancellationToken ctoken)
    {
        var userIdResult = await _userRepository.ResolveUserIdAsync(userIdentifier, ctoken);

        if (userIdResult.Message is not null)
            return Result.Fail<Hike>(userIdResult.Message);

        var hikeResult = await _hikeRepository.GetHikeByIdentifierAsync(hikeIdentifier, ctoken);

        if (!hikeResult.IsSuccess)
            return Result.Fail<Hike>(new Message(404, "Hike not found"));

        if (hikeResult.Value.UserId != userIdResult.Value)
            return Result.Fail<Hike>(new Message(403, "Hike does not belong to the user"));

        return Result.Ok(hikeResult.Value);
    }

    // Call after any path that removes HikeShare rows.
    // keep-comment: the caller's own change is already saved, so a failed sweep is logged and left to the next one
    public async Task CleanUpOrphanedHikesAsync(CancellationToken ctoken)
    {
        IReadOnlyCollection<string> imageUrls;

        try
        {
            imageUrls = await _hikeRepository.DeleteOrphanedHikesAsync(ctoken);
        }
        catch (Exception ex) when (ex is not OperationCanceledException || !ctoken.IsCancellationRequested)
        {
            _logger.LogError(ex, "HikeService: CleanUpOrphanedHikesAsync -> Could not delete orphaned hikes; leaving them for the next sweep.");
            return;
        }

        await MediaFiles.DeleteAsync(_webDavService, _logger, imageUrls, "Orphaned hike cleanup: no owner and no shares left.");
    }
}