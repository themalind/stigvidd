// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Infrastructure.Data;
using Infrastructure.Data.Entities;
using Infrastructure.Enums;
using Microsoft.EntityFrameworkCore;
using NetTopologySuite.Geometries;

namespace Core.Repositories.Events;

// Returns the outcomes a caller can act on; any other exception goes on to the caller.
public class EventRepository : IEventRepository
{
    private readonly IDbContextFactory<StigViddDbContext> _contextFactory;

    public EventRepository(IDbContextFactory<StigViddDbContext> contextFactory)
    {
        _contextFactory = contextFactory;
    }

    public async Task<RepositoryResult<TrailAnchor>> GetTrailAnchorAsync(string trailIdentifier, int? currentTrailId, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        var trail = await context.Trails
            .AsNoTracking()
            .Where(t => t.Identifier == trailIdentifier && (t.IsVerified || t.Id == currentTrailId) && t.GeoPath != null)
            .Select(t => new { t.Id, t.GeoPath })
            .FirstOrDefaultAsync(ctoken);

        if (trail?.GeoPath is null || trail.GeoPath.IsEmpty)
            return RepositoryResult<TrailAnchor>.NotFound();

        return RepositoryResult<TrailAnchor>.Success(new TrailAnchor(trail.Id, trail.GeoPath.StartPoint));
    }

    public async Task<RepositoryResult<LineString>> GetOwnHikePathAsync(string hikeIdentifier, int userId, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        var path = await context.Hikes
            .AsNoTracking()
            .Where(h => h.Identifier == hikeIdentifier && h.UserId == userId)
            .Select(h => h.GeoPath)
            .FirstOrDefaultAsync(ctoken);

        return path is null || path.IsEmpty
            ? RepositoryResult<LineString>.NotFound()
            : RepositoryResult<LineString>.Success(path);
    }

    public async Task<LineString?> GetRoutePathAsync(int eventId, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        return await context.EventRoutes
            .AsNoTracking()
            .Where(r => r.EventId == eventId)
            .Select(r => r.Path)
            .FirstOrDefaultAsync(ctoken);
    }

    public async Task<int> CountUpcomingAsOrganizerAsync(int userId, DateTime now, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        return await context.Events
            .Where(e => e.Status == EventStatus.Published && e.PastAfter > now)
            .CountAsync(e => e.Participants.Any(p => p.UserId == userId && p.Role == EventParticipantRole.Organizer), ctoken);
    }

    public async Task<int> CountCreatedSinceAsync(int userId, DateTime since, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        return await UserActionLogs.CountSinceAsync(context, userId, UserAction.EventCreated, since, ctoken);
    }

    public async Task<string> CreateAsync(Event newEvent, int organizerUserId, TimeSpan createdLogWindow, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        newEvent.ParticipantCount = 1;
        newEvent.Participants.Add(new EventParticipant
        {
            UserId = organizerUserId,
            Role = EventParticipantRole.Organizer,
            Status = EventParticipantStatus.Joined,
        });

        context.Events.Add(newEvent);
        await UserActionLogs.RecordAsync(context, organizerUserId, UserAction.EventCreated, DateTime.UtcNow, createdLogWindow, ctoken);

        try
        {
            await context.SaveChangesAsync(ctoken);
        }
        catch (DbUpdateException) when (newEvent.ClientRequestId is not null)
        {
            // keep-comment: the first attempt can still be in flight when the retry arrives
            if (await FindRetriedAsync(newEvent.ClientRequestId.Value, organizerUserId, ctoken) is string winner)
                return winner;

            throw;
        }

        return newEvent.Identifier;
    }

    public async Task<string?> FindRetriedAsync(Guid clientRequestId, int organizerUserId, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        return await context.Events
            .Where(e => e.ClientRequestId == clientRequestId
                && e.Participants.Any(p => p.UserId == organizerUserId && p.Role == EventParticipantRole.Organizer))
            .Select(e => e.Identifier)
            .FirstOrDefaultAsync(ctoken);
    }

    // Only what the feed would show anyone: open, published, visible and upcoming. keep-comment: the share page is anonymous
    public async Task<RepositoryResult<EventCard>> GetPublicCardAsync(string identifier, DateTime now, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        var card = await context.Events
            .AsNoTracking()
            .Where(e => e.Identifier == identifier)
            .Where(EventQueries.PubliclyListed(now))
            .Select(EventQueries.Card(0, []))
            .FirstOrDefaultAsync(ctoken);

        return card is null
            ? RepositoryResult<EventCard>.NotFound()
            : RepositoryResult<EventCard>.Success(card);
    }

