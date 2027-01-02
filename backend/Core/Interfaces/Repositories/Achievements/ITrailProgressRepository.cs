// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using NetTopologySuite.Geometries;

namespace Core.Interfaces.Repositories.Achievements;

public interface ITrailProgressRepository
{
    Task<RepositoryResult<ProgressHike>> GetHikeAsync(string hikeIdentifier, CancellationToken ctoken);

    Task<RepositoryResult<ProgressTrail>> GetTrailAsync(string trailIdentifier, CancellationToken ctoken);

    // keep-comment: the public trails, users' published walks included, with a line that come this near the path somewhere, and maybe some a little farther off
    Task<IReadOnlyList<ProgressTrail>> GetTrailsNearAsync(LineString path, double metres, CancellationToken ctoken);

    // keep-comment: with a hikeId, also whether that hike is already in the progress
    Task<TrailLap> GetLapAsync(int userId, int trailId, int? hikeId, CancellationToken ctoken);

    // keep-comment: the people whose published walks this hike completed, the walker not included
    Task<IReadOnlyList<int>> GetAuthorsOfCompletedAsync(HikeSaved saved, CancellationToken ctoken);

    // keep-comment: progress, the hike's marker and any completed lap in one save; Conflict when another writer got there first; saves nothing while achievements are off
    Task<RepositoryResult> SaveLapAsync(TrailLapUpdate update, CancellationToken ctoken);
}
