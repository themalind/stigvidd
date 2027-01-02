// SPDX-FileCopyrightText: 2027 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Infrastructure.Data;
using Infrastructure.Data.Entities;
using Infrastructure.Enums;
using Microsoft.EntityFrameworkCore;
using NetTopologySuite.Geometries;

namespace Core.Repositories.Achievements;

public class SharedWalkRepository : ISharedWalkRepository
{
    private readonly IDbContextFactory<StigViddDbContext> _contextFactory;

    public SharedWalkRepository(IDbContextFactory<StigViddDbContext> contextFactory)
    {
        _contextFactory = contextFactory;
    }

    public async Task<RepositoryResult<SharedHikeRoute>> GetSharedHikeAsync(int userId, string hikeIdentifier, int[] hiddenUserIds, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        var hike = await context.HikeShares
            .AsNoTracking()
            .Where(s => s.SharedWithId == userId && s.Status == HikeShareStatus.Accepted)
            .Where(HikeShareQueries.NotFromHiddenUser(hiddenUserIds))
            .Select(s => s.Hike!)
            .Where(h => h.Identifier == hikeIdentifier && h.UserId != userId)
            .Select(h => new SharedHikeRoute(h.Id, h.GeoPath))
            .FirstOrDefaultAsync(ctoken);

        return hike is null ? RepositoryResult<SharedHikeRoute>.NotFound() : RepositoryResult<SharedHikeRoute>.Success(hike);
    }

    public async Task<SharedWalkLap> GetLapAsync(int userId, int sharedHikeId, int? walkedHikeId, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        var walks = context.SharedWalks.AsNoTracking().Where(w => w.UserId == userId && w.SharedHikeId == sharedHikeId);
        var covered = await walks.Where(w => w.Covered != null).Select(w => w.Covered!).ToListAsync(ctoken);
        var timesCompleted = await walks.CountAsync(w => w.Completed, ctoken);
        var hikeCounted = walkedHikeId is int counted && await walks.AnyAsync(w => w.WalkedHikeId == counted, ctoken);

        return new SharedWalkLap(covered, timesCompleted, hikeCounted);
    }

    public async Task AddAsync(SharedWalk walk, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);
        await using var transaction = await context.Database.BeginTransactionAsync(ctoken);

        if (!await AchievementData.LockEnabledAsync(context, walk.UserId, ctoken))
        {
            return;
        }

        if (walk.Completed)
        {
            await context.SharedWalks
                .Where(w => w.UserId == walk.UserId && w.SharedHikeId == walk.SharedHikeId)
                .ExecuteUpdateAsync(s => s.SetProperty(w => w.Covered, (MultiLineString?)null), ctoken);
        }

        context.SharedWalks.Add(walk);

        try
        {
            await context.SaveChangesAsync(ctoken);
        }
        catch (DbUpdateException ex) when (UniqueViolation.Is(ex))
        {
            return;
        }

        await transaction.CommitAsync(ctoken);
    }
}
