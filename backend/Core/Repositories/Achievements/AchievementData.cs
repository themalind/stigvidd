// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Infrastructure.Data;
using Microsoft.EntityFrameworkCore;

namespace Core.Repositories.Achievements;

// keep-comment: the one list of a user's achievements data, shared by "turn off and delete all" and account deletion
// keep-comment: HikeMetrics and HikeTrackTimes are the hike's data, not achievements data, so they stay
internal static class AchievementData
{
    // keep-comment: deletes at once, inside the caller's transaction; settings first, which waits for a writer holding LockEnabledAsync
    public static async Task RemoveForUserAsync(StigViddDbContext context, int userId, CancellationToken ctoken)
    {
        await context.UserAchievementSettings.Where(s => s.UserId == userId).ExecuteDeleteAsync(ctoken);
        await context.UserAchievements.Where(a => a.UserId == userId).ExecuteDeleteAsync(ctoken);
        await context.TrailProgress.Where(p => p.UserId == userId).ExecuteDeleteAsync(ctoken);
        await context.TrailProgressHikes.Where(h => h.UserId == userId).ExecuteDeleteAsync(ctoken);
        await context.CompletedTrails.Where(c => c.UserId == userId).ExecuteDeleteAsync(ctoken);
        await context.SharedWalks.Where(w => w.UserId == userId).ExecuteDeleteAsync(ctoken);
        await context.NewTrailNotices.Where(n => n.UserId == userId).ExecuteDeleteAsync(ctoken);
    }

    // keep-comment: false when achievements are off; the no-change update locks the settings row until the caller's transaction ends,
    // keep-comment: so nothing is written after "turn off and delete all"
    public static async Task<bool> LockEnabledAsync(StigViddDbContext context, int userId, CancellationToken ctoken)
    {
        var locked = await context.UserAchievementSettings
            .Where(s => s.UserId == userId && s.Enabled)
            .ExecuteUpdateAsync(s => s.SetProperty(x => x.Enabled, true), ctoken);

        return locked > 0;
    }
}
