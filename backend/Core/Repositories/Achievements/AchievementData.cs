// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Infrastructure.Data;
using Microsoft.EntityFrameworkCore;

namespace Core.Repositories.Achievements;

// keep-comment: the one list of a user's achievements data, shared by "turn off and delete all" and account deletion
// keep-comment: HikeMetrics and HikeTrackTimes are the hike's data, not achievements data, so they stay
internal static class AchievementData
{
    // keep-comment: removes in the caller's context and never saves, so the caller owns the transaction
    public static async Task RemoveForUserAsync(StigViddDbContext context, int userId, CancellationToken ctoken)
    {
        context.UserAchievementSettings.RemoveRange(
            await context.UserAchievementSettings.Where(s => s.UserId == userId).ToListAsync(ctoken));
        context.UserAchievements.RemoveRange(
            await context.UserAchievements.Where(a => a.UserId == userId).ToListAsync(ctoken));
        context.TrailProgress.RemoveRange(
            await context.TrailProgress.Where(p => p.UserId == userId).ToListAsync(ctoken));
        context.TrailProgressHikes.RemoveRange(
            await context.TrailProgressHikes.Where(h => h.UserId == userId).ToListAsync(ctoken));
        context.CompletedTrails.RemoveRange(
            await context.CompletedTrails.Where(c => c.UserId == userId).ToListAsync(ctoken));
    }
}
