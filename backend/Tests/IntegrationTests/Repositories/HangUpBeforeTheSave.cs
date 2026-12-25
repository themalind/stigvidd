// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Microsoft.EntityFrameworkCore.Diagnostics;

namespace IntegrationTests.Repositories;

// Cancels the caller's token just before the save reaches the database.
internal sealed class HangUpBeforeTheSave(CancellationTokenSource caller) : SaveChangesInterceptor
{
    public override async ValueTask<InterceptionResult<int>> SavingChangesAsync(
        DbContextEventData eventData, InterceptionResult<int> result, CancellationToken cancellationToken = default)
    {
        await caller.CancelAsync();
        return result;
    }
}
