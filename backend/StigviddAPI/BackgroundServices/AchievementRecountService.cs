// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Core.Interfaces.Services;
using Core.Services;

namespace StigviddAPI.BackgroundServices;

// keep-comment: unlocks what is reached without a new hike: a badge new to the catalog, or an area that lost its last trail left to walk
public class AchievementRecountService : PeriodicJob
{
    private const int DefaultIntervalHours = 24;

    public AchievementRecountService(
        IServiceScopeFactory scopeFactory,
        IMaintenanceGate maintenance,
        ILogger<AchievementRecountService> logger,
        IConfiguration configuration)
        : base(scopeFactory, maintenance, logger, TimeSpan.FromHours(configuration.ReadPositive("Achievements:RecountIntervalHours", DefaultIntervalHours)))
    {
    }

    protected override async Task RunAsync(IServiceProvider services, CancellationToken stoppingToken)
    {
        var settingsRepository = services.GetRequiredService<IAchievementSettingsRepository>();
        var achievementService = services.GetRequiredService<IAchievementService>();

        foreach (var userId in await settingsRepository.GetEnabledUserIdsAsync(stoppingToken))
        {
            await Maintenance.WaitWhilePausedAsync(stoppingToken);

            try
            {
                await achievementService.RecountAsync(userId, stoppingToken);
            }
            catch (Exception ex) when (!stoppingToken.IsCancellationRequested)
            {
                Logger.LogError(ex, "AchievementRecountService: Could not recount user {userId}. Retrying at the next interval.", userId);
            }
        }
    }
}
