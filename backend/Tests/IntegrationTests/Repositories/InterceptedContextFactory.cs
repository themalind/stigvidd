// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Infrastructure.Data;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;

namespace IntegrationTests.Repositories;

// Opens contexts on the test host's database with extra interceptors.
internal sealed class InterceptedContextFactory(DbContextOptions<StigViddDbContext> options, params IInterceptor[] interceptors)
    : IDbContextFactory<StigViddDbContext>
{
    public StigViddDbContext CreateDbContext()
    {
        return new StigViddDbContext(new DbContextOptionsBuilder<StigViddDbContext>(options).AddInterceptors(interceptors).Options);
    }
}
