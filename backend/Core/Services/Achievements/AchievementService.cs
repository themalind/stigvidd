// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

namespace Core.Services.Achievements;

public class AchievementService : IAchievementService
{
    private readonly IAchievementSettingsRepository _settingsRepository;
    private readonly IUserAchievementRepository _achievementRepository;
    private readonly TimeProvider _timeProvider;

    public AchievementService(
        IAchievementSettingsRepository settingsRepository,
        IUserAchievementRepository achievementRepository,
        TimeProvider timeProvider)
    {
        _settingsRepository = settingsRepository;
        _achievementRepository = achievementRepository;
        _timeProvider = timeProvider;
    }

    public async Task EvaluateAsync(int userId, bool backdated, CancellationToken ctoken)
    {
        var settings = await _settingsRepository.GetAsync(userId, ctoken);
        if (!settings.IsSuccess || !settings.Value.Enabled)
        {
            return;
        }

        var facts = await _achievementRepository.GetHikeFactsAsync(userId, ctoken);
        var unlocked = await _achievementRepository.GetUnlockedAsync(userId, ctoken);

        var unlockedKeys = unlocked.Select(a => a.Key).ToHashSet(StringComparer.Ordinal);
        var newlyUnlocked = AchievementEvaluator.NewlyUnlocked(
            AchievementCatalog.All, facts, unlockedKeys, userId, _timeProvider.GetUtcNow().UtcDateTime, backdated);

        await _achievementRepository.AddUnlockedAsync(userId, newlyUnlocked, ctoken);
    }
}
