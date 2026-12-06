// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Infrastructure.Data.Entities;
using Microsoft.Extensions.Options;
using WebDataContracts.RequestModels.Achievement;
using WebDataContracts.ResponseModels.Achievement;

namespace Core.Services.Achievements;

public class AchievementSettingsService : IAchievementSettingsService
{
    private readonly IAchievementSettingsRepository _settingsRepository;
    private readonly IHikeRepository _hikeRepository;
    private readonly IUserRepository _userRepository;
    private readonly AchievementSettingsResponseFactory _factory;
    private readonly HikeMetricsLimits _metricsLimits;

    public AchievementSettingsService(
        IAchievementSettingsRepository settingsRepository,
        IHikeRepository hikeRepository,
        IUserRepository userRepository,
        AchievementSettingsResponseFactory factory,
        IOptions<HikeMetricsLimits> metricsLimits)
    {
        _settingsRepository = settingsRepository;
        _hikeRepository = hikeRepository;
        _userRepository = userRepository;
        _factory = factory;
        _metricsLimits = metricsLimits.Value;
    }

    public async Task<Result<AchievementSettingsResponse>> GetAsync(string userIdentifier, CancellationToken ctoken)
    {
        var user = await _userRepository.GetUserByIdentifierAsync(userIdentifier, u => u.Id, ctoken);
        if (!user.IsSuccess)
        {
            return Result.Fail<AchievementSettingsResponse>(UserFailure(user.Status));
        }

        return await CurrentAsync(user.Value, ctoken);
    }

    public async Task<Result<AchievementSettingsResponse>> UpdateAsync(string userIdentifier, UpdateAchievementSettingsRequest request, CancellationToken ctoken)
    {
        var user = await _userRepository.GetUserByIdentifierAsync(userIdentifier, u => u.Id, ctoken);
        if (!user.IsSuccess)
        {
            return Result.Fail<AchievementSettingsResponse>(UserFailure(user.Status));
        }

        var current = await _settingsRepository.GetAsync(user.Value, ctoken);
        if (current.Status == RepositoryResultStatus.Error)
        {
            return Result.Fail<AchievementSettingsResponse>(new Message(500, "An error occurred while reading the achievement settings."));
        }

        var turningOn = request.Enabled && !(current.IsSuccess && current.Value.Enabled);
        var backfill = turningOn ? await BackfillAsync(user.Value, ctoken) : [];
        if (backfill is null)
        {
            return Result.Fail<AchievementSettingsResponse>(new Message(500, "An error occurred while reading the hikes."));
        }

        var saved = await _settingsRepository.UpdateAsync(user.Value, request.Enabled, request.ShowSecret, backfill, ctoken);
        if (!saved.IsSuccess)
        {
            return Result.Fail<AchievementSettingsResponse>(new Message(500, "An error occurred while saving the achievement settings."));
        }

        return await CurrentAsync(user.Value, ctoken);
    }

    public async Task<Result> DeleteAllAsync(string userIdentifier, CancellationToken ctoken)
    {
        var user = await _userRepository.GetUserByIdentifierAsync(userIdentifier, u => u.Id, ctoken);
        if (!user.IsSuccess)
        {
            return Result.Fail(UserFailure(user.Status));
        }

        var deleted = await _settingsRepository.DeleteAllAsync(user.Value, ctoken);

        return deleted.IsSuccess
            ? Result.Ok()
            : Result.Fail(new Message(500, "An error occurred while deleting the achievements data."));
    }

    // keep-comment: hikes saved before HikeMetrics existed get their row on turning on, so old hikes count from the start; null when unreadable
    private async Task<IReadOnlyCollection<HikeMetrics>?> BackfillAsync(int userId, CancellationToken ctoken)
    {
        var uncounted = await _hikeRepository.GetUncountedHikesAsync(userId, ctoken);
        var saved = await _hikeRepository.GetSavedMetricsAsync(userId, ctoken);
        if (!uncounted.IsSuccess || uncounted.Value is not { } hikes || !saved.IsSuccess || saved.Value is not { } metrics)
        {
            return null;
        }

        return [.. HikeMetricsBackfill.Calculate(hikes, metrics, _metricsLimits)];
    }

    private async Task<Result<AchievementSettingsResponse>> CurrentAsync(int userId, CancellationToken ctoken)
    {
        var settings = await _settingsRepository.GetAsync(userId, ctoken);
        if (settings.Status == RepositoryResultStatus.Error)
        {
            return Result.Fail<AchievementSettingsResponse>(new Message(500, "An error occurred while reading the achievement settings."));
        }

        return Result.Ok(_factory.Create(settings.Value));
    }

    private static Message UserFailure(RepositoryResultStatus status)
    {
        return status == RepositoryResultStatus.Error
            ? new Message(500, "An error occurred while fetching the user.")
            : new Message(404, "User not found");
    }
}
