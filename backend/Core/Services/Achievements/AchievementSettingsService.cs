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
    private readonly IUserAchievementRepository _achievementRepository;
    private readonly IHikeRepository _hikeRepository;
    private readonly IUserRepository _userRepository;
    private readonly AchievementSettingsResponseFactory _factory;
    private readonly HikeMetricsLimits _metricsLimits;

    public AchievementSettingsService(
        IAchievementSettingsRepository settingsRepository,
        IUserAchievementRepository achievementRepository,
        IHikeRepository hikeRepository,
        IUserRepository userRepository,
        AchievementSettingsResponseFactory factory,
        IOptions<HikeMetricsLimits> metricsLimits)
    {
        _settingsRepository = settingsRepository;
        _achievementRepository = achievementRepository;
        _hikeRepository = hikeRepository;
        _userRepository = userRepository;
        _factory = factory;
        _metricsLimits = metricsLimits.Value;
    }

    public async Task<Result<AchievementSettingsResponse>> GetAsync(string userIdentifier, CancellationToken ctoken)
    {
        var user = await _userRepository.ResolveUserIdAsync(userIdentifier, ctoken);
        if (user.Message is not null)
        {
            return Result.Fail<AchievementSettingsResponse>(user.Message);
        }

        return Result.Ok(await CurrentAsync(user.Value, ctoken));
    }

    public async Task<Result<AchievementSettingsResponse>> UpdateAsync(string userIdentifier, UpdateAchievementSettingsRequest request, CancellationToken ctoken)
    {
        var user = await _userRepository.ResolveUserIdAsync(userIdentifier, ctoken);
        if (user.Message is not null)
        {
            return Result.Fail<AchievementSettingsResponse>(user.Message);
        }

        var current = await _settingsRepository.GetAsync(user.Value, ctoken);
        var turningOn = request.Enabled && !(current.IsSuccess && current.Value.Enabled);
        IReadOnlyCollection<HikeMetrics> backfill = turningOn ? await BackfillAsync(user.Value, ctoken) : [];

        await _settingsRepository.UpdateAsync(user.Value, request.Enabled, backfill, ctoken);

        return Result.Ok(await CurrentAsync(user.Value, ctoken));
    }

    public async Task<Result<AchievementSettingsResponse>> ChooseTitleAsync(string userIdentifier, ChooseAchievementTitleRequest request, CancellationToken ctoken)
    {
        var user = await _userRepository.ResolveUserIdAsync(userIdentifier, ctoken);
        if (user.Message is not null)
        {
            return Result.Fail<AchievementSettingsResponse>(user.Message);
        }

        if (request.TitleKey is not null && !await HasTitleAsync(user.Value, request.TitleKey, ctoken))
        {
            return Result.Fail<AchievementSettingsResponse>(new Message(404, "The user does not have that title."));
        }

        return await CurrentWhenStoredAsync(
            await _settingsRepository.SetTitleAsync(user.Value, request.TitleKey, ctoken), user.Value, ctoken);
    }

    public async Task<Result<AchievementSettingsResponse>> ShowTitleToFriendsAsync(string userIdentifier, ShowAchievementTitleRequest request, CancellationToken ctoken)
    {
        var user = await _userRepository.ResolveUserIdAsync(userIdentifier, ctoken);
        if (user.Message is not null)
        {
            return Result.Fail<AchievementSettingsResponse>(user.Message);
        }

        return await CurrentWhenStoredAsync(
            await _settingsRepository.SetShowTitleToFriendsAsync(user.Value, request.ShowTitleToFriends, ctoken), user.Value, ctoken);
    }

    public async Task<Result> DeleteAllAsync(string userIdentifier, CancellationToken ctoken)
    {
        var user = await _userRepository.ResolveUserIdAsync(userIdentifier, ctoken);
        if (user.Message is not null)
        {
            return Result.Fail(user.Message);
        }

        await _settingsRepository.DeleteAllAsync(user.Value, ctoken);

        return Result.Ok();
    }

    private async Task<bool> HasTitleAsync(int userId, string titleKey, CancellationToken ctoken)
    {
        var unlocked = await _achievementRepository.GetUnlockedAsync(userId, ctoken);

        return unlocked.Any(badge => AchievementTitles.KeyFor(badge.Key) == titleKey);
    }

    // keep-comment: hikes saved before HikeMetrics existed get their row on turning on, so old hikes count from the start
    private async Task<IReadOnlyCollection<HikeMetrics>> BackfillAsync(int userId, CancellationToken ctoken)
    {
        var uncounted = await _hikeRepository.GetUncountedHikesAsync(userId, ctoken);
        var saved = await _hikeRepository.GetSavedMetricsAsync(userId, ctoken);

        return [.. HikeMetricsBackfill.Calculate(uncounted, saved, _metricsLimits)];
    }

    private async Task<Result<AchievementSettingsResponse>> CurrentWhenStoredAsync(bool stored, int userId, CancellationToken ctoken)
    {
        return stored
            ? Result.Ok(await CurrentAsync(userId, ctoken))
            : Result.Fail<AchievementSettingsResponse>(new Message(409, "Achievements are turned off."));
    }

    private async Task<AchievementSettingsResponse> CurrentAsync(int userId, CancellationToken ctoken)
    {
        var settings = await _settingsRepository.GetAsync(userId, ctoken);

        return _factory.Create(settings.Value);
    }
}
