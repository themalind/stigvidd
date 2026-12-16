// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

namespace Core.Interfaces.Repositories.Push;

public interface IPendingPushReceiptRepository
{
    Task AddAsync(IReadOnlyCollection<PushTicket> tickets, DateTime sentAt, CancellationToken ctoken);
    Task<IReadOnlyList<DuePushReceipt>> GetDueAsync(DateTime sentBefore, int afterId, int take, CancellationToken ctoken);
    Task<int> DeleteAsync(IReadOnlyCollection<int> ids, CancellationToken ctoken);
    Task<int> DeleteSentBeforeAsync(DateTime sentBefore, CancellationToken ctoken);
}
