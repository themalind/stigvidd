// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Core.Interfaces.Services;

namespace StigviddAPI.BackgroundServices;

public class PushReceiptCheckService : BackgroundService
{
    private static readonly TimeSpan Interval = TimeSpan.FromMinutes(5);

    private readonly IServiceScopeFactory _scopeFactory;
    private readonly IMaintenanceGate _maintenance;
    private readonly ILogger<PushReceiptCheckService> _logger;

    public PushReceiptCheckService(
        IServiceScopeFactory scopeFactory,
        IMaintenanceGate maintenance,
        ILogger<PushReceiptCheckService> logger)
    {
        _scopeFactory = scopeFactory;
        _maintenance = maintenance;
        _logger = logger;
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        using var timer = new PeriodicTimer(Interval);

        do
        {
            await RunCheckAsync(stoppingToken);
        }
        while (await timer.WaitForNextTickOrStopAsync(stoppingToken));
    }

    private async Task RunCheckAsync(CancellationToken stoppingToken)
    {
        try
        {
            await _maintenance.WaitWhilePausedAsync(stoppingToken);

            using var scope = _scopeFactory.CreateScope();
            var push = scope.ServiceProvider.GetRequiredService<IPushNotificationService>();

            var result = await push.CheckReceiptsAsync(stoppingToken);
            if (!result.Success)
                _logger.LogWarning("PushReceiptCheckService: Reading push receipts failed. Retrying at the next interval.");
        }
        catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
        {
            return;
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "PushReceiptCheckService: Unexpected error while reading push receipts.");
        }
    }}
