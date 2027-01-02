// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Infrastructure.Data;
using Infrastructure.Data.Entities;
using Infrastructure.Enums;
using Microsoft.EntityFrameworkCore;
using System.Linq.Expressions;

namespace Core.Repositories.Friends;

// Returns the outcomes a caller can act on; any other exception goes on to the caller.
public class FriendRepository : IFriendRepository
{
    private readonly IDbContextFactory<StigViddDbContext> _contextFactory;

    public FriendRepository(IDbContextFactory<StigViddDbContext> contextFactory)
    {
        _contextFactory = contextFactory;
    }

    public async Task<bool> FriendshipExistsAsync(int userId, int otherUserId, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        return await context.FriendRequests
            .AnyAsync(fr => ((fr.RequesterId == userId && fr.ReceiverId == otherUserId) ||
             (fr.RequesterId == otherUserId && fr.ReceiverId == userId)) &&
             fr.Status == FriendRequestStatus.Accepted, ctoken);
    }

    public async Task<IReadOnlyList<T>> GetFriendsAsync<T>(int userId, int[] hiddenUserIds, Expression<Func<User, T>> selector, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        var query = FriendsOf(context, userId)
            .Where(u => !hiddenUserIds.Contains(u.Id));

        var ordered = SwedishCollation.For(context) is { } collation
            ? query.OrderBy(u => EF.Functions.Collate(u.NickName, collation))
            : query.OrderBy(u => u.NickName);

        return await ordered
            .Select(selector)
            .ToListAsync(ctoken);
    }

    public async Task<IReadOnlyList<T>> GetIncomingRequestsAsync<T>(int userId, int[] hiddenUserIds, Expression<Func<FriendRequest, T>> selector, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        return await context.FriendRequests
            .AsNoTracking()
            .Where(fr => fr.ReceiverId == userId && fr.Status == FriendRequestStatus.Pending)
            .Where(fr => !hiddenUserIds.Contains(fr.RequesterId))
            .OrderByDescending(fr => fr.CreatedAt)
            .Select(selector)
            .ToListAsync(ctoken);
    }

    public async Task<IReadOnlyList<T>> GetOutgoingRequestsAsync<T>(int userId, int[] hiddenUserIds, Expression<Func<FriendRequest, T>> selector, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        return await context.FriendRequests
            .AsNoTracking()
            .Where(fr => fr.RequesterId == userId && fr.Status == FriendRequestStatus.Pending)
            .Where(fr => !hiddenUserIds.Contains(fr.ReceiverId))
            .Select(selector)
            .ToListAsync(ctoken);
    }

    public async Task<RepositoryResult> RemoveFriendShipOrFriendRequestAsync(int userId, int otherUserId, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        var friendRequest = await context.FriendRequests
            .FirstOrDefaultAsync(fr => (fr.RequesterId == userId && fr.ReceiverId == otherUserId) ||
                                        (fr.RequesterId == otherUserId && fr.ReceiverId == userId), ctoken);

        if (friendRequest == null)
            return RepositoryResult.NotFound();

        context.FriendRequests.Remove(friendRequest);
        context.FriendNotes.RemoveRange(context.FriendNotes.Where(fn =>
            (fn.OwnerUserId == userId && fn.FriendUserId == otherUserId) ||
            (fn.OwnerUserId == otherUserId && fn.FriendUserId == userId)));
        await context.SaveChangesAsync(ctoken);

        return RepositoryResult.Success();
    }

    public async Task<RepositoryResult> AcceptRequestAsync(int requesterId, int receiverId, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        var friendRequest = await context.FriendRequests
            .FirstOrDefaultAsync(fr => fr.RequesterId == requesterId && fr.ReceiverId == receiverId && fr.Status == FriendRequestStatus.Pending, ctoken);

        if (friendRequest == null)
            return RepositoryResult.NotFound();

        friendRequest.Status = FriendRequestStatus.Accepted;
        friendRequest.AcceptedAt = DateTime.UtcNow;
        await context.SaveChangesAsync(ctoken);

        return RepositoryResult.Success();
    }

