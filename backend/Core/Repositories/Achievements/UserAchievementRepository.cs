// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Infrastructure.Data;
using Infrastructure.Data.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;

namespace Core.Repositories.Achievements;

public class UserAchievementRepository : IUserAchievementRepository
{
    private readonly IDbContextFactory<StigViddDbContext> _context;
    private readonly ILogger<UserAchievementRepository> _logger;

    public UserAchievementRepository(IDbContextFactory<StigViddDbContext> context, ILogger<UserAchievementRepository> logger)
    {
        _context = context;
        _logger = logger;
    }

    public async Task<RepositoryResult<IReadOnlyList<AchievementHikeFact>>> GetHikeFactsAsync(int userId, CancellationToken ctoken)
    {
        try
        {
            using var context = await _context.CreateDbContextAsync(ctoken);

            var facts = await context.HikeMetrics
                .AsNoTracking()
                .Where(m => m.Hike != null && m.Hike.UserId == userId)
                .OrderBy(m => m.HikeId)
                .Select(m => new AchievementHikeFact(m.HikeId, m.CountedKm, m.StartedAt, m.UtcOffsetMinutes, m.LocalDate, m.Hike!.CreatedAt))
                .ToListAsync(ctoken);

            return RepositoryResult<IReadOnlyList<AchievementHikeFact>>.Success(facts);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "UserAchievementRepository: GetHikeFactsAsync -> Something went wrong when reading the hikes of user {userId}.", userId);
            return RepositoryResult<IReadOnlyList<AchievementHikeFact>>.Error();
        }
    }

    public async Task<RepositoryResult<IReadOnlyList<UserAchievement>>> GetUnlockedAsync(int userId, CancellationToken ctoken)
    {
        try
        {
            using var context = await _context.CreateDbContextAsync(ctoken);

            var unlocked = await context.UserAchievements
                .AsNoTracking()
                .Where(a => a.UserId == userId)
                .OrderBy(a => a.UnlockedAt)
                .ThenBy(a => a.Key)
                .ToListAsync(ctoken);

            return RepositoryResult<IReadOnlyList<UserAchievement>>.Success(unlocked);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "UserAchievementRepository: GetUnlockedAsync -> Something went wrong when reading the achievements of user {userId}.", userId);
            return RepositoryResult<IReadOnlyList<UserAchievement>>.Error();
        }
    }

    public async Task<RepositoryResult> AddUnlockedAsync(int userId, IReadOnlyCollection<UserAchievement> unlocked, CancellationToken ctoken)
    {
        if (unlocked.Count == 0)
        {
            return RepositoryResult.Success();
        }

        try
        {
            try
            {
                await AddMissingAsync(userId, unlocked, ctoken);
            }
            catch (DbUpdateException)
            {
                // keep-comment: another run added some of them between the read and the save; the second pass skips those
                await AddMissingAsync(userId, unlocked, ctoken);
            }

            return RepositoryResult.Success();
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "UserAchievementRepository: AddUnlockedAsync -> Something went wrong when saving the achievements of user {userId}.", userId);
            return RepositoryResult.Error();
        }
    }

    public async Task<RepositoryResult> MarkSeenAsync(int userId, IReadOnlyCollection<string> keys, DateTime seenAt, CancellationToken ctoken)
    {
        try
        {
            using var context = await _context.CreateDbContextAsync(ctoken);

            await context.UserAchievements
                .Where(a => a.UserId == userId && keys.Contains(a.Key) && a.SeenAt == null)
                .ExecuteUpdateAsync(s => s.SetProperty(a => a.SeenAt, seenAt), ctoken);

            return RepositoryResult.Success();
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "UserAchievementRepository: MarkSeenAsync -> Something went wrong when marking the achievements of user {userId} as seen.", userId);
            return RepositoryResult.Error();
        }
    }

    private async Task AddMissingAsync(int userId, IReadOnlyCollection<UserAchievement> unlocked, CancellationToken ctoken)
    {
        using var context = await _context.CreateDbContextAsync(ctoken);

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
    }
}
