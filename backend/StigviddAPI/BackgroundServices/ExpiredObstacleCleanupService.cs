// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Core.Interfaces.Services;
using Core.Services;

namespace StigviddAPI.BackgroundServices;

public class ExpiredObstacleCleanupService : PeriodicJob
{
    private const int DefaultIntervalHours = 24;

    public ExpiredObstacleCleanupService(
        IServiceScopeFactory scopeFactory,
        IMaintenanceGate maintenance,
        ILogger<ExpiredObstacleCleanupService> logger,
        IConfiguration configuration)
        : base(scopeFactory, maintenance, logger, TimeSpan.FromHours(configuration.ReadPositive("ObstacleRetention:CleanupIntervalHours", DefaultIntervalHours)))
    {
    }

    protected override async Task RunAsync(IServiceProvider services, CancellationToken stoppingToken)
    {
        var repository = services.GetRequiredService<ITrailObstacleRepository>();
        var webDavService = services.GetRequiredService<IWebDavService>();

        var deleted = await repository.DeleteExpiredObstaclesAsync(stoppingToken);

        await MediaFiles.DeleteAsync(webDavService, Logger, deleted.ImageUrls, "Expired obstacle cleanup");

        if (deleted.Count > 0)
            Logger.LogInformation("ExpiredObstacleCleanupService: Deleted {count} expired obstacle reports.", deleted.Count);
    }
}