    public async Task<RepositoryResult> SendRequestAsync(int requesterId, int receiverId, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        var existingRequest = await context.FriendRequests
            .AnyAsync(fr =>
                ((fr.RequesterId == requesterId && fr.ReceiverId == receiverId) ||
                 (fr.RequesterId == receiverId && fr.ReceiverId == requesterId)) &&
                (fr.Status == FriendRequestStatus.Pending || fr.Status == FriendRequestStatus.Accepted), ctoken);

        if (existingRequest)
            return RepositoryResult.Conflict();

        context.FriendRequests.Add(new FriendRequest
        {
            RequesterId = requesterId,
            ReceiverId = receiverId,
            Status = FriendRequestStatus.Pending
        });

        try
        {
            await context.SaveChangesAsync(ctoken);
        }
        catch (DbUpdateException ex) when (UniqueViolation.Is(ex))
        {
            return RepositoryResult.Conflict();
        }

        return RepositoryResult.Success();
    }

    public async Task SetNoteAsync(int ownerUserId, int friendUserId, string? text, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        var note = await context.FriendNotes
            .FirstOrDefaultAsync(fn => fn.OwnerUserId == ownerUserId && fn.FriendUserId == friendUserId, ctoken);

        if (string.IsNullOrWhiteSpace(text))
        {
            if (note != null)
                context.FriendNotes.Remove(note);
        }
        else if (note == null)
        {
            context.FriendNotes.Add(new FriendNote { OwnerUserId = ownerUserId, FriendUserId = friendUserId, Text = text });
        }
        else
        {
            note.Text = text;
            note.LastUpdatedAt = DateTime.UtcNow;
        }

        await context.SaveChangesAsync(ctoken);
    }

    public async Task<IReadOnlyDictionary<string, DateTime>> GetFriendsSinceByIdentifierAsync(int userId, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        var since = await context.FriendRequests
            .AsNoTracking()
            .Where(fr => fr.Status == FriendRequestStatus.Accepted && (fr.RequesterId == userId || fr.ReceiverId == userId))
            .Join(context.Users, fr => fr.RequesterId == userId ? fr.ReceiverId : fr.RequesterId, u => u.Id, (fr, u) => new { u.Identifier, Since = fr.AcceptedAt ?? fr.CreatedAt })
            .ToListAsync(ctoken);

        return since.GroupBy(f => f.Identifier).ToDictionary(g => g.Key, g => g.Min(f => f.Since));
    }

    public async Task<IReadOnlyDictionary<string, string>> GetNotesByFriendIdentifierAsync(int ownerUserId, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        return await context.FriendNotes
            .AsNoTracking()
            .Where(fn => fn.OwnerUserId == ownerUserId)
            .Join(context.Users, fn => fn.FriendUserId, u => u.Id, (fn, u) => new { u.Identifier, fn.Text })
            .ToDictionaryAsync(n => n.Identifier, n => n.Text, ctoken);
    }

    public async Task<IReadOnlyDictionary<string, FriendTitle>> GetTitlesByFriendIdentifierAsync(int userId, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        var showing = context.UserAchievementSettings.Where(s => s.Enabled && s.ShowTitleToFriends);

        var shown = await FriendsOf(context, userId)
            .Where(friend => showing.Any(s => s.UserId == userId) && !friend.Bans.Any(b => b.LiftedAt == null))
            .Join(showing, friend => friend.Id, s => s.UserId, (friend, s) => new
            {
                friend.Identifier,
                s.SelectedTitleKey,
                AreaName = context.CityAreas
                    .Where(a => s.SelectedTitleKey == AchievementCatalog.AreaKeyPrefix + a.Id.ToString())
                    .Select(a => a.Name)
                    .FirstOrDefault(),
            })
            .ToListAsync(ctoken);

        var titles = new Dictionary<string, FriendTitle>();
        foreach (var friend in shown)
        {
            // keep-comment: the title of a removed area has no name to show
            if (friend.SelectedTitleKey is { } key
                && (friend.AreaName is not null || !key.StartsWith(AchievementCatalog.AreaKeyPrefix, StringComparison.Ordinal)))
            {
                titles[friend.Identifier] = new FriendTitle(key, friend.AreaName);
            }
        }

        return titles;
    }

    private static IQueryable<User> FriendsOf(StigViddDbContext context, int userId)
    {
        return context.Users
            .AsNoTracking()
            .Where(u => context.FriendRequests.Any(fr =>
                fr.Status == FriendRequestStatus.Accepted &&
                ((fr.RequesterId == userId && fr.ReceiverId == u.Id) ||
                (fr.ReceiverId == userId && fr.RequesterId == u.Id))));
    }
}
