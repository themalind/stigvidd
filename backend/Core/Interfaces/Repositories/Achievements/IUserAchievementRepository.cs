// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Infrastructure.Data.Entities;

namespace Core.Interfaces.Repositories.Achievements;

public interface IUserAchievementRepository
{
    // keep-comment: the user's own hikes with metrics; a hike shared with them is never theirs
    Task<RepositoryResult<IReadOnlyList<AchievementHikeFact>>> GetHikeFactsAsync(int userId, CancellationToken ctoken);
    Task<RepositoryResult<IReadOnlyList<UserAchievement>>> GetUnlockedAsync(int userId, CancellationToken ctoken);

    // keep-comment: a badge the user already has is skipped, so a run that races another adds nothing twice; adds nothing while achievements are off
    Task<RepositoryResult> AddUnlockedAsync(int userId, IReadOnlyCollection<UserAchievement> unlocked, CancellationToken ctoken);

    // keep-comment: sets SeenAt only where it is still null, so a repeat keeps the first time; unknown keys are ignored
    Task<RepositoryResult> MarkSeenAsync(int userId, IReadOnlyCollection<string> keys, DateTime seenAt, CancellationToken ctoken);
}
