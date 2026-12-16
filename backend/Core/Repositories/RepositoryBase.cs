// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Infrastructure.Data;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using System.Runtime.CompilerServices;

namespace Core.Repositories;

// Opens a context for one operation, and turns anything it throws into a logged Error result.
public abstract class RepositoryBase
{
    private readonly IDbContextFactory<StigViddDbContext> _contextFactory;
    private readonly ILogger _logger;

    protected RepositoryBase(IDbContextFactory<StigViddDbContext> contextFactory, ILogger logger)
    {
        _contextFactory = contextFactory;
        _logger = logger;
    }

    protected async Task<RepositoryResult<T>> QueryAsync<T>(
        Func<StigViddDbContext, Task<RepositoryResult<T>>> work,
        CancellationToken ctoken,
        [CallerMemberName] string operation = "")
    {
        try
        {
            using var context = await _contextFactory.CreateDbContextAsync(ctoken);
            return await work(context);
        }
        catch (Exception ex)
        {
            LogFailure(ex, operation, ctoken);
            return RepositoryResult<T>.Error();
        }
    }

    protected async Task<RepositoryResult> QueryAsync(
        Func<StigViddDbContext, Task<RepositoryResult>> work,
        CancellationToken ctoken,
        [CallerMemberName] string operation = "")
    {
        try
        {
            using var context = await _contextFactory.CreateDbContextAsync(ctoken);
            return await work(context);
        }
        catch (Exception ex)
        {
            LogFailure(ex, operation, ctoken);
            return RepositoryResult.Error();
        }
    }

    // keep-comment: a cancelled call still returns Error, since services clean up their uploads on it
    private void LogFailure(Exception exception, string operation, CancellationToken ctoken)
    {
        if (exception is OperationCanceledException && ctoken.IsCancellationRequested)
        {
            _logger.LogDebug("{Repository}.{Operation} was cancelled by the caller.", GetType().Name, operation);
            return;
        }

        _logger.LogError(exception, "{Repository}.{Operation} failed.", GetType().Name, operation);
    }
}
