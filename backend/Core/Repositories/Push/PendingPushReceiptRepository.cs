// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Infrastructure.Data;
using Infrastructure.Data.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;

namespace Core.Repositories.Push;

public class PendingPushReceiptRepository : RepositoryBase, IPendingPushReceiptRepository
{
    public PendingPushReceiptRepository(IDbContextFactory<StigViddDbContext> dbContextFactory, ILogger<PendingPushReceiptRepository> logger)
        : base(dbContextFactory, logger)
    {
    }

    public Task<RepositoryResult> AddAsync(IReadOnlyCollection<PushTicket> tickets, DateTime sentAt, CancellationToken ctoken)
    {
        return QueryAsync(async context =>
        {
            context.PendingPushReceipts.AddRange(tickets.Select(t => new PendingPushReceipt
            {
                UserPushTokenId = t.UserPushTokenId,
                TicketId = t.TicketId,
                SentAt = sentAt,
            }));
            await context.SaveChangesAsync(ctoken);

            return RepositoryResult.Success();
        }, ctoken);
    }

    public Task<RepositoryResult<IReadOnlyList<DuePushReceipt>>> GetDueAsync(DateTime sentBefore, int afterId, int take, CancellationToken ctoken)
    {
        return QueryAsync(async context =>
        {
            var due = await context.PendingPushReceipts
                .Where(r => r.SentAt < sentBefore && r.Id > afterId)
                .OrderBy(r => r.Id)
                .Take(take)
                .Join(context.UserPushTokens, r => r.UserPushTokenId, t => t.Id,
                    (r, t) => new DuePushReceipt(r.Id, r.TicketId, t.ExpoToken, t.UserId))
                .ToListAsync(ctoken);

            return RepositoryResult<IReadOnlyList<DuePushReceipt>>.Success(due);
        }, ctoken);
    }

    public Task<RepositoryResult<int>> DeleteAsync(IReadOnlyCollection<int> ids, CancellationToken ctoken)
    {
        return QueryAsync(async context =>
        {
            var deleted = await context.PendingPushReceipts
                .Where(r => ids.Contains(r.Id))
                .ExecuteDeleteAsync(ctoken);

            return RepositoryResult<int>.Success(deleted);
        }, ctoken);
    }

    public Task<RepositoryResult<int>> DeleteSentBeforeAsync(DateTime sentBefore, CancellationToken ctoken)
    {
        return QueryAsync(async context =>
        {
            var deleted = await context.PendingPushReceipts
                .Where(r => r.SentAt < sentBefore)
                .ExecuteDeleteAsync(ctoken);

            return RepositoryResult<int>.Success(deleted);
        }, ctoken);
    }
}
