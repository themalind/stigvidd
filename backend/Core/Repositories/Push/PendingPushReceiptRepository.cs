// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Infrastructure.Data;
using Infrastructure.Data.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;

namespace Core.Repositories.Push;

public class PendingPushReceiptRepository : IPendingPushReceiptRepository
{
    private readonly IDbContextFactory<StigViddDbContext> _dbContextFactory;
    private readonly ILogger<PendingPushReceiptRepository> _logger;

    public PendingPushReceiptRepository(IDbContextFactory<StigViddDbContext> dbContextFactory, ILogger<PendingPushReceiptRepository> logger)
    {
        _dbContextFactory = dbContextFactory;
        _logger = logger;
    }

    public async Task<RepositoryResult> AddAsync(IReadOnlyCollection<PushTicket> tickets, DateTime sentAt, CancellationToken ctoken)
    {
        try
        {
            using var context = await _dbContextFactory.CreateDbContextAsync(ctoken);

            context.PendingPushReceipts.AddRange(tickets.Select(t => new PendingPushReceipt
            {
                UserPushTokenId = t.UserPushTokenId,
                TicketId = t.TicketId,
                SentAt = sentAt,
            }));
            await context.SaveChangesAsync(ctoken);

            return RepositoryResult.Success();
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Error saving {Count} push tickets", tickets.Count);
            return RepositoryResult.Error();
        }
    }

    public async Task<RepositoryResult<IReadOnlyList<DuePushReceipt>>> GetDueAsync(DateTime sentBefore, int afterId, int take, CancellationToken ctoken)
    {
        try
        {
            using var context = await _dbContextFactory.CreateDbContextAsync(ctoken);

            var due = await context.PendingPushReceipts
                .Where(r => r.SentAt < sentBefore && r.Id > afterId)
                .OrderBy(r => r.Id)
                .Take(take)
                .Join(context.UserPushTokens, r => r.UserPushTokenId, t => t.Id,
                    (r, t) => new DuePushReceipt(r.Id, r.TicketId, t.ExpoToken, t.UserId))
                .ToListAsync(ctoken);

            return RepositoryResult<IReadOnlyList<DuePushReceipt>>.Success(due);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Error reading due push receipts");
            return RepositoryResult<IReadOnlyList<DuePushReceipt>>.Error();
        }
    }

    public async Task<RepositoryResult<int>> DeleteAsync(IReadOnlyCollection<int> ids, CancellationToken ctoken)
    {
        try
        {
            using var context = await _dbContextFactory.CreateDbContextAsync(ctoken);

            var deleted = await context.PendingPushReceipts
                .Where(r => ids.Contains(r.Id))
                .ExecuteDeleteAsync(ctoken);

            return RepositoryResult<int>.Success(deleted);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Error deleting {Count} read push receipts", ids.Count);
            return RepositoryResult<int>.Error();
        }
    }

    public async Task<RepositoryResult<int>> DeleteSentBeforeAsync(DateTime sentBefore, CancellationToken ctoken)
    {
        try
        {
            using var context = await _dbContextFactory.CreateDbContextAsync(ctoken);

            var deleted = await context.PendingPushReceipts
                .Where(r => r.SentAt < sentBefore)
                .ExecuteDeleteAsync(ctoken);

            return RepositoryResult<int>.Success(deleted);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Error deleting expired push receipts");
            return RepositoryResult<int>.Error();
        }
    }
}
