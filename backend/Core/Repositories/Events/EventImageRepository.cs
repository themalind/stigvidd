// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Infrastructure.Data;
using Infrastructure.Data.Entities;
using Microsoft.EntityFrameworkCore;

namespace Core.Repositories.Events;

// Returns the outcomes a caller can act on; any other exception goes on to the caller.
public class EventImageRepository : IEventImageRepository
{
    private readonly IDbContextFactory<StigViddDbContext> _contextFactory;

    public EventImageRepository(IDbContextFactory<StigViddDbContext> contextFactory)
    {
        _contextFactory = contextFactory;
    }

    // A new row rather than a new path, so a pending report on the old image is not carried over to this one. keep-comment: the report names the row
    public async Task<RepositoryResult<ReplacedEventImage>> ReplaceAsync(int eventId, string imageUrl, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);
        await using var transaction = await context.Database.BeginTransactionAsync(ctoken);

        // Serialises two uploads to the same event, which would otherwise both pass the one-image-per-event check. keep-comment: the unique index on EventId
        await EventCounts.LockAsync(context, eventId, ctoken);

        if (!await context.Events.AnyAsync(e => e.Id == eventId, ctoken))
            return RepositoryResult<ReplacedEventImage>.NotFound();

        var removed = await RemoveExistingAsync(context, eventId, ctoken);

        var image = new EventImage { EventId = eventId, ImageUrl = imageUrl };
        context.EventImages.Add(image);
        await context.SaveChangesAsync(ctoken);

        // keep-comment: not cancellable, the caller deletes files by whether this threw
        await transaction.CommitAsync(CancellationToken.None);

        return RepositoryResult<ReplacedEventImage>.Success(new ReplacedEventImage(image.Identifier, removed));
    }

    public async Task<string?> DeleteAsync(int eventId, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);
        await using var transaction = await context.Database.BeginTransactionAsync(ctoken);

        await EventCounts.LockAsync(context, eventId, ctoken);

        var removed = await RemoveExistingAsync(context, eventId, ctoken);

        // keep-comment: not cancellable, the caller deletes the file only when this returns
        await transaction.CommitAsync(CancellationToken.None);

        return removed;
    }

    // Saved before it returns, so the reference check no longer sees this row. keep-comment: and the unique index on EventId frees up for an insert
    private static async Task<string?> RemoveExistingAsync(StigViddDbContext context, int eventId, CancellationToken ctoken)
    {
        var existing = await context.EventImages.FirstOrDefaultAsync(i => i.EventId == eventId, ctoken);

        if (existing is null)
            return null;

        context.EventImages.Remove(existing);
        await context.SaveChangesAsync(ctoken);

        return await ImageReferences.IsReferencedAsync(context, existing.ImageUrl, ctoken) ? null : existing.ImageUrl;
    }
}
