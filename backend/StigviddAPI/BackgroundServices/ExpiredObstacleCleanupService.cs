// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Core.Interfaces.Services;

namespace StigviddAPI.BackgroundServices;

public class ExpiredObstacleCleanupService : BackgroundService
{
    private const int DefaultIntervalHours = 24;

    private readonly IServiceScopeFactory _scopeFactory;
    private readonly IMaintenanceGate _maintenance;
    private readonly ILogger<ExpiredObstacleCleanupService> _logger;
    private readonly TimeSpan _interval;

    public ExpiredObstacleCleanupService(
        IServiceScopeFactory scopeFactory,
        IMaintenanceGate maintenance,
        ILogger<ExpiredObstacleCleanupService> logger,
        IConfiguration configuration)
    {
        _scopeFactory = scopeFactory;
        _maintenance = maintenance;
        _logger = logger;

        var hours = int.TryParse(configuration["ObstacleRetention:CleanupIntervalHours"], out var configured)
            ? configured
            : DefaultIntervalHours;

        _interval = TimeSpan.FromHours(hours);
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        using var timer = new PeriodicTimer(_interval);

        do
        {
            await RunCleanupAsync(stoppingToken);
        }
        while (await WaitForNextTickAsync(timer, stoppingToken));
    }

    private async Task RunCleanupAsync(CancellationToken stoppingToken)
    {
        await _maintenance.WaitWhilePausedAsync(stoppingToken);

        try
        {
            // keep-comment: a hosted service is a singleton, so scoped services are resolved per run
            using var scope = _scopeFactory.CreateScope();
            var repository = scope.ServiceProvider.GetRequiredService<ITrailObstacleRepository>();
            var webDavService = scope.ServiceProvider.GetRequiredService<IWebDavService>();

            var result = await repository.DeleteExpiredObstaclesAsync(stoppingToken);

            if (!result.IsSuccess)
            {
                _logger.LogWarning("ExpiredObstacleCleanupService: The cleanup run failed. Retrying at the next interval.");
                return;
            }

            await MediaFiles.DeleteAsync(webDavService, _logger, result.Value.ImageUrls, "Expired obstacle cleanup");

            if (result.Value.Count > 0)
                _logger.LogInformation("ExpiredObstacleCleanupService: Deleted {count} expired obstacle reports.", result.Value.Count);
        }
        catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
        {
            // keep-comment: shutting down
        }
        catch (Exception ex)
        {
            // keep-comment: swallowed so a failed run does not stop the host; the next tick retries
            _logger.LogError(ex, "ExpiredObstacleCleanupService: Unexpected error during cleanup.");
        }
    }

    private static async Task<bool> WaitForNextTickAsync(PeriodicTimer timer, CancellationToken stoppingToken)
    {
        try
        {
            return await timer.WaitForNextTickAsync(stoppingToken);
        }
        catch (OperationCanceledException)
        {
            return false;
        }
    }
}
