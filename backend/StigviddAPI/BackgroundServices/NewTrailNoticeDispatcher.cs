// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Core.Interfaces.Services;

namespace StigviddAPI.BackgroundServices;

// keep-comment: tells those who completed an area about its new trails; the service decides the hour, so this runs often enough to hit it
public class NewTrailNoticeDispatcher : PeriodicJob
{
    private static readonly TimeSpan Interval = TimeSpan.FromMinutes(20);

    public NewTrailNoticeDispatcher(IServiceScopeFactory scopeFactory, IMaintenanceGate maintenance, ILogger<NewTrailNoticeDispatcher> logger)
        : base(scopeFactory, maintenance, logger, Interval)
    {
    }

    protected override async Task RunAsync(IServiceProvider services, CancellationToken stoppingToken)
    {
        await services.GetRequiredService<INewTrailNoticeService>().SendAsync(stoppingToken);
    }
}
