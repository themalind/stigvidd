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
    private readonly AchievementsResponseFactory _factory;
    private readonly TimeProvider _timeProvider;

    public AchievementBadgeService(
        IUserRepository userRepository,
        IAchievementSettingsRepository settingsRepository,
        IUserAchievementRepository achievementRepository,
        AchievementsResponseFactory factory,
        TimeProvider timeProvider)
    {
        _userRepository = userRepository;
        _settingsRepository = settingsRepository;
        _achievementRepository = achievementRepository;
        _factory = factory;
        _timeProvider = timeProvider;
    }

    public async Task<Result<AchievementsResponse>> GetAsync(string userIdentifier, CancellationToken ctoken)
    {
        return await CreateAsync(userIdentifier, AllBadges, ctoken);
    }

    public async Task<Result<AchievementsResponse>> GetUnseenAsync(string userIdentifier, CancellationToken ctoken)
    {
        return await CreateAsync(userIdentifier, (_, unlocked) => Unseen(unlocked), ctoken);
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
        Func<IReadOnlyList<AchievementHikeFact>, IReadOnlyList<UserAchievement>, IEnumerable<AchievementStatus>> statuses,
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
            return Result.Ok(_factory.Create([], showSecret: false, totalKm: 0m));
        }

        var facts = await _achievementRepository.GetHikeFactsAsync(user.Value, ctoken);
        var unlocked = await _achievementRepository.GetUnlockedAsync(user.Value, ctoken);

        return Result.Ok(_factory.Create(statuses(facts, unlocked), settings.Value.ShowSecret, TotalKmCondition.CountedKm(facts)));
    }

    private static IEnumerable<AchievementStatus> AllBadges(IReadOnlyList<AchievementHikeFact> facts, IReadOnlyList<UserAchievement> unlocked)
    {
        var unlockedByKey = unlocked.ToDictionary(a => a.Key, StringComparer.Ordinal);

        return AchievementCatalog.All.Select(definition => new AchievementStatus(
            definition,
            unlockedByKey.GetValueOrDefault(definition.Key),
            unlockedByKey.ContainsKey(definition.Key) ? null : definition.Condition.Progress(facts)));
    }

    // keep-comment: in unlock order; a stored key the catalog no longer has is left out
    private static IEnumerable<AchievementStatus> Unseen(IEnumerable<UserAchievement> unlocked)
    {
        var catalog = AchievementCatalog.All.ToDictionary(d => d.Key, StringComparer.Ordinal);

        return unlocked
            .Where(a => a.SeenAt is null && catalog.ContainsKey(a.Key))
            .Select(a => new AchievementStatus(catalog[a.Key], a, null));
    }
}
