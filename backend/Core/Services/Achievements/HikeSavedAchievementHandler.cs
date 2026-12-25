// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Core.DomainEvents;

namespace Core.Services.Achievements;

public class HikeSavedAchievementHandler : IDomainEventHandler<HikeSaved>
{
    private readonly ITrailProgressService _trailProgressService;
    private readonly IAchievementService _achievementService;

    public HikeSavedAchievementHandler(ITrailProgressService trailProgressService, IAchievementService achievementService)
    {
        _trailProgressService = trailProgressService;
        _achievementService = achievementService;
    }

    // keep-comment: the trail progress first, so a lap this hike completed is there when the badges are evaluated
    public async Task<Result> HandleAsync(HikeSaved @event, CancellationToken ctoken)
    {
        var progress = await _trailProgressService.RecordAsync(@event, ctoken);
        if (progress.IsFailure)
        {
            return progress;
        }

        await _achievementService.EvaluateAsync(@event.UserId, backdated: false, ctoken);

        return Result.Ok();
    }
}
