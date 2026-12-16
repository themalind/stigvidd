// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Infrastructure.Data.Entities;
using Infrastructure.Enums;
using NetTopologySuite.Geometries;
using System.Linq.Expressions;

namespace Core.Interfaces.Repositories.Hikes;

public interface IHikeSubmissionRepository
{
    // Conflict means the hike already has a pending submission.
    Task<RepositoryResult> AddAsync(HikeSubmission submission, CancellationToken ctoken);
    Task<bool> HasPendingForHikeAsync(int hikeId, CancellationToken ctoken);
    Task<bool> HasPublishedForHikeAsync(int hikeId, CancellationToken ctoken);
    Task<int> CountPendingByUserAsync(int userId, CancellationToken ctoken);
    // Null for an unknown version or locale.
    Task<int?> GetConsentTextIdAsync(string version, string locale, CancellationToken ctoken);
    Task<RepositoryResult<T>> GetByIdentifierAsync<T>(string identifier, Expression<Func<HikeSubmission, T>> selector, CancellationToken ctoken);
    Task<IReadOnlyCollection<T>> GetByUserIdAsync<T>(int userId, Expression<Func<HikeSubmission, T>> selector, CancellationToken ctoken);
    Task<IReadOnlyCollection<T>> GetByStatusAsync<T>(HikeSubmissionStatus? status, Expression<Func<HikeSubmission, T>> selector, CancellationToken ctoken);

    // Conflict on the methods below means the submission is decided, or was changed since it was read.
    Task<RepositoryResult> UpdateDetailsAsync(string identifier, string name, string description, int classification, string parking, string gettingThere, string publicTransport, string accessibilityInfo, string city, DateTime expectedLastUpdatedAt, CancellationToken ctoken);
    Task<RepositoryResult> UpdateGeometryAsync(string identifier, LineString path, decimal lengthKm, double longestGapMetres, CancellationToken ctoken);
    Task<RepositoryResult<string>> DeleteImageAsync(string identifier, string imageIdentifier, CancellationToken ctoken);
    Task<RepositoryResult<IReadOnlyCollection<string>>> RejectAsync(string identifier, string reason, string decidedBy, CancellationToken ctoken);
    Task<RepositoryResult<ApprovedSubmission>> ApproveAsync(string identifier, string decidedBy, IReadOnlyCollection<string> placeholderImagePaths, CancellationToken ctoken);
    Task<RepositoryResult<IReadOnlyCollection<string>>> WithdrawAsync(string identifier, int userId, CancellationToken ctoken);

    Task<IReadOnlyCollection<RoutePath>> GetComparableRoutesAsync(string exceptSubmissionIdentifier, CancellationToken ctoken);
}
