// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Core.Interfaces.Services;

namespace StigviddAPI.BackgroundServices;

public class PushReceiptCheckService : PeriodicJob
{
    private static readonly TimeSpan Interval = TimeSpan.FromMinutes(5);

    public PushReceiptCheckService(
        IServiceScopeFactory scopeFactory,
        IMaintenanceGate maintenance,
        ILogger<PushReceiptCheckService> logger)
        : base(scopeFactory, maintenance, logger, Interval)
    {
    }

    protected override async Task RunAsync(IServiceProvider services, CancellationToken stoppingToken)
    {
        var push = services.GetRequiredService<IPushNotificationService>();

        var result = await push.CheckReceiptsAsync(stoppingToken);

        if (!result.Success)
            Logger.LogWarning("PushReceiptCheckService: Reading push receipts failed. Retrying at the next interval.");
    }
}
