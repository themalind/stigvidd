// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Core.Services.Hikes;
using Core.TrailImport.Matching;
using Infrastructure.Data.Entities;
using Microsoft.Extensions.Options;
using NetTopologySuite.Geometries;
using WebDataContracts.ResponseModels.Achievement;

namespace Core.Services.Achievements;

public class TrailProgressService : ITrailProgressService
{
    // keep-comment: a lost race re-reads the lap and tries again; past this the event is retried by the dispatcher
    private const int MaxSaveAttempts = 3;

    private readonly ITrailProgressRepository _progressRepository;
    private readonly IAchievementSettingsRepository _settingsRepository;
    private readonly IUserRepository _userRepository;
    private readonly TrailProgressResponseFactory _factory;
    private readonly TimeProvider _timeProvider;
    private readonly TrailProgressLimits _limits;
    private readonly HikeMetricsLimits _metricsLimits;

    public TrailProgressService(
        ITrailProgressRepository progressRepository,
        IAchievementSettingsRepository settingsRepository,
        IUserRepository userRepository,
        TrailProgressResponseFactory factory,
        TimeProvider timeProvider,
        IOptions<TrailProgressLimits> limits,
        IOptions<HikeMetricsLimits> metricsLimits)
    {
        _progressRepository = progressRepository;
        _settingsRepository = settingsRepository;
        _userRepository = userRepository;
        _factory = factory;
        _timeProvider = timeProvider;
        _limits = limits.Value;
        _metricsLimits = metricsLimits.Value;
    }

    public async Task<Result> RecordAsync(HikeSaved saved, CancellationToken ctoken)
    {
        if (saved.TrailIdentifier is not { } trailIdentifier)
        {
            return Result.Ok();
        }

        var enabled = await IsEnabledAsync(saved.UserId, ctoken);
        if (enabled is null)
        {
            return Result.Fail(new Message(500, "An error occurred while reading the achievement settings."));
        }

        if (enabled is false)
        {
            return Result.Ok();
        }

        var hike = await _progressRepository.GetHikeAsync(saved.HikeIdentifier, ctoken);
        var trail = await _progressRepository.GetTrailAsync(trailIdentifier, ctoken);
        if (hike.Status == RepositoryResultStatus.Error || trail.Status == RepositoryResultStatus.Error)
        {
            return Result.Fail(new Message(500, "An error occurred while reading the hike or the trail."));
        }

        // keep-comment: a deleted hike or trail, a hike that counts nothing (a duplicate) or a trail without a line adds nothing
        if (!hike.IsSuccess || hike.Value is not { Path: { } path, CountedKm: > 0 } walkedHike || walkedHike.UserId != saved.UserId
            || !trail.IsSuccess || trail.Value is not { Path: { NumPoints: >= 2 } trailPath } walkedTrail)
        {
            return Result.Ok();
        }

        var coverage = new TrailCoverage(trailPath, _limits);
        var walked = coverage.WalkedNear(path, WalkedDistance.CountedSteps(path, walkedHike.Times, _metricsLimits));
        if (walked.IsEmpty)
        {
            return Result.Ok();
        }

        return await AddToLapAsync(saved.UserId, walkedHike.Id, walkedTrail, trailPath, coverage, walked, ctoken);
    }

    public async Task<Result<TrailProgressResponse>> GetAsync(string userIdentifier, string trailIdentifier, CancellationToken ctoken)
    {
        var user = await _userRepository.GetUserIdByIdentifierAsync(userIdentifier, ctoken);
        if (!user.IsSuccess)
        {
            return Result.Fail<TrailProgressResponse>(user.Status == RepositoryResultStatus.Error
                ? new Message(500, "An error occurred while fetching the user.")
                : new Message(404, "User not found"));
        }

        var trail = await _progressRepository.GetTrailAsync(trailIdentifier, ctoken);
        if (!trail.IsSuccess || trail.Value is not { } walkedTrail)
        {
            return Result.Fail<TrailProgressResponse>(trail.Status == RepositoryResultStatus.Error
                ? new Message(500, "An error occurred while reading the trail.")
                : new Message(404, "Trail not found."));
        }

        var enabled = await IsEnabledAsync(user.Value, ctoken);
        if (enabled is null)
        {
            return Result.Fail<TrailProgressResponse>(new Message(500, "An error occurred while reading the achievement settings."));
        }

        if (enabled is false || walkedTrail.Path is not { NumPoints: >= 2 } trailPath)
        {
            return Result.Ok(_factory.Empty());
        }

        var lap = await _progressRepository.GetLapAsync(user.Value, walkedTrail.Id, null, ctoken);
        if (!lap.IsSuccess || lap.Value is not { } current)
        {
            return Result.Fail<TrailProgressResponse>(new Message(500, "An error occurred while reading the progress."));
        }

        var coverage = new TrailCoverage(trailPath, _limits);
        var fingerprint = GeometryFingerprint.Compute(trailPath);
        var covered = CoveredOf(current, coverage, fingerprint);
        return Result.Ok(_factory.Create(PercentOf(current, covered, coverage, fingerprint), current.TimesCompleted, covered));
    }

