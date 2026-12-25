// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using System.Data.Common;
using Microsoft.EntityFrameworkCore.Diagnostics;

namespace IntegrationTests.Repositories;

// Fails every read that comes after the first completed save.
internal sealed class FailAfterTheSave : DbCommandInterceptor, ISaveChangesInterceptor
{
    private bool _saved;

    public ValueTask<int> SavedChangesAsync(SaveChangesCompletedEventData eventData, int result, CancellationToken cancellationToken = default)
    {
        _saved = true;
        return ValueTask.FromResult(result);
    }

    public override ValueTask<InterceptionResult<DbDataReader>> ReaderExecutingAsync(
        DbCommand command, CommandEventData eventData, InterceptionResult<DbDataReader> result, CancellationToken cancellationToken = default)
    {
        if (_saved)
            throw new InvalidOperationException("The database is gone.");

        return ValueTask.FromResult(result);
    }
}
