// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Infrastructure.Data.Entities;

namespace Core.Interfaces.Repositories.Achievements;

public interface IAchievementSettingsRepository
{
    Task<RepositoryResult<UserAchievementSettings>> GetAsync(int userId, CancellationToken ctoken);

    // keep-comment: one save; only a change from off to on stores the backfill and an AchievementsEnabled event
    // keep-comment: a null showSecret keeps the stored choice
    Task<RepositoryResult> UpdateAsync(
        int userId, bool enabled, bool? showSecret, IReadOnlyCollection<HikeMetrics> backfill, CancellationToken ctoken);

    Task<RepositoryResult> DeleteAllAsync(int userId, CancellationToken ctoken);
}
