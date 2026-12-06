// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

namespace Core.Interfaces.Services.Achievements;

public interface IAchievementService
{
    // keep-comment: unlocks every badge the user's hikes now reach; does nothing while achievements are off
    Task<Result> EvaluateAsync(int userId, bool backdated, CancellationToken ctoken);
}
