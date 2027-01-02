// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Core.Interfaces.Services;

namespace StigviddAPI.BackgroundServices;

public abstract class PeriodicJob : BackgroundService
{
    private readonly IServiceScopeFactory _scopeFactory;
    private readonly TimeSpan _interval;

    protected PeriodicJob(IServiceScopeFactory scopeFactory, IMaintenanceGate maintenance, ILogger logger, TimeSpan interval)
    {
        _scopeFactory = scopeFactory;
        Maintenance = maintenance;
        Logger = logger;
        _interval = interval;
    }

    protected ILogger Logger { get; }

    // keep-comment: waited for before each run; a run of many steps waits or stops before each step too
    protected IMaintenanceGate Maintenance { get; }

    // keep-comment: a hosted service is a singleton, so each run gets the services of its own scope
    protected abstract Task RunAsync(IServiceProvider services, CancellationToken stoppingToken);

    protected sealed override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        using var timer = new PeriodicTimer(_interval);

        do
        {
            await RunOnceAsync(stoppingToken);
        }
        while (await timer.WaitForNextTickOrStopAsync(stoppingToken));
    }

    private async Task RunOnceAsync(CancellationToken stoppingToken)
    {
        try
        {
            await Maintenance.WaitWhilePausedAsync(stoppingToken);

            using var scope = _scopeFactory.CreateScope();
            await RunAsync(scope.ServiceProvider, stoppingToken);
        }
        catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
        {
            return;
        }
        catch (Exception ex)
        {
            // keep-comment: swallowed so a failed run does not stop the host
            Logger.LogError(ex, "{Job}: Unexpected error during the run. Retrying at the next interval.", GetType().Name);
        }
    }
}
