// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Infrastructure.Data;

namespace Core.Repositories.Achievements;

public class AchievementAccountDeletionStep : IAccountDeletionStep
{
    public async Task<AccountDeletionEffects> RunAsync(StigViddDbContext context, int userId, CancellationToken ctoken)
    {
        await AchievementData.RemoveForUserAsync(context, userId, ctoken);
        await context.SaveChangesAsync(ctoken);

        return new AccountDeletionEffects([], []);
    }
}
