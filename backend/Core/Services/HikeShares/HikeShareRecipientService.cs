// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Core.Telemetry;
using WebDataContracts.ResponseModels.HikeShare;

namespace Core.Services.HikeShares;

public class HikeShareRecipientService : IHikeShareRecipientService
{
    private readonly IHikeShareRecipientRepository _hikeShareRecipientRepository;
    private readonly IUserRepository _userRepository;
    private readonly IHikeRepository _hikeRepository;
    private readonly IUserBlockService _userBlockService;
    private readonly HikeShareDistributor _distributor;
    private readonly StigviddMetrics _metrics;
    // Dropping a share can leave a hike with no owner and no recipients. Cleaning that up owns
    // image files as well as rows, which is HikeService's job, so it is delegated rather than
    // repeated here.
    private readonly IHikeService _hikeService;
    private readonly HikeResponseFactory _hikeResponseFactory;

    public HikeShareRecipientService(
        IHikeShareRecipientRepository hikeShareRecipientRepository,
        IUserRepository userRepository,
        IHikeRepository hikeRepository,
        IUserBlockService userBlockService,
        HikeShareDistributor distributor,
        StigviddMetrics metrics,
        IHikeService hikeService,
        HikeResponseFactory hikeResponseFactory)
    {
        _hikeShareRecipientRepository = hikeShareRecipientRepository;
        _userRepository = userRepository;
        _hikeRepository = hikeRepository;
        _userBlockService = userBlockService;
        _distributor = distributor;
        _metrics = metrics;
        _hikeService = hikeService;
        _hikeResponseFactory = hikeResponseFactory;
    }

    public async Task<Result<IReadOnlyCollection<HikeShareRecipientResponse>>> GetAllHikesSharedWithUserAsync(string identifier, CancellationToken ctoken)
    {
        var hiddenUserIds = await _userBlockService.GetHiddenUserIdsForReadAsync(identifier, ctoken);
        var baseUrl = _hikeResponseFactory.PresentableBaseUrl;

        var sharedHikes = await _hikeShareRecipientRepository.GetAllHikesSharedWithUserAsync(identifier, hiddenUserIds, hs => new HikeShareRecipientResponse
        {
            HikeIdentifier = hs.Hike!.Identifier,
            HikeName = hs.Hike.Name,
            Duration = hs.Hike.Duration,
            HikeLength = hs.Hike.HikeLength,
            Coordinates = GeoPathSerializer.ToCoordinateJson(hs.Hike.GeoPath),
            SharedByName = hs.SharedBy != null ? hs.SharedBy.NickName : null,
            SharedByIdentifier = hs.SharedBy != null ? hs.SharedBy.Identifier : null,
            CreatedByName = hs.Hike.CreatedByNickName,
            SharedAt = hs.CreatedAt,
            GettingThere = hs.Hike.GettingThere,
            ParkingInfo = hs.Hike.ParkingInfo,
            Description = hs.Hike.Description,
            AllowResharing = hs.AllowResharing,
            Images = HikeResponseFactory.CreateImages(baseUrl, hs.Hike.Images)
        }, ctoken);

        return Result.Ok(sharedHikes);
    }

    public async Task<Result> ReshareSharedHikeAsync(string hikeIdentifier, string userIdentifier, IReadOnlyCollection<string> reShareToNames, CancellationToken ctoken)
    {
        var result = await MetricOutcome.RecordAsync(
            () => ReshareSharedHikeCoreAsync(hikeIdentifier, userIdentifier, reShareToNames, ctoken),
            outcome => _metrics.RecordHikeShare(MetricTags.Values.KindReshare, outcome),
            ctoken);

        if (result.Success)
            _metrics.RecordHikeShareRecipients(MetricTags.Values.KindReshare, result.Value);

        return result;
    }

    private async Task<Result<int>> ReshareSharedHikeCoreAsync(string hikeIdentifier, string userIdentifier, IReadOnlyCollection<string> reShareToNames, CancellationToken ctoken)
    {
        var senderResult = await _userRepository.GetUserByIdentifierAsync(userIdentifier, u => new SenderProjection(u.Id, u.NickName), ctoken);
        if (!senderResult.IsSuccess)
            return Result.Fail<int>(new Message(404, "User not found with the given identifier."));

        var hikeResult = await _hikeRepository.GetHikeByIdentifierAsync(hikeIdentifier, ctoken);
        if (!hikeResult.IsSuccess)
            return Result.Fail<int>(new Message(404, "Hike not found with the given identifier."));

        // Must have it shared with them, accepted, and with the owner's permission to pass
        // it on. HikeShare is keyed on (HikeId, SharedWithId), so there is at most one row
        // per recipient and hike — a true here means that one row is accepted and allows it.
        if (!await _hikeShareRecipientRepository.IsAllowedToReshareHikeAsync(senderResult.Value.Id, hikeResult.Value.Id, ctoken))
            return Result.Fail<int>(new Message(403, "You do not have permission to reshare this hike."));

        return await _distributor.DistributeAsync(
            senderResult.Value.Id, senderResult.Value.NickName, hikeResult.Value, reShareToNames, allowResharing: false, ctoken);
    }

