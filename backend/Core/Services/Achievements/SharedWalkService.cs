// SPDX-FileCopyrightText: 2027 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Core.Services.Hikes;
using Infrastructure.Data.Entities;
using Microsoft.Extensions.Options;
using NetTopologySuite.Geometries;
using WebDataContracts.ResponseModels.Achievement;

namespace Core.Services.Achievements;

// keep-comment: a hike a friend has shared is walked as a trail is, but each walk keeps the stretches it covered, and the lap is all of them
public class SharedWalkService : ISharedWalkService
{
    private readonly ISharedWalkRepository _sharedWalkRepository;
    private readonly ITrailProgressRepository _progressRepository;
    private readonly IAchievementSettingsRepository _settingsRepository;
    private readonly IUserRepository _userRepository;
    private readonly IUserBlockService _userBlockService;
    private readonly TrailProgressResponseFactory _factory;
    private readonly TrailProgressLimits _limits;
    private readonly HikeMetricsLimits _metricsLimits;

    public SharedWalkService(
        ISharedWalkRepository sharedWalkRepository,
        ITrailProgressRepository progressRepository,
        IAchievementSettingsRepository settingsRepository,
        IUserRepository userRepository,
        IUserBlockService userBlockService,
        TrailProgressResponseFactory factory,
        IOptions<TrailProgressLimits> limits,
        IOptions<HikeMetricsLimits> metricsLimits)
    {
        _sharedWalkRepository = sharedWalkRepository;
        _progressRepository = progressRepository;
        _settingsRepository = settingsRepository;
        _userRepository = userRepository;
        _userBlockService = userBlockService;
        _factory = factory;
        _limits = limits.Value;
        _metricsLimits = metricsLimits.Value;
    }

    public async Task RecordAsync(HikeSaved saved, CancellationToken ctoken)
    {
        if (saved.SharedHikeIdentifier is not { } sharedHikeIdentifier)
        {
            return;
        }

        var shared = await GetSharedHikeAsync(saved.UserId, sharedHikeIdentifier, ctoken);
        var hike = await _progressRepository.GetHikeAsync(saved.HikeIdentifier, ctoken);

        // keep-comment: a hike that counts nothing (a duplicate) adds nothing, as on a trail
        if (shared.Value is not { Path: { NumPoints: >= 2 } route } sharedHike
            || hike.Value is not { CountedKm: > 0 } walkedHike || walkedHike.UserId != saved.UserId)
        {
            return;
        }

        var lap = await _sharedWalkRepository.GetLapAsync(saved.UserId, sharedHike.HikeId, walkedHike.Id, ctoken);
        var coverage = new TrailCoverage(route, _limits);
        var walked = WalkedOf(walkedHike, coverage);
        if (lap.HikeAlreadyCounted || walked.IsEmpty)
        {
            return;
        }

        var completed = coverage.Percent(CoveredOf([.. lap.Covered, walked], coverage)) >= _limits.CompletePercent;
        await _sharedWalkRepository.AddAsync(
            new SharedWalk
            {
                UserId = saved.UserId,
                SharedHikeId = sharedHike.HikeId,
                WalkedHikeId = walkedHike.Id,
                Covered = completed ? null : walked,
                Completed = completed,
            },
            ctoken);
    }

    public async Task<Result<TrailProgressResponse>> GetAsync(string userIdentifier, string hikeIdentifier, CancellationToken ctoken)
    {
        var user = await _userRepository.ResolveUserIdAsync(userIdentifier, ctoken);
        if (user.Message is not null)
        {
            return Result.Fail<TrailProgressResponse>(user.Message);
        }

        var shared = await GetSharedHikeAsync(user.Value, hikeIdentifier, ctoken);
        if (!shared.IsSuccess)
        {
            return Result.Fail<TrailProgressResponse>(new Message(404, "Shared hike not found."));
        }

        var settings = await _settingsRepository.GetAsync(user.Value, ctoken);
        if (!settings.IsSuccess || !settings.Value.Enabled || shared.Value.Path is not { NumPoints: >= 2 } route)
        {
            return Result.Ok(_factory.Empty());
        }

        var lap = await _sharedWalkRepository.GetLapAsync(user.Value, shared.Value.HikeId, null, ctoken);
        var coverage = new TrailCoverage(route, _limits);
        var covered = CoveredOf(lap.Covered, coverage);

        return Result.Ok(_factory.Create(coverage.Percent(covered), lap.TimesCompleted, covered));
    }

    private async Task<RepositoryResult<SharedHikeRoute>> GetSharedHikeAsync(int userId, string hikeIdentifier, CancellationToken ctoken)
    {
        var hiddenUserIds = await _userBlockService.GetHiddenUserIdsForReadAsync(userId, ctoken);

        return await _sharedWalkRepository.GetSharedHikeAsync(userId, hikeIdentifier, hiddenUserIds, ctoken);
    }

    private static MultiLineString CoveredOf(IEnumerable<MultiLineString> walks, TrailCoverage coverage)
    {
        return walks.Aggregate(MultiLineString.Empty, coverage.Merge);
    }

    private MultiLineString WalkedOf(ProgressHike hike, TrailCoverage coverage)
    {
        return hike.Path is { } path
            ? coverage.WalkedNear(path, WalkedDistance.CountedSteps(path, hike.Times, _metricsLimits))
            : MultiLineString.Empty;
    }
}
