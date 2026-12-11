// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

namespace Core.Interfaces.Repositories.Push;

public interface IPendingPushReceiptRepository
{
    Task<RepositoryResult> AddAsync(IReadOnlyCollection<PushTicket> tickets, DateTime sentAt, CancellationToken ctoken);
    Task<RepositoryResult<IReadOnlyList<DuePushReceipt>>> GetDueAsync(DateTime sentBefore, int afterId, int take, CancellationToken ctoken);
    Task<RepositoryResult<int>> DeleteAsync(IReadOnlyCollection<int> ids, CancellationToken ctoken);
    Task<RepositoryResult<int>> DeleteSentBeforeAsync(DateTime sentBefore, CancellationToken ctoken);
}
