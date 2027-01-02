// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Infrastructure.Data;
using Infrastructure.Data.Entities;
using Infrastructure.Enums;
using Microsoft.EntityFrameworkCore;

namespace Core.Repositories.Achievements;

public class UserAchievementRepository : IUserAchievementRepository
{
    private readonly IDbContextFactory<StigViddDbContext> _contextFactory;

    public UserAchievementRepository(IDbContextFactory<StigViddDbContext> contextFactory)
    {
        _contextFactory = contextFactory;
    }

    public async Task<AchievementFacts> GetFactsAsync(int userId, int[] hiddenUserIds, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        var hikes = await context.HikeMetrics
            .AsNoTracking()
            .Where(m => m.Hike != null && m.Hike.UserId == userId)
            .OrderBy(m => m.HikeId)
            .Select(m => new AchievementHikeFact(m.CountedKm, m.StartedAt, m.EndedAt, m.UtcOffsetMinutes, m.Hike!.CreatedAt, m.LocalDate))
            .ToListAsync(ctoken);

        var completedTrails = await context.CompletedTrails
            .AsNoTracking()
            .Where(c => c.UserId == userId)
            .OrderBy(c => c.Id)
            .Select(c => new CompletedTrailFact(c.TrailId, c.LocalDate, c.SingleHike, c.TrailLengthKm, (Classification)c.Classification))
            .ToListAsync(ctoken);

        var trails = await context.Trails
            .AsNoTracking()
            .Where(t => t.IsVerified && t.GeoPath != null)
            .OrderBy(t => t.TrailLength)
            .ThenBy(t => t.Id)
            .Select(t => new TrailFact(t.Id, t.Identifier, t.Name, t.TrailLength, (Classification)t.Classification))
            .ToListAsync(ctoken);

        var areas = await context.CityAreas
            .AsNoTracking()
            .OrderBy(a => a.Name)
            .ThenBy(a => a.Id)
            .Select(a => new AreaFact(
                a.Id,
                a.Name,
                a.Trails!
                    .Where(t => t.IsVerified && t.GeoPath != null)
                    .OrderBy(t => t.Name)
                    .ThenBy(t => t.Id)
                    .Select(t => new TrailFact(t.Id, t.Identifier, t.Name, t.TrailLength, (Classification)t.Classification))
                    .ToList()))
            .ToListAsync(ctoken);

        var publishedWalks = await context.Trails
            .AsNoTracking()
            .Where(t => t.IsVerified && t.GeoPath != null && t.Contribution != null)
            .OrderBy(t => t.Id)
            .Select(t => new PublishedWalkFact(
                t.Id,
                t.Contribution!.SubmittedByUserId,
                t.GeoPath!.StartPoint,
                context.CompletedTrails
                    .Where(c => c.TrailId == t.Id && c.UserId != t.Contribution!.SubmittedByUserId)
                    .Select(c => c.UserId)
                    .Distinct()
                    .Count(),
                context.CompletedTrails
                    .Where(c => c.TrailId == t.Id && c.FirstOfWalk)
                    .Select(c => (int?)c.UserId)
                    .FirstOrDefault()))
            .ToListAsync(ctoken);

        var sharedWalks = await context.HikeShares
            .AsNoTracking()
            .Where(s => s.SharedWithId == userId && s.Status == HikeShareStatus.Accepted)
            .Where(HikeShareQueries.NotFromHiddenUser(hiddenUserIds))
            .Select(s => s.Hike!)
            .Where(h => h.UserId != userId && h.GeoPath != null)
            .OrderBy(h => h.Name)
            .ThenBy(h => h.Id)
            .Select(h => new SharedWalkFact(h.Id, h.Identifier, h.Name, h.HikeLength))
            .ToListAsync(ctoken);

        var completedSharedHikeIds = await context.SharedWalks
            .Where(w => w.UserId == userId && w.Completed)
            .Select(w => w.SharedHikeId)
            .Distinct()
            .ToListAsync(ctoken);

        return new AchievementFacts(userId, hikes, completedTrails, trails, areas)
        {
            PublishedWalks = publishedWalks,
            SharedWalks = sharedWalks,
            CompletedSharedHikeIds = completedSharedHikeIds.ToHashSet(),
        };
    }

    public async Task<IReadOnlyList<UserAchievement>> GetUnlockedAsync(int userId, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        return await context.UserAchievements
            .AsNoTracking()
            .Where(a => a.UserId == userId)
            .OrderBy(a => a.UnlockedAt)
            .ThenBy(a => a.Key)
            .ToListAsync(ctoken);
    }

    public async Task AddUnlockedAsync(int userId, IReadOnlyCollection<UserAchievement> unlocked, string? firstTitleKey, CancellationToken ctoken)
    {
        if (unlocked.Count == 0)
        {
            return;
        }

        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);
        await using var transaction = await context.Database.BeginTransactionAsync(ctoken);

        // keep-comment: the lock also makes two runs for one user take turns, so the read below sees what the other added
        if (!await AchievementData.LockEnabledAsync(context, userId, ctoken))
        {
            return;
        }

        var keys = unlocked.Select(a => a.Key).ToList();
        var existing = await context.UserAchievements
            .Where(a => a.UserId == userId && keys.Contains(a.Key))
            .Select(a => a.Key)
            .ToListAsync(ctoken);

        context.UserAchievements.AddRange(unlocked
            .Where(a => !existing.Contains(a.Key))
            .Select(a => new UserAchievement
            {
                UserId = userId,
                Key = a.Key,
                UnlockedAt = a.UnlockedAt,
                KmTotalAtUnlock = a.KmTotalAtUnlock,
                Backdated = a.Backdated,
            }));

        await context.SaveChangesAsync(ctoken);

        if (firstTitleKey is not null)
        {
            await context.UserAchievementSettings
                .Where(s => s.UserId == userId && s.SelectedTitleKey == null)
                .ExecuteUpdateAsync(s => s.SetProperty(x => x.SelectedTitleKey, firstTitleKey), ctoken);
        }

        await transaction.CommitAsync(ctoken);
    }

    public async Task MarkSeenAsync(int userId, IReadOnlyCollection<string> keys, DateTime seenAt, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        await context.UserAchievements
            .Where(a => a.UserId == userId && keys.Contains(a.Key) && a.SeenAt == null)
            .ExecuteUpdateAsync(s => s.SetProperty(a => a.SeenAt, seenAt), ctoken);
    }
}