    private async Task<Result> AddToLapAsync(
        int userId, int hikeId, ProgressTrail trail, LineString trailPath, TrailCoverage coverage, MultiLineString walked, CancellationToken ctoken)
    {
        var fingerprint = GeometryFingerprint.Compute(trailPath);

        for (var attempt = 0; attempt < MaxSaveAttempts; attempt++)
        {
            var lap = await _progressRepository.GetLapAsync(userId, trail.Id, hikeId, ctoken);
            if (!lap.IsSuccess || lap.Value is not { } current)
            {
                return Result.Fail(new Message(500, "An error occurred while reading the progress."));
            }

            if (current.HikeAlreadyCounted)
            {
                return Result.Ok();
            }

            var saved = await _progressRepository.SaveLapAsync(NextLap(userId, hikeId, trail, coverage, walked, fingerprint, current), ctoken);
            if (saved.Status != RepositoryResultStatus.Conflict)
            {
                return saved.IsSuccess
                    ? Result.Ok()
                    : Result.Fail(new Message(500, "An error occurred while saving the progress."));
            }
        }

        return Result.Fail(new Message(500, "The progress kept changing while it was being saved."));
    }

    // keep-comment: what goes past a completed lap is not carried into the next, which starts at 0 %
    private TrailLapUpdate NextLap(
        int userId, int hikeId, ProgressTrail trail, TrailCoverage coverage, MultiLineString walked, string fingerprint, TrailLap current)
    {
        var now = _timeProvider.GetUtcNow().UtcDateTime;
        var earlier = CoveredOf(current, coverage, fingerprint);
        var before = PercentOf(current, earlier, coverage, fingerprint);
        var covered = coverage.Merge(earlier, walked);
        var percent = coverage.Percent(covered);

        if (percent < _limits.CompletePercent)
        {
            return new TrailLapUpdate(userId, trail.Id, hikeId, covered, percent, fingerprint, now, current.Version, null);
        }

        var completed = new CompletedTrail
        {
            UserId = userId,
            TrailId = trail.Id,
            HikeId = hikeId,
            Coverage = percent,
            CompletedAt = now,
            SingleHike = before == 0m,
            TrailLengthKm = trail.LengthKm,
            Classification = trail.Classification,
        };

        return new TrailLapUpdate(userId, trail.Id, hikeId, null, 0m, fingerprint, now, current.Version, completed);
    }

    // keep-comment: the stored percent while the trail line is the one it was measured on; measured again once the trail is redrawn
    private static decimal PercentOf(TrailLap lap, MultiLineString covered, TrailCoverage coverage, string trailFingerprint)
    {
        return lap.TrailFingerprint == trailFingerprint ? lap.CoveragePercent : coverage.Percent(covered);
    }

    // keep-comment: the stored stretches as they are, or moved to the trail's current line once it is redrawn
    private static MultiLineString CoveredOf(TrailLap lap, TrailCoverage coverage, string trailFingerprint)
    {
        return lap.Covered is { } covered && lap.TrailFingerprint == trailFingerprint ? covered : coverage.OntoThisLine(lap.Covered);
    }

    // keep-comment: null when the settings cannot be read
    private async Task<bool?> IsEnabledAsync(int userId, CancellationToken ctoken)
    {
        var settings = await _settingsRepository.GetAsync(userId, ctoken);
        if (settings.Status == RepositoryResultStatus.Error)
        {
            return null;
        }

        return settings.IsSuccess && settings.Value.Enabled;
    }
}
