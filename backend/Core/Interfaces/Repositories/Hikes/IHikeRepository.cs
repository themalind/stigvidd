// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Infrastructure.Data.Entities;
using System.Linq.Expressions;

namespace Core.Interfaces.Repositories.Hikes;

public interface IHikeRepository
{
    Task<Hike> CreateHikeAsync(Hike hike, CancellationToken ctoken);
    Task<RepositoryResult<Hike>> GetHikeByIdentifierAsync(string identifier, CancellationToken ctoken);
    Task<RepositoryResult<int>> GetHikeIdByIdentifierAsync(string identifier, CancellationToken ctoken);
    Task<IReadOnlyCollection<T>> GetHikesAsync<T>(int? userId, Expression<Func<Hike, T>> selector, CancellationToken ctoken);
    Task UpdateHikeAsync(Hike hike, CancellationToken ctoken);

    /// <summary>Returns the image files to delete: none when the hike is shared and stays with its recipients.</summary>
    Task<IReadOnlyCollection<string>> DeleteHikeAsync(Hike hike, CancellationToken ctoken);

    /// <summary>Returns the image files to delete.</summary>
    Task<IReadOnlyCollection<string>> DeleteOrphanedHikesAsync(CancellationToken ctoken);
    Task AddHikeImageAsync(HikeImage image, CancellationToken ctoken);
    Task DeleteHikeImageAsync(HikeImage image, CancellationToken ctoken);
}
