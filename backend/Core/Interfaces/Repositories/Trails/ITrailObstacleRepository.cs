// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using System.Linq.Expressions;
using Infrastructure.Data.Entities;

namespace Core.Interfaces.Repositories.Trails;

public interface ITrailObstacleRepository
{
    Task<IReadOnlyCollection<T>> GetTrailObstaclesByTrailIdentifierAsync<T>(string identifier, int[] hiddenUserIds, Expression<Func<TrailObstacle, T>> selector, CancellationToken ctoken);
    Task<RepositoryResult<TrailObstacle>> GetTrailObstacleByIdentifierAsync(string identifier, CancellationToken ctoken);
    Task<RepositoryResult<TrailObstacle>> GetTrailObstacleByIdentifierAndUserIdAsync(string obstacleIdentifier, int userId, CancellationToken ctoken);
    Task<TrailObstacle> AddTrailObstacleAsync(TrailObstacle obstacle, CancellationToken ctoken);
    Task UpdateTrailObstacleAsync(TrailObstacle trailObstacle, CancellationToken ctoken);
    Task<RepositoryResult<UpdatedTrailObstacle>> UpdateTrailObstacleWithImagesAsync(TrailObstacleUpdate update, CancellationToken ctoken);
    Task DeleteTrailObstacleAsync(TrailObstacle trailObstacle, CancellationToken ctoken);
    Task<ExpiredObstacles> DeleteExpiredObstaclesAsync(CancellationToken ctoken);
    Task<RepositoryResult<TrailObstacleSolvedVote>> GetSolvedVoteByObstacleIdAndUserIdAsync(int trailObstacleId, int userId, CancellationToken ctoken);
    Task<RepositoryResult> AddSolvedVoteAsync(TrailObstacleSolvedVote solvedVote, CancellationToken ctoken);
    Task DeleteSolvedVoteAsync(TrailObstacleSolvedVote solvedVote, CancellationToken ctoken);
}
