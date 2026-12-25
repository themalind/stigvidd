// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Core.DomainEvents;

namespace Core.Services.Achievements;

// keep-comment: what earlier hikes already reached is unlocked as Backdated, so the app shows one summary instead of a popup per badge
public class AchievementsEnabledHandler : IDomainEventHandler<AchievementsEnabled>
{
    private readonly IAchievementService _achievementService;

    public AchievementsEnabledHandler(IAchievementService achievementService)
    {
        _achievementService = achievementService;
    }

    public async Task<Result> HandleAsync(AchievementsEnabled @event, CancellationToken ctoken)
    {
        await _achievementService.EvaluateAsync(@event.UserId, backdated: true, ctoken);

        return Result.Ok();
    }
}