    public async Task<RepositoryResult<EventDetail>> GetDetailAsync(string identifier, int viewerId, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        var detail = await context.Events
            .AsNoTracking()
            .Where(e => e.Identifier == identifier)
            .Select(e => new EventDetail(
                e,
                e.Trail == null ? null : e.Trail.Identifier,
                e.Trail == null ? null : e.Trail.Name,
                e.Trail == null ? null : e.Trail.TrailLength,
                e.Route == null ? null : e.Route.LengthMetres,
                e.Image == null ? null : e.Image.ImageUrl,
                e.Image == null ? null : e.Image.ModerationState,
                e.Image == null ? null : e.Image.Identifier,
                e.Participants.Where(p => p.Role == EventParticipantRole.Organizer).Select(p => (int?)p.UserId).FirstOrDefault(),
                e.Participants.Where(p => p.Role == EventParticipantRole.Organizer).Select(p => p.User == null ? null : p.User.NickName).FirstOrDefault(),
                e.Participants.Count(p => p.Status == EventParticipantStatus.Interested),
                e.Participants.Where(p => p.UserId == viewerId).Select(p => (EventParticipantRole?)p.Role).FirstOrDefault(),
                e.Participants.Where(p => p.UserId == viewerId).Select(p => (EventParticipantStatus?)p.Status).FirstOrDefault(),
                e.Invitations.Any(i => i.InvitedUserId == viewerId && i.Status == EventInvitationStatus.Pending)))
            .FirstOrDefaultAsync(ctoken);

        return detail is null
            ? RepositoryResult<EventDetail>.NotFound()
            : RepositoryResult<EventDetail>.Success(detail);
    }

    public async Task<int> CountUnreadPostsAsync(int eventId, int viewerId, int[] hiddenUserIds, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        return await context.EventParticipants
            .AsNoTracking()
            .Where(p => p.EventId == eventId && p.UserId == viewerId && p.Status == EventParticipantStatus.Joined)
            .Select(p => context.EventPosts.Count(post =>
                post.EventId == eventId
                && post.UserId != viewerId
                && (post.UserId == null || !hiddenUserIds.Contains(post.UserId.Value))
                && (p.LastReadPostAt == null || post.CreatedAt > p.LastReadPostAt)))
            .FirstOrDefaultAsync(ctoken);
    }

    public async Task<IReadOnlyList<EventCard>> GetFeedAsync(EventFeedFilter query, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        var now = query.Now;
        var events = context.Events
            .AsNoTracking()
            .Where(EventQueries.PubliclyListed(now))
            .Where(EventQueries.OrganizerNotHidden(query.HiddenUserIds));

        if (query.TrailIdentifier is not null)
        {
            var trailIdentifier = query.TrailIdentifier;
            events = events.Where(e => e.Trail != null && e.Trail.Identifier == trailIdentifier);
        }

        if (query.OrganizerIdentifier is not null)
        {
            var organizerIdentifier = query.OrganizerIdentifier;
            events = events.Where(e => e.Participants.Any(p =>
                p.User != null
                && p.User.Identifier == organizerIdentifier
                && p.Status == EventParticipantStatus.Joined
                && (p.Role == EventParticipantRole.Organizer || p.Role == EventParticipantRole.CoHost)));
        }

        if (query.ExcludeMine)
        {
            var viewerId = query.ViewerId;
            events = events.Where(e => !e.Participants.Any(p => p.UserId == viewerId));
        }

        return await events
            .Matching(query.Search)
            .InOrder(query.Order)
            .Take(query.Limit)
            .Select(EventQueries.Card(query.ViewerId, query.HiddenUserIds))
            .ToListAsync(ctoken);
    }

    public async Task<IReadOnlyList<EventCard>> GetMineAsync(EventMineFilter query, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        var viewerId = query.ViewerId;
        var now = query.Now;
        var events = context.Events
            .AsNoTracking()
            .Where(e => e.Participants.Any(p => p.UserId == viewerId && p.Status != EventParticipantStatus.Removed))
            .Where(EventQueries.OrganizerNotHidden(query.HiddenUserIds));

        events = query.Past
            ? events.Where(e => e.PastAfter <= now)
            : events.Where(e => e.PastAfter > now);

        return await events
            .Matching(query.Search)
            .InOrder(query.Order)
            .Take(query.Limit)
            .Select(EventQueries.Card(query.ViewerId, query.HiddenUserIds))
            .ToListAsync(ctoken);
    }

