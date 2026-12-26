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
        // keep-comment: deleted achievements data stays deleted until the user turns achievements on again
        if (request.Enabled is null && !current.IsSuccess)
        {
            return Result.Ok(_factory.Create(current.Value));
        }

        var turningOn = request.Enabled == true && !(current.IsSuccess && current.Value.Enabled);
        IReadOnlyCollection<HikeMetrics> backfill = turningOn ? await BackfillAsync(user.Value, ctoken) : [];

        await _settingsRepository.UpdateAsync(user.Value, request.Enabled, request.ShowSecret, backfill, ctoken);

        return Result.Ok(await CurrentAsync(user.Value, ctoken));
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

    // keep-comment: hikes saved before HikeMetrics existed get their row on turning on, so old hikes count from the start
    private async Task<IReadOnlyCollection<HikeMetrics>> BackfillAsync(int userId, CancellationToken ctoken)
    {
        var uncounted = await _hikeRepository.GetUncountedHikesAsync(userId, ctoken);
        var saved = await _hikeRepository.GetSavedMetricsAsync(userId, ctoken);

        return [.. HikeMetricsBackfill.Calculate(uncounted, saved, _metricsLimits)];
    }

    private async Task<AchievementSettingsResponse> CurrentAsync(int userId, CancellationToken ctoken)
    {
        var settings = await _settingsRepository.GetAsync(userId, ctoken);

        return _factory.Create(settings.Value);
    }
}
