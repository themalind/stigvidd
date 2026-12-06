// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Infrastructure.Data.Entities;
using System.Linq.Expressions;

namespace Core.Interfaces.Repositories.Hikes;

public interface IHikeRepository
{
    // keep-comment: trailIdentifier is not stored on the hike, only carried in its HikeSaved event
    Task<RepositoryResult<Hike>> CreateHikeAsync(Hike hike, string? trailIdentifier, CancellationToken ctoken);
    Task<RepositoryResult<HikeCountingContext>> GetCountingContextAsync(int userId, DateOnly localDate, string pathFingerprint, CancellationToken ctoken);
    Task<RepositoryResult<IReadOnlyList<UncountedHike>>> GetUncountedHikesAsync(int userId, CancellationToken ctoken);
    Task<RepositoryResult<IReadOnlyList<SavedHikeMetrics>>> GetSavedMetricsAsync(int userId, CancellationToken ctoken);
    Task<RepositoryResult<Hike>> GetHikeByIdentifierAsync(string identifier, CancellationToken ctoken);
    Task<RepositoryResult<int>> GetHikeIdByIdentifierAsync(string identifier, CancellationToken ctoken);
    Task<RepositoryResult<IReadOnlyCollection<T>>> GetHikesAsync<T>(int? userId, Expression<Func<Hike, T>> selector, CancellationToken ctoken);
    Task<RepositoryResult<Hike>> UpdateHikeAsync(Hike hike, CancellationToken ctoken);
    Task<RepositoryResult> DeleteHikeAsync(Hike hike, CancellationToken ctoken);
    Task<RepositoryResult<IEnumerable<string>>> GetOrphanedHikeImageUrlsAsync(CancellationToken ctoken);
    Task<RepositoryResult> DeleteOrphanedHikesAsync(CancellationToken ctoken);
    Task<RepositoryResult<IEnumerable<string>>> GetHikeImageUrlsByHikeIdAsync(int hikeId, CancellationToken ctoken);
    Task<RepositoryResult<bool>> HikeHasSharesAsync(int hikeId, CancellationToken ctoken);
    Task<RepositoryResult<HikeImage>> AddHikeImageAsync(HikeImage image, CancellationToken ctoken);
    Task<RepositoryResult> DeleteHikeImageAsync(HikeImage image, CancellationToken ctoken);
}
