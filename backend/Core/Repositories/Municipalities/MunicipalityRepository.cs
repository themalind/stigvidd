// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Infrastructure.Data;
using Infrastructure.Data.Entities;
using Microsoft.EntityFrameworkCore;

namespace Core.Repositories.Municipalities;

// Returns the outcomes a caller can act on; any other exception goes on to the caller.
public class MunicipalityRepository : IMunicipalityRepository
{
    private readonly IDbContextFactory<StigViddDbContext> _contextFactory;

    public MunicipalityRepository(IDbContextFactory<StigViddDbContext> contextFactory)
    {
        _contextFactory = contextFactory;
    }

    public async Task<IReadOnlyCollection<Municipality>> GetAllAsync(CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        var query = context.Municipalities.AsNoTracking();
        var ordered = SwedishCollation.For(context) is { } collation
            ? query.OrderBy(m => EF.Functions.Collate(m.Name, collation))
            : query.OrderBy(m => m.Name);

        return await ordered.ToListAsync(ctoken);
    }

    public async Task<RepositoryResult<Municipality>> GetByIdentifierAsync(string identifier, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        var municipality = await context.Municipalities
            .AsNoTracking()
            .SingleOrDefaultAsync(m => m.Identifier == identifier, ctoken);

        return municipality is null
            ? RepositoryResult<Municipality>.NotFound()
            : RepositoryResult<Municipality>.Success(municipality);
    }

    public async Task<RepositoryResult<Municipality>> CreateAsync(Municipality municipality, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        try
        {
            var taken = await context.Municipalities
                .AnyAsync(m => m.Name == municipality.Name || m.Slug == municipality.Slug, ctoken);

            if (taken)
                return RepositoryResult<Municipality>.Conflict();

            context.Municipalities.Add(municipality);
            await context.SaveChangesAsync(ctoken);

            return RepositoryResult<Municipality>.Success(municipality);
        }
        catch (DbUpdateException ex) when (UniqueViolation.Is(ex))
        {
            return RepositoryResult<Municipality>.Conflict();
        }
    }
}
