// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Core.Interfaces.Services;

namespace StigviddAPI.BackgroundServices;

// Holds OutboxEmails to a retention rule, on a timer, so storage limitation is not something an
// operator has to remember. Three things, in the order they stop mattering:
//
//   1. Sent mail is deleted after MailOutbox:SentRetentionDays. It is a delivery receipt.
//   2. Failed and Cancelled mail is deleted after MailOutbox:SettledRetentionDays. Longer,
//      because it is the diagnostic record AND the retryable one.
//   3. The BODIES of settled mail are cleared after MailOutbox:BodyRetentionHours, well before
//      the row itself goes. A body carries a nickname and, for verify-email and reset-password,
//      a live token URL; it is only needed while the mail can still usefully be sent.
//
// Sent bodies are not this service's business -- MarkSentAsync clears those as it marks them,
// since a sent mail can never be retried.
//
// Companion to the manual purge in the admin UI, which stays as the "sooner than this" tool.
public class MailOutboxRetentionService : BackgroundService
{
    private const int DefaultIntervalHours = 1;
    private const int DefaultSentRetentionDays = 7;
    private const int DefaultSettledRetentionDays = 30;
    private const int DefaultBodyRetentionHours = 24;

    private readonly IServiceScopeFactory _scopeFactory;
    private readonly IMaintenanceGate _maintenance;
    private readonly ILogger<MailOutboxRetentionService> _logger;
    private readonly TimeSpan _interval;
    private readonly int _sentRetentionDays;
    private readonly int _settledRetentionDays;
    private readonly int _bodyRetentionHours;

    public MailOutboxRetentionService(
        IServiceScopeFactory scopeFactory,
        IMaintenanceGate maintenance,
        ILogger<MailOutboxRetentionService> logger,
        IConfiguration configuration)
    {
        _scopeFactory = scopeFactory;
        _maintenance = maintenance;
        _logger = logger;

        // The interval is an hour rather than the obstacle sweep's day on purpose. It is the
        // error bar on every window below: a body whose retention is 24 hours actually lives up
        // to 24 + one interval, and the point of that 24 is that it tracks the longest token
        // lifetime in the system. A daily tick would make it 48 and the number would mean nothing.
        _interval = TimeSpan.FromHours(
            ReadPositive(configuration, "MailOutbox:CleanupIntervalHours", DefaultIntervalHours));

        _sentRetentionDays = ReadPositive(
            configuration, "MailOutbox:SentRetentionDays", DefaultSentRetentionDays);
        _settledRetentionDays = ReadPositive(
            configuration, "MailOutbox:SettledRetentionDays", DefaultSettledRetentionDays);
        _bodyRetentionHours = ReadPositive(
            configuration, "MailOutbox:BodyRetentionHours", DefaultBodyRetentionHours);
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        using var timer = new PeriodicTimer(_interval);

        // Once at startup, then on the interval
        do
        {
            await RunRetentionAsync(stoppingToken);
        }
        while (await timer.WaitForNextTickOrStopAsync(stoppingToken));
    }

    private async Task RunRetentionAsync(CancellationToken stoppingToken)
    {
        await _maintenance.WaitWhilePausedAsync(stoppingToken);

        try
        {
            // A hosted service is a singleton, so the repository is resolved per run.
            using var scope = _scopeFactory.CreateScope();
            var repository = scope.ServiceProvider.GetRequiredService<IMailOutboxRepository>();

            var now = DateTime.UtcNow;

            // Redaction first. If the delete below fails, the bodies are still gone -- which is
            // the half that matters, since the row without its body carries an address and a
            // subject and the body carries a live link.
            await RunStepAsync("clear the bodies of settled mails", () => repository.RedactBodiesBeforeAsync(
                now.AddHours(-_bodyRetentionHours), stoppingToken), stoppingToken);

            await RunStepAsync("delete sent mails", () => repository.PurgeSentBeforeAsync(
                now.AddDays(-_sentRetentionDays), stoppingToken), stoppingToken);

            await RunStepAsync("delete failed and cancelled mails", () => repository.PurgeSettledBeforeAsync(
                now.AddDays(-_settledRetentionDays), stoppingToken), stoppingToken);
        }
        catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
        {
            // Shutting down
        }
        catch (Exception ex)
        {
            // Swallowed so a failed run does not stop the host; the next tick retries.
            _logger.LogError(ex, "MailOutboxRetentionService: Unexpected error during the retention run.");
        }
    }

    // Each step is caught on its own, so a failing one does not hold up the others.
    private async Task RunStepAsync(string step, Func<Task<int>> run, CancellationToken stoppingToken)
    {
        try
        {
            var count = await run();

            if (count > 0)
                _logger.LogInformation("MailOutboxRetentionService: {step}: {count} done.", step, count);
        }
        catch (Exception ex) when (!stoppingToken.IsCancellationRequested)
        {
            _logger.LogError(ex, "MailOutboxRetentionService: Could not {step}. Retrying at the next interval.", step);
        }
    }

    // A zero or negative window would mean "delete everything, now". Misconfiguration should
    // fall back to the documented default rather than empty the table.
    private static int ReadPositive(IConfiguration configuration, string key, int fallback)
    {
        return int.TryParse(configuration[key], out var configured) && configured > 0 ? configured : fallback;
    }}
