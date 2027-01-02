// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Infrastructure.Data.Entities;

namespace Core.Interfaces.Repositories.Achievements;

public interface IUserAchievementRepository
{
    // keep-comment: the user's own hikes with metrics, never one shared with them, and every lap, also of a trail that is deleted; a hike shared by a hidden user is left out of SharedWalks
    Task<AchievementFacts> GetFactsAsync(int userId, int[] hiddenUserIds, CancellationToken ctoken);
    Task<IReadOnlyList<UserAchievement>> GetUnlockedAsync(int userId, CancellationToken ctoken);

    // keep-comment: a badge the user already has is skipped, so a run that races another adds nothing twice; adds nothing while achievements are off
    // keep-comment: firstTitleKey becomes the user's title unless they already have one
    Task AddUnlockedAsync(int userId, IReadOnlyCollection<UserAchievement> unlocked, string? firstTitleKey, CancellationToken ctoken);

    // keep-comment: sets SeenAt only where it is still null, so a repeat keeps the first time; unknown keys are ignored
    Task MarkSeenAsync(int userId, IReadOnlyCollection<string> keys, DateTime seenAt, CancellationToken ctoken);
}
