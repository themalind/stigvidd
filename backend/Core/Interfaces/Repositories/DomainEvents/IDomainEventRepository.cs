// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Infrastructure.Data.Entities;

namespace Core.Interfaces.Repositories.DomainEvents;

public interface IDomainEventRepository
{
    Task AddAsync(DomainEventRecord record, CancellationToken ctoken);
    Task<bool> HasUnsettledAsync(string entityKey, CancellationToken ctoken);
    Task<DomainEventBatch> ClaimDueAsync(int batchSize, CancellationToken ctoken);
    Task<RepositoryResult> MarkHandledAsync(int id, IReadOnlyList<string> completedHandlers, CancellationToken ctoken);
    Task<RepositoryResult<DomainEventRecord>> MarkFailedAsync(int id, string error, IReadOnlyList<string> completedHandlers, bool permanent, int maxAttempts, CancellationToken ctoken);
    Task<int> ResetInterruptedAsync(int maxAttempts, CancellationToken ctoken);
    Task<int> PurgeSettledBeforeAsync(DateTime cutoffUtc, CancellationToken ctoken);
}
