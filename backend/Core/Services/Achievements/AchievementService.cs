// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Core.DomainEvents;
using Infrastructure.Data.Entities;

namespace Core.Services.Achievements;

public class AchievementService : IAchievementService
{
    private readonly IAchievementSettingsRepository _settingsRepository;
    private readonly IUserAchievementRepository _achievementRepository;
    private readonly IDomainEventRepository _eventRepository;
    private readonly TimeProvider _timeProvider;

    public AchievementService(
        IAchievementSettingsRepository settingsRepository,
        IUserAchievementRepository achievementRepository,
        IDomainEventRepository eventRepository,
        TimeProvider timeProvider)
    {
        _settingsRepository = settingsRepository;
        _achievementRepository = achievementRepository;
        _eventRepository = eventRepository;
        _timeProvider = timeProvider;
    }

    public async Task EvaluateAsync(int userId, bool backdated, CancellationToken ctoken)
    {
        var (newlyUnlocked, firstTitleKey) = await NewlyUnlockedAsync(userId, backdated, ctoken);
        if (newlyUnlocked.Count > 0)
        {
            await _achievementRepository.AddUnlockedAsync(userId, newlyUnlocked, firstTitleKey, ctoken);
        }
    }

    public async Task RecountAsync(int userId, CancellationToken ctoken)
    {
        var (newlyUnlocked, firstTitleKey) = await NewlyUnlockedAsync(userId, backdated: true, ctoken);

        // keep-comment: asked after the hikes are read, so a walk saved meanwhile is either not among them or seen here
        if (newlyUnlocked.Count == 0 || await _eventRepository.HasUnsettledAsync(DomainEventKeys.ForUser(userId), ctoken))
        {
            return;
        }

        await _achievementRepository.AddUnlockedAsync(userId, newlyUnlocked, firstTitleKey, ctoken);
    }

    private async Task<(IReadOnlyList<UserAchievement> Badges, string? FirstTitleKey)> NewlyUnlockedAsync(
        int userId, bool backdated, CancellationToken ctoken)
    {
        var settings = await _settingsRepository.GetAsync(userId, ctoken);
        if (!settings.IsSuccess || !settings.Value.Enabled)
        {
            return ([], null);
        }

        // keep-comment: a block hides what others have shared, but takes no badge away, so nobody is hidden here
        var facts = await _achievementRepository.GetFactsAsync(userId, [], ctoken);
        var unlocked = await _achievementRepository.GetUnlockedAsync(userId, ctoken);

        var unlockedKeys = unlocked.Select(a => a.Key).ToHashSet(StringComparer.Ordinal);
        var newlyUnlocked = AchievementEvaluator.NewlyUnlocked(
            AchievementCatalog.For(facts.Areas), facts, unlockedKeys, userId, _timeProvider.GetUtcNow().UtcDateTime, backdated);

        return (newlyUnlocked, AchievementTitles.First(unlockedKeys, [.. newlyUnlocked.Select(a => a.Key)]));
    }
}
