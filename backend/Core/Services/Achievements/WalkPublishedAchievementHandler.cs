// SPDX-FileCopyrightText: 2027 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Core.DomainEvents;

namespace Core.Services.Achievements;

public class WalkPublishedAchievementHandler : IDomainEventHandler<WalkPublished>
{
    private readonly IAchievementService _achievementService;

    public WalkPublishedAchievementHandler(IAchievementService achievementService)
    {
        _achievementService = achievementService;
    }

    public async Task<Result> HandleAsync(WalkPublished @event, CancellationToken ctoken)
    {
        await _achievementService.EvaluateAsync(@event.AuthorId, backdated: false, ctoken);

        return Result.Ok();
    }
}
