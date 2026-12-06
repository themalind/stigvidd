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
        var user = await _userRepository.GetUserByIdentifierAsync(userIdentifier, u => u.Id, ctoken);
        if (!user.IsSuccess)
        {
            return Result.Fail<AchievementsResponse>(UserFailure(user.Status));
        }

        var settings = await _settingsRepository.GetAsync(user.Value, ctoken);
        if (settings.Status == RepositoryResultStatus.Error)
        {
            return Result.Fail<AchievementsResponse>(ReadFailure());
        }

        if (!settings.IsSuccess || !settings.Value.Enabled)
        {
            return Result.Ok(_factory.Create([], showSecret: false, totalKm: 0m));
        }

        var hikes = await _achievementRepository.GetHikeFactsAsync(user.Value, ctoken);
        var unlocked = await _achievementRepository.GetUnlockedAsync(user.Value, ctoken);
        if (!hikes.IsSuccess || hikes.Value is not { } facts || !unlocked.IsSuccess || unlocked.Value is not { } already)
        {
            return Result.Fail<AchievementsResponse>(ReadFailure());
        }

        var unlockedByKey = already.ToDictionary(a => a.Key, StringComparer.Ordinal);
        var statuses = AchievementCatalog.All.Select(definition => new AchievementStatus(
            definition,
            unlockedByKey.GetValueOrDefault(definition.Key),
            unlockedByKey.ContainsKey(definition.Key) ? null : definition.Condition.Progress(facts)));

        return Result.Ok(_factory.Create(statuses, settings.Value.ShowSecret, TotalKmCondition.CountedKm(facts)));
    }

    public async Task<Result<AchievementsResponse>> GetUnseenAsync(string userIdentifier, CancellationToken ctoken)
    {
        var user = await _userRepository.GetUserByIdentifierAsync(userIdentifier, u => u.Id, ctoken);
        if (!user.IsSuccess)
        {
            return Result.Fail<AchievementsResponse>(UserFailure(user.Status));
        }

        var settings = await _settingsRepository.GetAsync(user.Value, ctoken);
        if (settings.Status == RepositoryResultStatus.Error)
        {
            return Result.Fail<AchievementsResponse>(ReadFailure());
        }

        if (!settings.IsSuccess || !settings.Value.Enabled)
        {
            return Result.Ok(_factory.Create([], showSecret: false, totalKm: 0m));
        }

        var hikes = await _achievementRepository.GetHikeFactsAsync(user.Value, ctoken);
        var unlocked = await _achievementRepository.GetUnlockedAsync(user.Value, ctoken);
        if (!hikes.IsSuccess || hikes.Value is not { } facts || !unlocked.IsSuccess || unlocked.Value is not { } already)
        {
            return Result.Fail<AchievementsResponse>(ReadFailure());
        }

        return Result.Ok(_factory.Create(Unseen(already), settings.Value.ShowSecret, TotalKmCondition.CountedKm(facts)));
    }

    public async Task<Result> MarkSeenAsync(string userIdentifier, MarkAchievementsSeenRequest request, CancellationToken ctoken)
    {
        var user = await _userRepository.GetUserByIdentifierAsync(userIdentifier, u => u.Id, ctoken);
        if (!user.IsSuccess)
        {
            return Result.Fail(UserFailure(user.Status));
        }

        var marked = await _achievementRepository.MarkSeenAsync(user.Value, request.Keys, _timeProvider.GetUtcNow().UtcDateTime, ctoken);

        return marked.IsSuccess
            ? Result.Ok()
            : Result.Fail(new Message(500, "An error occurred while marking the achievements as seen."));
    }

    // keep-comment: in unlock order; a stored key the catalog no longer has is left out
    private static IEnumerable<AchievementStatus> Unseen(IEnumerable<UserAchievement> unlocked)
    {
        var catalog = AchievementCatalog.All.ToDictionary(d => d.Key, StringComparer.Ordinal);

        return unlocked
            .Where(a => a.SeenAt is null && catalog.ContainsKey(a.Key))
            .Select(a => new AchievementStatus(catalog[a.Key], a, null));
    }

    private static Message ReadFailure()
    {
        return new Message(500, "An error occurred while reading the achievements.");
    }

    private static Message UserFailure(RepositoryResultStatus status)
    {
        return status == RepositoryResultStatus.Error
            ? new Message(500, "An error occurred while fetching the user.")
            : new Message(404, "User not found");
    }
}
