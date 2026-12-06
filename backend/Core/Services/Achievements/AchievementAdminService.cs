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
        var user = await _userRepository.GetUserByIdentifierAsync(userIdentifier, u => u.Id, ctoken);
        if (!user.IsSuccess)
        {
            return Result.Fail<AdminUserAchievementsResponse>(UserFailure(user.Status));
        }

        return await CurrentAsync(user.Value, ctoken);
    }

    public async Task<Result<AdminUserAchievementsResponse>> RecalculateAsync(string userIdentifier, CancellationToken ctoken)
    {
        var user = await _userRepository.GetUserByIdentifierAsync(userIdentifier, u => u.Id, ctoken);
        if (!user.IsSuccess)
        {
            return Result.Fail<AdminUserAchievementsResponse>(UserFailure(user.Status));
        }

        var evaluated = await _achievementService.EvaluateAsync(user.Value, backdated: true, ctoken);
        if (evaluated.IsFailure)
        {
            return Result.Fail<AdminUserAchievementsResponse>(new Message(500, "An error occurred while recalculating the achievements."));
        }

        return await CurrentAsync(user.Value, ctoken);
    }

    private async Task<Result<AdminUserAchievementsResponse>> CurrentAsync(int userId, CancellationToken ctoken)
    {
        var settings = await _settingsRepository.GetAsync(userId, ctoken);
        var achievements = await _achievementRepository.GetUnlockedAsync(userId, ctoken);
        if (settings.Status == RepositoryResultStatus.Error || !achievements.IsSuccess || achievements.Value is not { } unlocked)
        {
            return Result.Fail<AdminUserAchievementsResponse>(new Message(500, "An error occurred while reading the achievements."));
        }

        return Result.Ok(_factory.Create(settings.Value, unlocked));
    }

    private static Message UserFailure(RepositoryResultStatus status)
    {
        return status == RepositoryResultStatus.Error
            ? new Message(500, "An error occurred while fetching the user.")
            : new Message(404, "User not found");
    }
}
