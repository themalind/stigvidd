// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Core.Services.Hikes;
using Core.TrailImport.Matching;
using Infrastructure.Data.Entities;
using Microsoft.Extensions.Logging;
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
    private readonly ILogger<TrailProgressService> _logger;

    public TrailProgressService(
        ITrailProgressRepository progressRepository,
        IAchievementSettingsRepository settingsRepository,
        IUserRepository userRepository,
        TrailProgressResponseFactory factory,
        TimeProvider timeProvider,
        IOptions<TrailProgressLimits> limits,
        IOptions<HikeMetricsLimits> metricsLimits,
        ILogger<TrailProgressService> logger)
    {
        _progressRepository = progressRepository;
        _settingsRepository = settingsRepository;
        _userRepository = userRepository;
        _factory = factory;
        _timeProvider = timeProvider;
        _limits = limits.Value;
        _metricsLimits = metricsLimits.Value;
        _logger = logger;
    }

    public async Task<Result> RecordAsync(HikeSaved saved, CancellationToken ctoken)
    {
        if (saved.TrailIdentifier is null && saved.SharedHikeIdentifier is null)
        {
            return Result.Ok();
        }

        if (!await IsEnabledAsync(saved.UserId, ctoken))
        {
            return Result.Ok();
        }

        var hike = await _progressRepository.GetHikeAsync(saved.HikeIdentifier, ctoken);

        // keep-comment: a deleted hike or one that counts nothing (a duplicate) adds nothing
        if (hike.Value is not { Path: { } path, CountedKm: > 0, LocalDate: { } walkedOn } walkedHike || walkedHike.UserId != saved.UserId)
        {
            return Result.Ok();
        }

        ProgressTrail? chosen = null;
        if (saved.TrailIdentifier is { } trailIdentifier)
        {
            chosen = (await _progressRepository.GetTrailAsync(trailIdentifier, ctoken)).Value;

            // keep-comment: nor does a walk of a trail that is deleted or has no line
            if (chosen is not { Path: { NumPoints: >= 2 } })
            {
                return Result.Ok();
            }
        }

        var countedSteps = WalkedDistance.CountedSteps(path, walkedHike.Times, _metricsLimits);
        var near = await _progressRepository.GetTrailsNearAsync(path, _limits.ToleranceMetres, ctoken);

        // keep-comment: the chosen trail last: the app waits for it and then reads the others
        var result = Result.Ok();
        foreach (var walkedTrail in chosen is null ? near : near.Where(t => t.Id != chosen.Id).Append(chosen))
        {
            // keep-comment: one that fails does not stop the rest; the event is retried, and skips the trails that already have the hike
            try
            {
                var added = await AddToTrailAsync(
                    saved.UserId, walkedHike.Id, walkedOn, walkedTrail, isChosen: walkedTrail == chosen, path, countedSteps, ctoken);
                result = added.IsFailure ? added : result;
            }
            catch (Exception ex) when (!ctoken.IsCancellationRequested)
            {
                _logger.LogError(ex, "TrailProgressService: failed to add hike {HikeId} to trail {TrailId}.", walkedHike.Id, walkedTrail.Id);
                result = Result.Fail(new Message(500, "The hike could not be added to every trail it followed."));
            }
        }

        return result;
    }

    private async Task<Result> AddToTrailAsync(
        int userId, int hikeId, DateOnly walkedOn, ProgressTrail trail, bool isChosen, LineString hikePath, IReadOnlyList<bool> countedSteps, CancellationToken ctoken)
    {
        if (trail.Path is not { NumPoints: >= 2 } trailPath)
        {
            return Result.Ok();
        }

        var coverage = new TrailCoverage(trailPath, _limits);
        var walked = coverage.WalkedNear(hikePath, countedSteps);
        if (walked.IsEmpty || (!isChosen && !IsFollowed(coverage, walked, hikePath, countedSteps)))
        {
            return Result.Ok();
        }

        return await AddToLapAsync(userId, hikeId, walkedOn, trail, trailPath, coverage, walked, ctoken);
    }

    // keep-comment: a short trail is followed once enough of it to complete it is walked
    private bool IsFollowed(TrailCoverage coverage, MultiLineString walked, LineString hikePath, IReadOnlyList<bool> countedSteps)
    {
        var metresToComplete = coverage.SimplifiedMetres * (double)_limits.CompletePercent / 100;
        return coverage.LongestStretchMetres(walked, hikePath, countedSteps) >= Math.Min(_limits.SharedStretchMetres, metresToComplete);
    }

    public async Task<Result<TrailProgressResponse>> GetAsync(string userIdentifier, string trailIdentifier, CancellationToken ctoken)
    {
        var user = await _userRepository.ResolveUserIdAsync(userIdentifier, ctoken);
        if (user.Message is not null)
        {
            return Result.Fail<TrailProgressResponse>(user.Message);
        }

        var trail = await _progressRepository.GetTrailAsync(trailIdentifier, ctoken);
        if (!trail.IsSuccess)
        {
            return Result.Fail<TrailProgressResponse>(new Message(404, "Trail not found."));
        }

        if (!await IsEnabledAsync(user.Value, ctoken) || trail.Value.Path is not { NumPoints: >= 2 } trailPath)
        {
            return Result.Ok(_factory.Empty());
        }

        var current = await _progressRepository.GetLapAsync(user.Value, trail.Value.Id, null, ctoken);
        var coverage = new TrailCoverage(trailPath, _limits);
        var fingerprint = GeometryFingerprint.Compute(trailPath);
        var covered = CoveredOf(current, coverage, fingerprint);
        return Result.Ok(_factory.Create(PercentOf(current, covered, coverage, fingerprint), current.TimesCompleted, covered));
    }

    private async Task<Result> AddToLapAsync(
        int userId, int hikeId, DateOnly walkedOn, ProgressTrail trail, LineString trailPath, TrailCoverage coverage, MultiLineString walked, CancellationToken ctoken)
    {
        var fingerprint = GeometryFingerprint.Compute(trailPath);

        for (var attempt = 0; attempt < MaxSaveAttempts; attempt++)
        {
            var current = await _progressRepository.GetLapAsync(userId, trail.Id, hikeId, ctoken);
            if (current.HikeAlreadyCounted)
            {
                return Result.Ok();
            }

            var saved = await _progressRepository.SaveLapAsync(NextLap(userId, hikeId, walkedOn, trail, coverage, walked, fingerprint, current), ctoken);
            if (saved.IsSuccess)
            {
                return Result.Ok();
            }
        }

        return Result.Fail(new Message(500, "The progress kept changing while it was being saved."));
    }

    // keep-comment: what goes past a completed lap is not carried into the next, which starts at 0 %
    private TrailLapUpdate NextLap(
        int userId, int hikeId, DateOnly walkedOn, ProgressTrail trail, TrailCoverage coverage, MultiLineString walked, string fingerprint, TrailLap current)
    {
        var now = _timeProvider.GetUtcNow().UtcDateTime;
        var earlier = CoveredOf(current, coverage, fingerprint);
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
            LocalDate = walkedOn,
            SingleHike = coverage.Percent(walked) >= _limits.CompletePercent,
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

    private async Task<bool> IsEnabledAsync(int userId, CancellationToken ctoken)
    {
        var settings = await _settingsRepository.GetAsync(userId, ctoken);

        return settings.IsSuccess && settings.Value.Enabled;
    }
}
