// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Core.Interfaces.Services;
using Core.Services;

namespace StigviddAPI.BackgroundServices;

public class MediaReprocessRetentionService : PeriodicJob
{
    private const int DefaultIntervalHours = 1;
    private const int DefaultSettledRetentionDays = 30;

    private readonly int _settledRetentionDays;

    public MediaReprocessRetentionService(
        IServiceScopeFactory scopeFactory,
        IMaintenanceGate maintenance,
        ILogger<MediaReprocessRetentionService> logger,
        IConfiguration configuration)
        : base(scopeFactory, maintenance, logger, TimeSpan.FromHours(configuration.ReadPositive("MediaReprocess:CleanupIntervalHours", DefaultIntervalHours)))
    {
        _settledRetentionDays = configuration.ReadPositive("MediaReprocess:SettledRetentionDays", DefaultSettledRetentionDays);
    }

    protected override async Task RunAsync(IServiceProvider services, CancellationToken stoppingToken)
    {
        var repository = services.GetRequiredService<IMediaReprocessRepository>();

        var purged = await repository.PurgeSettledJobsBeforeAsync(DateTime.UtcNow.AddDays(-_settledRetentionDays), stoppingToken);

        if (purged > 0)
            Logger.LogInformation("MediaReprocessRetentionService: Deleted {count} settled batch reprocess job(s) past the retention period.", purged);
    }
}
