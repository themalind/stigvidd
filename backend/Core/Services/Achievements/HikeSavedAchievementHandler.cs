// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Core.DomainEvents;

namespace Core.Services.Achievements;

public class HikeSavedAchievementHandler : IDomainEventHandler<HikeSaved>
{
    private readonly ITrailProgressService _trailProgressService;
    private readonly ISharedWalkService _sharedWalkService;
    private readonly IAchievementService _achievementService;
    private readonly ITrailProgressRepository _progressRepository;

    public HikeSavedAchievementHandler(
        ITrailProgressService trailProgressService,
        ISharedWalkService sharedWalkService,
        IAchievementService achievementService,
        ITrailProgressRepository progressRepository)
    {
        _trailProgressService = trailProgressService;
        _sharedWalkService = sharedWalkService;
        _achievementService = achievementService;
        _progressRepository = progressRepository;
    }

    // keep-comment: the trail progress first, so a lap this hike completed is there when the badges are evaluated;
    // keep-comment: they are evaluated even when it failed for a trail, and again when the event is retried
    public async Task<Result> HandleAsync(HikeSaved @event, CancellationToken ctoken)
    {
        var progress = await _trailProgressService.RecordAsync(@event, ctoken);
        await _sharedWalkService.RecordAsync(@event, ctoken);
        await _achievementService.EvaluateAsync(@event.UserId, backdated: false, ctoken);

        // keep-comment: those whose walks were completed can reach a badge by it too
        foreach (var authorId in await _progressRepository.GetAuthorsOfCompletedAsync(@event, ctoken))
        {
            await _achievementService.EvaluateAsync(authorId, backdated: false, ctoken);
        }

        return progress;
    }
}
