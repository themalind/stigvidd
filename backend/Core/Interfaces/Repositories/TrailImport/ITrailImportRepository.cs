// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Core.TrailImport.Apply;
using Core.TrailImport.Matching;
using Core.TrailImport.Review;
using Infrastructure.Data.Entities;
using Infrastructure.Enums;
using System.Linq.Expressions;

namespace Core.Interfaces.Repositories.TrailImport;

public interface ITrailImportRepository
{
    Task<RepositoryResult<TrailImportSession>> GetSessionAsync(int sessionId, CancellationToken ctoken);
    Task UpdateSessionAsync(TrailImportSession session, CancellationToken ctoken);
    Task<IReadOnlyCollection<TrailGeometry>> GetTrailGeometriesAsync(CancellationToken ctoken);
    Task<IReadOnlyCollection<string>> GetExcludedFingerprintsAsync(string source, CancellationToken ctoken);
    Task ReplaceProposalsAsync(int sessionId, IReadOnlyCollection<TrailImportProposal> proposals, CancellationToken ctoken);
    Task<int> FailInterruptedSessionsAsync(string message, CancellationToken ctoken);

    Task AddSessionAsync(TrailImportSession session, CancellationToken ctoken);
    Task<IReadOnlyCollection<TrailImportSession>> GetSessionsAsync(CancellationToken ctoken);
    Task<IReadOnlyCollection<TrailImportSession>> GetSessionsByFileHashAsync(string source, string fileHash, CancellationToken ctoken);
    Task<RepositoryResult> DeleteSessionAsync(int sessionId, CancellationToken ctoken);

    Task<ApplyPlan> GetApplyPlanAsync(int sessionId, string source, CancellationToken ctoken);
    Task<ApplyInput> GetApplyInputAsync(int sessionId, string source, CancellationToken ctoken);
    Task<int> GetDiscardableDecisionCountAsync(int sessionId, string source, CancellationToken ctoken);
    Task<RepositoryResult<IReadOnlyDictionary<int, int>>> ApplySessionAsync(
        int sessionId, ApplyWriteSet writes, string report, CancellationToken ctoken);
    Task<ProposalCounts> GetProposalCountsAsync(int sessionId, CancellationToken ctoken);
    Task<PagedResult<ProposalSummary>> GetProposalsAsync(
        int sessionId, MatchConfidence? confidence, ProposalDecision? decision, int page, int pageSize, CancellationToken ctoken);
    Task<RepositoryResult<TrailImportProposal>> GetProposalAsync(int sessionId, int proposalId, CancellationToken ctoken);

    Task<RepositoryResult<TrailForReview>> GetTrailForReviewAsync(int trailId, CancellationToken ctoken);
    Task<IReadOnlyList<T>> GetSiblingsOnTrailAsync<T>(
        int sessionId, int proposalId, int trailId,
        Expression<Func<TrailImportProposal, T>> selector, CancellationToken ctoken);
    Task<RepositoryResult<int>> GetTrailIdByIdentifierAsync(string identifier, CancellationToken ctoken);
    Task<ProposalIdCheck> CheckProposalsAsync(int sessionId, IReadOnlyCollection<int> proposalIds, CancellationToken ctoken);
    Task<int> SetDecisionAsync(
        int sessionId, IReadOnlyCollection<int> proposalIds, ProposalDecision decision,
        int? decidedTrailId, TrailSourceLinkRole role, string? note, ProposalOverrides? overrides,
        string decidedBy, CancellationToken ctoken);
}
