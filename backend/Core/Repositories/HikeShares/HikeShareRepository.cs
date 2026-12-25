// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Infrastructure.Data;
using Infrastructure.Data.Entities;
using Infrastructure.Enums;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;

namespace Core.Repositories.HikeShares;

// Any exception goes on to the caller.
public class HikeShareRepository : IHikeShareRepository
{
    private readonly IDbContextFactory<StigViddDbContext> _contextFactory;
    private readonly ILogger<HikeShareRepository> _logger;

    public HikeShareRepository(IDbContextFactory<StigViddDbContext> contextFactory, ILogger<HikeShareRepository> logger)
    {
        _contextFactory = contextFactory;
        _logger = logger;
    }

    public async Task<int> GetHikeShareCountAsync(string identifier, string hikeIdentifier, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        return await context.HikeShares
            .CountAsync(hs => hs.Hike!.Identifier == hikeIdentifier && hs.Hike.CreatedBy == identifier, ctoken);
    }

    public async Task<IReadOnlyCollection<SentHikeShare>> GetHikesSharedByUserAsync(int senderId, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        var sent = context.HikeShares.Where(hs => hs.SharedById == senderId);

        return await context.Hikes
            .AsNoTracking()
            .Where(h => sent.Any(hs => hs.HikeId == h.Id))
            .Select(h => new SentHikeShare
            {
                HikeIdentifier = h.Identifier,
                HikeName = h.Name,
                HikeLength = h.HikeLength,
                Duration = h.Duration,
                GeoPath = h.GeoPath,
                IsOwnHike = h.UserId == senderId,
                ImageUrl = context.HikeImages
                    .Where(i => i.HikeId == h.Id && i.ModerationState == ModerationState.Visible)
                    .OrderBy(i => i.CreatedAt)
                    .Select(i => i.ImageUrl)
                    .FirstOrDefault(),
                Recipients = sent
                    .Where(hs => hs.HikeId == h.Id)
                    .Join(context.Users, hs => hs.SharedWithId, u => u.Id, (hs, u) => new SentHikeShareRecipient
                    {
                        Identifier = u.Identifier,
                        NickName = u.NickName,
                        SharedAt = hs.CreatedAt,
                    })
                    .ToList(),
            })
            .ToListAsync(ctoken);
    }

    public async Task<bool> IsAlreadySharedAsync(int hikeId, int sharedWithId, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        return await context.HikeShares
            .AnyAsync(hs => hs.HikeId == hikeId && hs.SharedWithId == sharedWithId, ctoken);
    }

    public async Task ShareHikesAsync(IReadOnlyCollection<HikeShare> hikeShares, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        var inserted = await HikeShareInsert.InsertSkippingExistingAsync(context, hikeShares, ctoken);

        if (inserted < hikeShares.Count)
            _logger.LogInformation(
                "HikeShareRepository: ShareHikesAsync -> A concurrent share already inserted {Skipped} of {Count} rows for hike {HikeId}.",
                hikeShares.Count - inserted, hikeShares.Count, hikeShares.FirstOrDefault()?.HikeId);
    }
}
