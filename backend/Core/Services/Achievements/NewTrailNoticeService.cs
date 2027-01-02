// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Core.Interfaces.Services;
using Microsoft.Extensions.Logging;

namespace Core.Services.Achievements;

public class NewTrailNoticeService : INewTrailNoticeService
{
    // keep-comment: one hour a day, so trails published the same day come in one push and nobody is woken
    private const int SendingHour = 17;

    // keep-comment: longer than the sending hour and shorter than the time to the next one
    private static readonly TimeSpan PauseAfterNotice = TimeSpan.FromHours(12);

    private readonly INewTrailNoticeRepository _notices;
    private readonly IPushQueue _pushQueue;
    private readonly IMaintenanceGate _maintenance;
    private readonly TimeProvider _timeProvider;
    private readonly ILogger<NewTrailNoticeService> _logger;

    public NewTrailNoticeService(
        INewTrailNoticeRepository notices,
        IPushQueue pushQueue,
        IMaintenanceGate maintenance,
        TimeProvider timeProvider,
        ILogger<NewTrailNoticeService> logger)
    {
        _notices = notices;
        _pushQueue = pushQueue;
        _maintenance = maintenance;
        _timeProvider = timeProvider;
        _logger = logger;
    }

    public async Task SendAsync(CancellationToken ctoken)
    {
        var now = _timeProvider.GetUtcNow().UtcDateTime;
        if (StockholmTime.FromUtc(now).Hour != SendingHour)
        {
            return;
        }

        foreach (var user in (await _notices.GetUntoldAsync(now - PauseAfterNotice, ctoken)).GroupBy(t => t.UserId))
        {
            // keep-comment: stops instead of waiting, since an import replaces what was read and may end at night; the next run reads anew
            if (_maintenance.IsPaused)
            {
                return;
            }

            try
            {
                // keep-comment: saved before it is sent, so a failure loses a push rather than repeating it
                if (await _notices.AddAsync(user.Key, [.. user.Select(t => t.TrailId).Distinct()], now, ctoken))
                {
                    _pushQueue.Enqueue(AchievementPushes.NewTrails(user.Key, [.. user]));
                }
            }
            catch (Exception ex) when (!ctoken.IsCancellationRequested)
            {
                _logger.LogError(ex, "NewTrailNoticeService: failed to tell user {UserId} about new trails. Retrying at the next run.", user.Key);
            }
        }
    }
}
