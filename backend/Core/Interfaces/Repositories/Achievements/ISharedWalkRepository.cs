// SPDX-FileCopyrightText: 2027 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Infrastructure.Data.Entities;

namespace Core.Interfaces.Repositories.Achievements;

public interface ISharedWalkRepository
{
    // keep-comment: NotFound unless someone else's hike is shared with the user, by someone not hidden, and accepted
    Task<RepositoryResult<SharedHikeRoute>> GetSharedHikeAsync(int userId, string hikeIdentifier, int[] hiddenUserIds, CancellationToken ctoken);

    // keep-comment: with a walkedHikeId, also whether that hike is already counted
    Task<SharedWalkLap> GetLapAsync(int userId, int sharedHikeId, int? walkedHikeId, CancellationToken ctoken);

    // keep-comment: a walk that completes the lap empties Covered on those before it; saves nothing while achievements are off, or for a hike that is already counted
    Task AddAsync(SharedWalk walk, CancellationToken ctoken);
}