    public async Task<RepositoryResult<EventUpdate>> UpdateAsync(string identifier, int editedByUserId, Action<Event> apply, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);
        await using var transaction = await context.Database.BeginTransactionAsync(ctoken);

        var eventId = await IdOfAsync(context, identifier, ctoken);

        if (eventId is null)
            return RepositoryResult<EventUpdate>.NotFound();

        await EventCounts.LockAsync(context, eventId.Value, ctoken);

        var existing = await context.Events
            .Include(e => e.Route)
            .FirstOrDefaultAsync(e => e.Id == eventId.Value, ctoken);

        if (existing is null)
            return RepositoryResult<EventUpdate>.NotFound();

        if (existing.Status == EventStatus.Cancelled)
            return RepositoryResult<EventUpdate>.Conflict();

        apply(existing);

        // Read under the row lock, so no join can land between this check and the save. keep-comment: the race this closes
        if (existing.MaxParticipants < existing.ParticipantCount)
            return RepositoryResult<EventUpdate>.Conflict();

        existing.LastUpdatedAt = DateTime.UtcNow;
        await context.SaveChangesAsync(ctoken);
        var notify = await EventAudience.ToNotifyAsync(context, existing.Id, editedByUserId, ctoken);
        await transaction.CommitAsync(ctoken);

        return RepositoryResult<EventUpdate>.Success(new EventUpdate(notify));
    }

    public async Task<RepositoryResult<EventCancellation>> CancelAsync(string identifier, int cancelledByUserId, DateTime now, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);
        await using var transaction = await context.Database.BeginTransactionAsync(ctoken);

        var eventId = await IdOfAsync(context, identifier, ctoken);

        if (eventId is null)
            return RepositoryResult<EventCancellation>.NotFound();

        // Locked before the participants are read, so a join committing meanwhile still hears of the cancel. keep-comment: the race the lock closes
        await EventCounts.LockAsync(context, eventId.Value, ctoken);

        var existing = await context.Events
            .Include(e => e.Invitations)
            .Include(e => e.Participants)
            .FirstOrDefaultAsync(e => e.Id == eventId.Value, ctoken);

        if (existing is null)
            return RepositoryResult<EventCancellation>.NotFound();

        if (existing.Status == EventStatus.Cancelled)
            return RepositoryResult<EventCancellation>.Conflict();

        existing.Status = EventStatus.Cancelled;
        existing.CancelledAt = now;
        existing.LastUpdatedAt = now;
        context.EventInvitations.RemoveRange(existing.Invitations);

        var notify = EventAudience.ToNotify(existing.Participants, cancelledByUserId);

        await context.SaveChangesAsync(ctoken);
        await transaction.CommitAsync(ctoken);

        return RepositoryResult<EventCancellation>.Success(new EventCancellation(existing.Title, existing.StartsAt, notify));
    }

    public async Task<RepositoryResult<EventDeletion>> DeleteAsync(string identifier, int deletedByUserId, DateTime now, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);
        await using var transaction = await context.Database.BeginTransactionAsync(ctoken);

        var eventId = await IdOfAsync(context, identifier, ctoken);

        if (eventId is null)
            return RepositoryResult<EventDeletion>.NotFound();

        // Locked before the participants are read, so a join committing meanwhile still hears of the delete. keep-comment: the race the lock closes
        await EventCounts.LockAsync(context, eventId.Value, ctoken);

        var deleted = await EventRemoval.RemoveAsync(context, e => e.Id == eventId.Value, deletedByUserId, now, ctoken);

        if (deleted is null)
            return RepositoryResult<EventDeletion>.NotFound();

        await context.SaveChangesAsync(ctoken);

        if (deleted.ImageUrl is not null && await ImageReferences.IsReferencedAsync(context, deleted.ImageUrl, ctoken))
            deleted = deleted with { ImageUrl = null };

        // keep-comment: not cancellable, the caller deletes the cover only when this returns
        await transaction.CommitAsync(CancellationToken.None);

        return RepositoryResult<EventDeletion>.Success(deleted);
    }

    private static Task<int?> IdOfAsync(StigViddDbContext context, string identifier, CancellationToken ctoken)
    {
        return context.Events
            .Where(e => e.Identifier == identifier)
            .Select(e => (int?)e.Id)
            .FirstOrDefaultAsync(ctoken);
    }
}
