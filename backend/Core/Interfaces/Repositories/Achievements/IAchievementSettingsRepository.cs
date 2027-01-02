// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Infrastructure.Data.Entities;

namespace Core.Interfaces.Repositories.Achievements;

public interface IAchievementSettingsRepository
{
    Task<RepositoryResult<UserAchievementSettings>> GetAsync(int userId, CancellationToken ctoken);

    Task<IReadOnlyList<int>> GetEnabledUserIdsAsync(CancellationToken ctoken);

    // keep-comment: one save; only a change from off to on stores the backfill and an AchievementsEnabled event
    Task UpdateAsync(int userId, bool enabled, IReadOnlyCollection<HikeMetrics> backfill, CancellationToken ctoken);

    // keep-comment: false when achievements are off, and then nothing is stored
    Task<bool> SetTitleAsync(int userId, string? titleKey, CancellationToken ctoken);

    // keep-comment: false when achievements are off, and then nothing is stored
    Task<bool> SetShowTitleToFriendsAsync(int userId, bool show, CancellationToken ctoken);

    Task DeleteAllAsync(int userId, CancellationToken ctoken);
}
