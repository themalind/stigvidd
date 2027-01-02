// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

namespace Core.Interfaces.Services.Achievements;

public interface IAchievementService
{
    // keep-comment: unlocks every badge the user's hikes and completed trails now reach; does nothing while achievements are off
    Task EvaluateAsync(int userId, bool backdated, CancellationToken ctoken);

    // keep-comment: as EvaluateAsync, backdated, but leaves a user with a walk still to be counted to that walk, which unlocks its badges as new
    Task RecountAsync(int userId, CancellationToken ctoken);
}
