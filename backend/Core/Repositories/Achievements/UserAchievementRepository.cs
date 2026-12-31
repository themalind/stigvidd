// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Infrastructure.Data;
using Infrastructure.Data.Entities;
using Microsoft.EntityFrameworkCore;

namespace Core.Repositories.Achievements;

public class UserAchievementRepository : IUserAchievementRepository
{
    private readonly IDbContextFactory<StigViddDbContext> _contextFactory;

    public UserAchievementRepository(IDbContextFactory<StigViddDbContext> contextFactory)
    {
        _contextFactory = contextFactory;
    }

    public async Task<IReadOnlyList<AchievementHikeFact>> GetHikeFactsAsync(int userId, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        return await context.HikeMetrics
            .AsNoTracking()
            .Where(m => m.Hike != null && m.Hike.UserId == userId)
            .OrderBy(m => m.HikeId)
            .Select(m => new AchievementHikeFact(m.CountedKm, m.StartedAt, m.EndedAt, m.UtcOffsetMinutes, m.Hike!.CreatedAt, m.LocalDate))
            .ToListAsync(ctoken);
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

    public async Task AddUnlockedAsync(int userId, IReadOnlyCollection<UserAchievement> unlocked, CancellationToken ctoken)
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
