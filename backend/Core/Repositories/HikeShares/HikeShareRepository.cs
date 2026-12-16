// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Infrastructure.Data;
using Infrastructure.Data.Entities;
using Infrastructure.Enums;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;

namespace Core.Repositories.HikeShares;

public class HikeShareRepository : RepositoryBase, IHikeShareRepository
{
    private readonly ILogger<HikeShareRepository> _logger;

    public HikeShareRepository(IDbContextFactory<StigViddDbContext> dbContext, ILogger<HikeShareRepository> logger)
        : base(dbContext, logger)
    {
        _logger = logger;
    }

    public Task<RepositoryResult<int>> GetHikeShareCountAsync(string identifier, string hikeIdentifier, CancellationToken ctoken)
    {
        return QueryAsync(async context =>
        {
            var count = await context.HikeShares
                .Include(hs => hs.Hike)
                .Where(hs => hs.Hike!.Identifier == hikeIdentifier && hs.Hike.CreatedBy == identifier)
                .CountAsync(ctoken);

            return RepositoryResult<int>.Success(count);
        }, ctoken);
    }

    public Task<RepositoryResult<IReadOnlyCollection<SentHikeShare>>> GetHikesSharedByUserAsync(int senderId, CancellationToken ctoken)
    {
        return QueryAsync(async context =>
        {
            var sent = context.HikeShares.Where(hs => hs.SharedById == senderId);

            var hikes = await context.Hikes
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

            return RepositoryResult<IReadOnlyCollection<SentHikeShare>>.Success(hikes);
        }, ctoken);
    }

    public Task<RepositoryResult<bool>> IsAlreadySharedAsync(int hikeId, int sharedWithId, CancellationToken ctoken)
    {
        return QueryAsync(async context =>
        {
            var exists = await context.HikeShares
                .AnyAsync(hs => hs.HikeId == hikeId && hs.SharedWithId == sharedWithId, ctoken);
            return RepositoryResult<bool>.Success(exists);
        }, ctoken);
    }

    public Task<RepositoryResult> ShareHikesAsync(IReadOnlyCollection<HikeShare> hikeShares, CancellationToken ctoken)
    {
        return QueryAsync(async context =>
        {
            var inserted = await HikeShareInsert.InsertSkippingExistingAsync(context, hikeShares, ctoken);

            if (inserted < hikeShares.Count)
                _logger.LogInformation(
                    "HikeShareRepository: ShareHikesAsync -> A concurrent share already inserted {Skipped} of {Count} rows for hike {HikeId}.",
                    hikeShares.Count - inserted, hikeShares.Count, hikeShares.FirstOrDefault()?.HikeId);

            return RepositoryResult.Success();
        }, ctoken);
    }
}
