// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Infrastructure.Data.Entities;
using NetTopologySuite.Geometries;

namespace Core.Interfaces.Repositories.Events;

public interface IEventRepository
{
    // A published trail, or the event's current one even if it has since been unpublished. keep-comment: an edit must not have to drop its trail
    Task<RepositoryResult<TrailAnchor>> GetTrailAnchorAsync(string trailIdentifier, int? currentTrailId, CancellationToken ctoken);
    // NotFound for a hike that is missing or someone else's alike. keep-comment: the answer must not confirm that a hike exists
    Task<RepositoryResult<LineString>> GetOwnHikePathAsync(string hikeIdentifier, int userId, CancellationToken ctoken);
    // Null when the event has no route of its own.
    Task<LineString?> GetRoutePathAsync(int eventId, CancellationToken ctoken);
    Task<int> CountUpcomingAsOrganizerAsync(int userId, DateTime now, CancellationToken ctoken);
    // Read from the action log, so deleting or handing over an event does not lower it. keep-comment: why not count Events
    Task<int> CountCreatedSinceAsync(int userId, DateTime since, CancellationToken ctoken);
    // Returns the identifier. Records EventCreated in the same save and prunes the creator's log rows older than createdLogWindow. keep-comment: the window belongs to EventLimits, not the repository
    Task<string> CreateAsync(Event newEvent, int organizerUserId, TimeSpan createdLogWindow, CancellationToken ctoken);
    // The identifier an earlier attempt with the same key created, or null.
    Task<string?> FindRetriedAsync(Guid clientRequestId, int organizerUserId, CancellationToken ctoken);
    Task<RepositoryResult<EventCard>> GetPublicCardAsync(string identifier, DateTime now, CancellationToken ctoken);
    Task<RepositoryResult<EventDetail>> GetDetailAsync(string identifier, int viewerId, CancellationToken ctoken);

    // Zero for anyone not joined, as on the event's card. keep-comment: matches EventQueries.Card
    Task<int> CountUnreadPostsAsync(int eventId, int viewerId, int[] hiddenUserIds, CancellationToken ctoken);
    Task<IReadOnlyList<EventCard>> GetFeedAsync(EventFeedFilter query, CancellationToken ctoken);
    Task<IReadOnlyList<EventCard>> GetMineAsync(EventMineFilter query, CancellationToken ctoken);
    // Conflict, with nothing saved, when the event is cancelled or apply leaves MaxParticipants below ParticipantCount. keep-comment: guards the service's check cannot hold
    Task<RepositoryResult<EventUpdate>> UpdateAsync(string identifier, int editedByUserId, Action<Event> apply, CancellationToken ctoken);
    Task<RepositoryResult<EventCancellation>> CancelAsync(string identifier, int cancelledByUserId, DateTime now, CancellationToken ctoken);
    Task<RepositoryResult<EventDeletion>> DeleteAsync(string identifier, int deletedByUserId, DateTime now, CancellationToken ctoken);
}
