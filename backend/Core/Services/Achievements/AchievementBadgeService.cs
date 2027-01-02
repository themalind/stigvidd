// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Infrastructure.Data.Entities;
using WebDataContracts.RequestModels.Achievement;
using WebDataContracts.ResponseModels.Achievement;

namespace Core.Services.Achievements;

public class AchievementBadgeService : IAchievementBadgeService
{
    private readonly IUserRepository _userRepository;
    private readonly IAchievementSettingsRepository _settingsRepository;
    private readonly IUserAchievementRepository _achievementRepository;
    private readonly IUserBlockService _userBlockService;
    private readonly AchievementsResponseFactory _factory;
    private readonly TimeProvider _timeProvider;

    public AchievementBadgeService(
        IUserRepository userRepository,
        IAchievementSettingsRepository settingsRepository,
        IUserAchievementRepository achievementRepository,
        IUserBlockService userBlockService,
        AchievementsResponseFactory factory,
        TimeProvider timeProvider)
    {
        _userRepository = userRepository;
        _settingsRepository = settingsRepository;
        _achievementRepository = achievementRepository;
        _userBlockService = userBlockService;
        _factory = factory;
        _timeProvider = timeProvider;
    }

    public async Task<Result<AchievementsResponse>> GetAsync(string userIdentifier, CancellationToken ctoken)
    {
        return await CreateAsync(userIdentifier, AllBadges, ctoken);
    }

    public async Task<Result<AchievementsResponse>> GetUnseenAsync(string userIdentifier, CancellationToken ctoken)
    {
        return await CreateAsync(userIdentifier, Unseen, ctoken);
    }

    public async Task<Result> MarkSeenAsync(string userIdentifier, MarkAchievementsSeenRequest request, CancellationToken ctoken)
    {
        var user = await _userRepository.ResolveUserIdAsync(userIdentifier, ctoken);
        if (user.Message is not null)
        {
            return Result.Fail(user.Message);
        }

        await _achievementRepository.MarkSeenAsync(user.Value, request.Keys, _timeProvider.GetUtcNow().UtcDateTime, ctoken);

        return Result.Ok();
    }

    private async Task<Result<AchievementsResponse>> CreateAsync(
        string userIdentifier,
        Func<AchievementFacts, IReadOnlyList<UserAchievement>, IEnumerable<AchievementStatus>> statuses,
        CancellationToken ctoken)
    {
        var user = await _userRepository.ResolveUserIdAsync(userIdentifier, ctoken);
        if (user.Message is not null)
        {
            return Result.Fail<AchievementsResponse>(user.Message);
        }

        var settings = await _settingsRepository.GetAsync(user.Value, ctoken);
        if (!settings.IsSuccess || !settings.Value.Enabled)
        {
            return Result.Ok(_factory.Create([], AchievementFacts.None));
        }

        var hiddenUserIds = await _userBlockService.GetHiddenUserIdsForReadAsync(user.Value, ctoken);
        var facts = await _achievementRepository.GetFactsAsync(user.Value, hiddenUserIds, ctoken);
        var unlocked = await _achievementRepository.GetUnlockedAsync(user.Value, ctoken);

        return Result.Ok(_factory.Create(statuses(facts, unlocked), facts));
    }

    // keep-comment: a locked badge nobody can reach with the trails there are is left out
    private static IEnumerable<AchievementStatus> AllBadges(AchievementFacts facts, IReadOnlyList<UserAchievement> unlocked)
    {
        var unlockedByKey = unlocked.ToDictionary(a => a.Key, StringComparer.Ordinal);

        return AchievementCatalog.For(facts.Areas)
            .Where(definition => unlockedByKey.ContainsKey(definition.Key) || definition.Condition.IsReachable(facts))
            .Select(definition => new AchievementStatus(
                definition,
                unlockedByKey.GetValueOrDefault(definition.Key),
                unlockedByKey.ContainsKey(definition.Key) ? null : definition.Condition.Progress(facts)));
    }

    // keep-comment: in unlock order; a stored key the catalog no longer has is left out
    private static IEnumerable<AchievementStatus> Unseen(AchievementFacts facts, IReadOnlyList<UserAchievement> unlocked)
    {
        var catalog = AchievementCatalog.For(facts.Areas).ToDictionary(d => d.Key, StringComparer.Ordinal);

        return unlocked
            .Where(a => a.SeenAt is null && catalog.ContainsKey(a.Key))
            .Select(a => new AchievementStatus(catalog[a.Key], a, null));
    }
}
