// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Core.Interfaces.Services;

namespace StigviddAPI.BackgroundServices;

// Same shape as MailOutboxDispatcher, minus the retry/backoff ladder — WebDavService already
// retries its own transient network failures, so an item gets one attempt here.
public class MediaReprocessDispatcher : BackgroundService
{
    private readonly IMediaReprocessQueue _queue;
    private readonly IServiceScopeFactory _scopeFactory;
    private readonly IMaintenanceGate _maintenance;
    private readonly ILogger<MediaReprocessDispatcher> _logger;

    public MediaReprocessDispatcher(
        IMediaReprocessQueue queue,
        IServiceScopeFactory scopeFactory,
        IMaintenanceGate maintenance,
        ILogger<MediaReprocessDispatcher> logger)
    {
        _queue = queue;
        _scopeFactory = scopeFactory;
        _maintenance = maintenance;
        _logger = logger;
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        await RecoverAsync(stoppingToken);

        await foreach (var itemId in _queue.DequeueAllAsync(stoppingToken))
        {
            try
            {
                await _maintenance.WaitWhilePausedAsync(stoppingToken);
                await ProcessAsync(itemId, stoppingToken);
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
            {
                return;
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "MediaReprocessDispatcher: Item {id} could not be processed.", itemId);
            }
        }
    }

    private async Task RecoverAsync(CancellationToken stoppingToken)
    {
        try
        {
            using var scope = _scopeFactory.CreateScope();
            var repository = scope.ServiceProvider.GetRequiredService<IMediaReprocessRepository>();

            await ResetInterruptedAsync(repository, stoppingToken);

            var pending = await repository.GetPendingItemIdsAsync(stoppingToken);

            foreach (var id in pending)
                _queue.Enqueue(id);

            if (pending.Count > 0)
                _logger.LogInformation("MediaReprocessDispatcher: Re-queued {count} pending item(s).", pending.Count);
        }
        catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
        {
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "MediaReprocessDispatcher: Startup recovery failed; queued work will wait for the next restart.");
        }
    }

    // A failure is only logged, so the pending rows are still queued.
    private async Task ResetInterruptedAsync(IMediaReprocessRepository repository, CancellationToken stoppingToken)
    {
        try
        {
            var reset = await repository.ResetInterruptedAsync(stoppingToken);
            if (reset > 0)
                _logger.LogInformation("MediaReprocessDispatcher: Reset {count} item(s) interrupted by a restart.", reset);
        }
        catch (Exception ex) when (!stoppingToken.IsCancellationRequested)
        {
            _logger.LogError(ex, "MediaReprocessDispatcher: Could not reset the item(s) interrupted by a restart.");
        }
    }

    private async Task ProcessAsync(int itemId, CancellationToken stoppingToken)
    {
        using var scope = _scopeFactory.CreateScope();
        var processor = scope.ServiceProvider.GetRequiredService<MediaReprocessItemProcessor>();

        await processor.ProcessAsync(itemId, stoppingToken);
    }
}
