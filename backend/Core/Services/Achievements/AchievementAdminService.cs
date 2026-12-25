// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using WebDataContracts.ResponseModels.Achievement;

namespace Core.Services.Achievements;

public class AchievementAdminService : IAchievementAdminService
{
    private readonly IUserRepository _userRepository;
    private readonly IAchievementSettingsRepository _settingsRepository;
    private readonly IUserAchievementRepository _achievementRepository;
    private readonly IAchievementService _achievementService;
    private readonly AdminUserAchievementsResponseFactory _factory;

    public AchievementAdminService(
        IUserRepository userRepository,
        IAchievementSettingsRepository settingsRepository,
        IUserAchievementRepository achievementRepository,
        IAchievementService achievementService,
        AdminUserAchievementsResponseFactory factory)
    {
        _userRepository = userRepository;
        _settingsRepository = settingsRepository;
        _achievementRepository = achievementRepository;
        _achievementService = achievementService;
        _factory = factory;
    }

    public async Task<Result<AdminUserAchievementsResponse>> GetAsync(string userIdentifier, CancellationToken ctoken)
    {
        var user = await _userRepository.ResolveUserIdAsync(userIdentifier, ctoken);
        if (user.Message is not null)
        {
            return Result.Fail<AdminUserAchievementsResponse>(user.Message);
        }

        return Result.Ok(await CurrentAsync(user.Value, ctoken));
    }

    public async Task<Result<AdminUserAchievementsResponse>> RecalculateAsync(string userIdentifier, CancellationToken ctoken)
    {
        var user = await _userRepository.ResolveUserIdAsync(userIdentifier, ctoken);
        if (user.Message is not null)
        {
            return Result.Fail<AdminUserAchievementsResponse>(user.Message);
        }

        await _achievementService.EvaluateAsync(user.Value, backdated: true, ctoken);

        return Result.Ok(await CurrentAsync(user.Value, ctoken));
    }

    private async Task<AdminUserAchievementsResponse> CurrentAsync(int userId, CancellationToken ctoken)
    {
        var settings = await _settingsRepository.GetAsync(userId, ctoken);
        var unlocked = await _achievementRepository.GetUnlockedAsync(userId, ctoken);

        return _factory.Create(settings.Value, unlocked);
    }
}
