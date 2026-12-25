// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Core.Interfaces.Services;
using Core.Services;

namespace StigviddAPI.BackgroundServices;

public class DomainEventRetentionService : PeriodicJob
{
    private const int DefaultIntervalHours = 24;
    private const int DefaultRetentionDays = 90;

    private readonly int _retentionDays;

    public DomainEventRetentionService(
        IServiceScopeFactory scopeFactory,
        IMaintenanceGate maintenance,
        ILogger<DomainEventRetentionService> logger,
        IConfiguration configuration)
        : base(scopeFactory, maintenance, logger, TimeSpan.FromHours(configuration.ReadPositive("DomainEvents:RetentionIntervalHours", DefaultIntervalHours)))
    {
        _retentionDays = configuration.ReadPositive("DomainEvents:RetentionDays", DefaultRetentionDays);
    }

    protected override async Task RunAsync(IServiceProvider services, CancellationToken stoppingToken)
    {
        var repository = services.GetRequiredService<IDomainEventRepository>();

        var purged = await repository.PurgeSettledBeforeAsync(DateTime.UtcNow.AddDays(-_retentionDays), stoppingToken);

        if (purged > 0)
            Logger.LogInformation("DomainEventRetentionService: Deleted {count} settled events past the retention period.", purged);
    }
}
