// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

namespace Core.Interfaces.Repositories.Achievements;

public interface ITrailProgressRepository
{
    Task<RepositoryResult<ProgressHike>> GetHikeAsync(string hikeIdentifier, CancellationToken ctoken);

    Task<RepositoryResult<ProgressTrail>> GetTrailAsync(string trailIdentifier, CancellationToken ctoken);

    // keep-comment: with a hikeId, also whether that hike is already in the progress
    Task<RepositoryResult<TrailLap>> GetLapAsync(int userId, int trailId, int? hikeId, CancellationToken ctoken);

    // keep-comment: progress, the hike's marker and any completed lap in one save; Conflict when another writer got there first; saves nothing while achievements are off
    Task<RepositoryResult> SaveLapAsync(TrailLapUpdate update, CancellationToken ctoken);
}
