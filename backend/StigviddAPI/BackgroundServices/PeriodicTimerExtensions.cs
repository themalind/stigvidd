// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

namespace StigviddAPI.BackgroundServices;

public static class PeriodicTimerExtensions
{
    /// <summary>False once the host is stopping, instead of throwing.</summary> keep-comment: the difference from PeriodicTimer.WaitForNextTickAsync
    public static async Task<bool> WaitForNextTickOrStopAsync(this PeriodicTimer timer, CancellationToken stoppingToken)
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
