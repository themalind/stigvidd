// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Infrastructure.Data;
using Infrastructure.Data.Entities;
using Microsoft.EntityFrameworkCore;

namespace Core.Repositories.Push;

// Any exception goes on to the caller.
public class PendingPushReceiptRepository : IPendingPushReceiptRepository
{
    private readonly IDbContextFactory<StigViddDbContext> _contextFactory;

    public PendingPushReceiptRepository(IDbContextFactory<StigViddDbContext> contextFactory)
    {
        _contextFactory = contextFactory;
    }

    public async Task AddAsync(IReadOnlyCollection<PushTicket> tickets, DateTime sentAt, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        context.PendingPushReceipts.AddRange(tickets.Select(t => new PendingPushReceipt
        {
            UserPushTokenId = t.UserPushTokenId,
            TicketId = t.TicketId,
            SentAt = sentAt,
        }));
        await context.SaveChangesAsync(ctoken);
    }

    public async Task<IReadOnlyList<DuePushReceipt>> GetDueAsync(DateTime sentBefore, int afterId, int take, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        return await context.PendingPushReceipts
            .Where(r => r.SentAt < sentBefore && r.Id > afterId)
            .OrderBy(r => r.Id)
            .Take(take)
            .Join(context.UserPushTokens, r => r.UserPushTokenId, t => t.Id,
                (r, t) => new DuePushReceipt(r.Id, r.TicketId, t.ExpoToken, t.UserId))
            .ToListAsync(ctoken);
    }

    public async Task<int> DeleteAsync(IReadOnlyCollection<int> ids, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        return await context.PendingPushReceipts
            .Where(r => ids.Contains(r.Id))
            .ExecuteDeleteAsync(ctoken);
    }

    public async Task<int> DeleteSentBeforeAsync(DateTime sentBefore, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        return await context.PendingPushReceipts
            .Where(r => r.SentAt < sentBefore)
            .ExecuteDeleteAsync(ctoken);
    }
}
