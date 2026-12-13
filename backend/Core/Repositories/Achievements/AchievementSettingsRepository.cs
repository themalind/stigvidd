// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Core.DomainEvents;
using Infrastructure.Data;
using Infrastructure.Data.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;

namespace Core.Repositories.Achievements;

public class AchievementSettingsRepository : IAchievementSettingsRepository
{
    private readonly IDbContextFactory<StigViddDbContext> _context;
    private readonly IDomainEventSignal _signal;
    private readonly ILogger<AchievementSettingsRepository> _logger;

    public AchievementSettingsRepository(IDbContextFactory<StigViddDbContext> context, IDomainEventSignal signal, ILogger<AchievementSettingsRepository> logger)
    {
        _context = context;
        _signal = signal;
        _logger = logger;
    }

    public async Task<RepositoryResult<UserAchievementSettings>> GetAsync(int userId, CancellationToken ctoken)
    {
        try
        {
            using var context = await _context.CreateDbContextAsync(ctoken);

            var settings = await context.UserAchievementSettings
                .AsNoTracking()
                .FirstOrDefaultAsync(s => s.UserId == userId, ctoken);

            return settings is null
                ? RepositoryResult<UserAchievementSettings>.NotFound()
                : RepositoryResult<UserAchievementSettings>.Success(settings);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "AchievementSettingsRepository: GetAsync -> Something went wrong when reading achievement settings for user {userId}.", userId);
            return RepositoryResult<UserAchievementSettings>.Error();
        }
    }

    public async Task<RepositoryResult> UpdateAsync(
        int userId, bool enabled, bool? showSecret, IReadOnlyCollection<HikeMetrics> backfill, CancellationToken ctoken)
    {
        try
        {
            using var context = await _context.CreateDbContextAsync(ctoken);

            var settings = await SettingsFor(context, userId, ctoken);
            var turningOn = enabled && !settings.Enabled;

            settings.Enabled = enabled;
            settings.ShowSecret = showSecret ?? settings.ShowSecret;

            if (turningOn)
            {
                settings.FirstEnabledAt ??= DateTime.UtcNow;
                context.HikeMetrics.AddRange(backfill);
                context.AddDomainEvent(new AchievementsEnabled(userId), entityKey: $"user:{userId}");
            }

            await context.SaveChangesAsync(ctoken);

            if (turningOn)
            {
                _signal.Poke();
            }

            return RepositoryResult.Success();
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "AchievementSettingsRepository: UpdateAsync -> Something went wrong when saving the achievement settings of user {userId}.", userId);
            return RepositoryResult.Error();
        }
    }

    public async Task<RepositoryResult> DeleteAllAsync(int userId, CancellationToken ctoken)
    {
        try
        {
            using var context = await _context.CreateDbContextAsync(ctoken);

            await using var transaction = await context.Database.BeginTransactionAsync(ctoken);
            await AchievementData.RemoveForUserAsync(context, userId, ctoken);
            await transaction.CommitAsync(ctoken);

            return RepositoryResult.Success();
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "AchievementSettingsRepository: DeleteAllAsync -> Something went wrong when deleting achievements data for user {userId}.", userId);
            return RepositoryResult.Error();
        }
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