    public async Task<Result> RemoveSharedHikeAsync(string hikeIdentifier, string userIdentifier, CancellationToken ctoken)
    {
        var userIdResult = await _userRepository.ResolveUserIdAsync(userIdentifier, ctoken, "User not found with the given identifier.");

        if (userIdResult.Message is not null)
            return Result.Fail(userIdResult.Message);

        var hikeIdResult = await _hikeRepository.GetHikeIdByIdentifierAsync(hikeIdentifier, ctoken);
        if (!hikeIdResult.IsSuccess)
            return Result.Fail(new Message(404, "Hike not found with the given identifier."));

        await _hikeShareRecipientRepository.DeleteHikeShareAsync(hikeIdResult.Value, userIdResult.Value, ctoken);

        // This may have been the last recipient of an ownerless hike
        await _hikeService.CleanUpOrphanedHikesAsync(ctoken);

        return Result.Ok();
    }

    public async Task<Result<IReadOnlyCollection<IncomingHikeShareResponse>>> GetIncomingPendingSharesAsync(string identifier, CancellationToken ctoken)
    {
        var userIdResult = await _userRepository.ResolveUserIdAsync(identifier, ctoken, "User not found with the given identifier.");

        if (userIdResult.Message is not null)
            return Result.Fail<IReadOnlyCollection<IncomingHikeShareResponse>>(userIdResult.Message);

        var hiddenUserIds = await _userBlockService.GetHiddenUserIdsForReadAsync(identifier, ctoken);

        var pendingShares = await _hikeShareRecipientRepository.GetPendingSharesForUserAsync(userIdResult.Value,
            hiddenUserIds,
            hs => IncomingHikeShareResponse.Create(
                hs.Hike!.Identifier,
                hs.Hike.Name,
                hs.Hike.HikeLength,
                hs.Hike.Duration,
                hs.SharedBy != null ? hs.SharedBy.NickName : null,
                hs.SharedBy != null ? hs.SharedBy.Identifier : null,
                hs.Hike.CreatedByNickName,
                hs.CreatedAt),
            ctoken);

        return Result.Ok(pendingShares);
    }

    public async Task<Result<HikeShareRecipientResponse>> GetIncomingPendingShareAsync(string userIdentifier, string hikeIdentifier, CancellationToken ctoken)
    {
        var userIdResult = await _userRepository.ResolveUserIdAsync(userIdentifier, ctoken, "User not found with the given identifier.");

        if (userIdResult.Message is not null)
            return Result.Fail<HikeShareRecipientResponse>(userIdResult.Message);

        var hiddenUserIds = await _userBlockService.GetHiddenUserIdsForReadAsync(userIdentifier, ctoken);
        var baseUrl = _hikeResponseFactory.PresentableBaseUrl;

        var result = await _hikeShareRecipientRepository.GetPendingShareByIdentifierAsync(userIdResult.Value, hikeIdentifier, hiddenUserIds, hs => HikeShareRecipientResponse.Create(
            hs.Hike!.Identifier,
            hs.Hike.Name,
            hs.Hike.HikeLength,
            hs.Hike.Duration,
            GeoPathSerializer.ToCoordinateJson(hs.Hike.GeoPath),
            hs.Hike.CreatedByNickName,
            hs.SharedBy != null ? hs.SharedBy.NickName : null,
            hs.SharedBy != null ? hs.SharedBy.Identifier : null,
            hs.CreatedAt,
            hs.Hike.GettingThere,
            hs.Hike.ParkingInfo,
            hs.Hike.Description,
            hs.AllowResharing,
            HikeResponseFactory.CreateImages(baseUrl, hs.Hike.Images)), ctoken);

        return result.IsSuccess
            ? Result.Ok(result.Value)
            : Result.Fail<HikeShareRecipientResponse>(new Message(404, "Pending share not found."));
    }

    public async Task<Result> AcceptHikeShareAsync(string userIdentifier, string hikeIdentifier, CancellationToken ctoken)
    {
        var userIdResult = await _userRepository.ResolveUserIdAsync(userIdentifier, ctoken, "User not found with the given identifier.");

        if (userIdResult.Message is not null)
            return Result.Fail(userIdResult.Message);

        var hikeIdResult = await _hikeRepository.GetHikeIdByIdentifierAsync(hikeIdentifier, ctoken);
        if (!hikeIdResult.IsSuccess)
            return Result.Fail(new Message(404, "Hike not found with the given identifier."));

        var result = await _hikeShareRecipientRepository.AcceptHikeShareAsync(hikeIdResult.Value, userIdResult.Value, ctoken);

        return result.IsSuccess
            ? Result.Ok()
            : Result.Fail(new Message(404, "Pending share not found."));
    }

    public async Task<Result> RejectHikeShareAsync(string userIdentifier, string hikeIdentifier, CancellationToken ctoken)
    {
        var userIdResult = await _userRepository.ResolveUserIdAsync(userIdentifier, ctoken, "User not found with the given identifier.");

        if (userIdResult.Message is not null)
            return Result.Fail(userIdResult.Message);

        var hikeIdResult = await _hikeRepository.GetHikeIdByIdentifierAsync(hikeIdentifier, ctoken);
        if (!hikeIdResult.IsSuccess)
            return Result.Fail(new Message(404, "Hike not found with the given identifier."));

        var result = await _hikeShareRecipientRepository.RejectHikeShareAsync(hikeIdResult.Value, userIdResult.Value, ctoken);
        if (!result.IsSuccess)
            return Result.Fail(new Message(404, "Hike share not found."));

        // A rejected share can have been the last one holding an ownerless hike alive
        await _hikeService.CleanUpOrphanedHikesAsync(ctoken);

        return Result.Ok();
    }
}
