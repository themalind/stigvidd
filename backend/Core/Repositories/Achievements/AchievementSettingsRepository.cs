// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Core.DomainEvents;
using Infrastructure.Data;
using Infrastructure.Data.Entities;
using Microsoft.EntityFrameworkCore;

namespace Core.Repositories.Achievements;

public class AchievementSettingsRepository : IAchievementSettingsRepository
{
    private readonly IDbContextFactory<StigViddDbContext> _contextFactory;
    private readonly IDomainEventSignal _signal;

    public AchievementSettingsRepository(IDbContextFactory<StigViddDbContext> contextFactory, IDomainEventSignal signal)
    {
        _contextFactory = contextFactory;
        _signal = signal;
    }

    public async Task<RepositoryResult<UserAchievementSettings>> GetAsync(int userId, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        var settings = await context.UserAchievementSettings
            .AsNoTracking()
            .FirstOrDefaultAsync(s => s.UserId == userId, ctoken);

        return settings is null
            ? RepositoryResult<UserAchievementSettings>.NotFound()
            : RepositoryResult<UserAchievementSettings>.Success(settings);
    }

    public async Task<IReadOnlyList<int>> GetEnabledUserIdsAsync(CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        return await context.UserAchievementSettings
            .Where(s => s.Enabled)
            .OrderBy(s => s.UserId)
            .Select(s => s.UserId)
            .ToListAsync(ctoken);
    }

    public async Task UpdateAsync(int userId, bool enabled, IReadOnlyCollection<HikeMetrics> backfill, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        var settings = await SettingsFor(context, userId, ctoken);
        var turningOn = enabled && !settings.Enabled;

        settings.Enabled = enabled;

        if (turningOn)
        {
            settings.FirstEnabledAt ??= DateTime.UtcNow;
            context.HikeMetrics.AddRange(backfill);
            context.AddDomainEvent(new AchievementsEnabled(userId), entityKey: DomainEventKeys.ForUser(userId));
        }

        await context.SaveChangesAsync(ctoken);

        if (turningOn)
        {
            _signal.Poke();
        }
    }

    public async Task<bool> SetTitleAsync(int userId, string? titleKey, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        var updated = await context.UserAchievementSettings
            .Where(s => s.UserId == userId && s.Enabled)
            .ExecuteUpdateAsync(s => s.SetProperty(x => x.SelectedTitleKey, titleKey), ctoken);

        return updated > 0;
    }

    public async Task<bool> SetShowTitleToFriendsAsync(int userId, bool show, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        var updated = await context.UserAchievementSettings
            .Where(s => s.UserId == userId && s.Enabled)
            .ExecuteUpdateAsync(s => s.SetProperty(x => x.ShowTitleToFriends, show), ctoken);

        return updated > 0;
    }

    public async Task DeleteAllAsync(int userId, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        await using var transaction = await context.Database.BeginTransactionAsync(ctoken);
        await AchievementData.RemoveForUserAsync(context, userId, ctoken);
        await transaction.CommitAsync(ctoken);
    }

    private static async Task<UserAchievementSettings> SettingsFor(StigViddDbContext context, int userId, CancellationToken ctoken)
    {
        var settings = await context.UserAchievementSettings.FirstOrDefaultAsync(s => s.UserId == userId, ctoken);
        if (settings is not null)
        {
            return settings;
        }

        settings = new UserAchievementSettings { UserId = userId };
        context.UserAchievementSettings.Add(settings);
        return settings;
    }
}
