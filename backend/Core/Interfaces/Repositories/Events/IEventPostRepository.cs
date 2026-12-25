// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

namespace Core.Interfaces.Repositories.Events;

public interface IEventPostRepository
{
    Task<EventBoardPage> GetBoardAsync(int eventId, int viewerId, int[] hiddenUserIds, EventPageKey? before, int limit, bool includePinned, CancellationToken ctoken);

    // NotFound means the author is no longer a joined participant. NotifyUserIds are those due a push; their LastPostPushAt is already moved in the same save, and a retried post gets none. keep-comment: the throttle is written with the post
    Task<RepositoryResult<CreatedEventPost>> CreateAsync(int eventId, int authorId, string body, Guid? clientRequestId, DateTime now, TimeSpan pushThrottle, CancellationToken ctoken);

    // A post hidden by a report is NotFound, as for its author. keep-comment: the Moderation filter applies
    Task<RepositoryResult<EventPostTarget>> FindAsync(string postIdentifier, CancellationToken ctoken);

    Task<RepositoryResult<EventPostRow>> UpdateAsync(int postId, string body, DateTime now, CancellationToken ctoken);
    // Does nothing when the post is already gone.
    Task DeleteAsync(int postId, CancellationToken ctoken);
    Task<RepositoryResult> SetPinnedAsync(int postId, bool pinned, CancellationToken ctoken);

    // NotFound means the caller is not a joined participant. keep-comment: an earlier time leaves the marker where it is
    Task<RepositoryResult> MarkReadAsync(int eventId, int userId, DateTime readUpTo, CancellationToken ctoken);
}
