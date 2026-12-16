// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Infrastructure.Data;
using Infrastructure.Data.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;

namespace Core.Repositories.Municipalities;

public class MunicipalityRepository : RepositoryBase, IMunicipalityRepository
{
    public MunicipalityRepository(IDbContextFactory<StigViddDbContext> dbContextFactory, ILogger<MunicipalityRepository> logger)
        : base(dbContextFactory, logger)
    {
    }

    public Task<RepositoryResult<IReadOnlyCollection<Municipality>>> GetAllAsync(CancellationToken ctoken)
    {
        return QueryAsync(async context =>
        {
            var query = context.Municipalities.AsNoTracking();
            var ordered = SwedishCollation.For(context) is { } collation
                ? query.OrderBy(m => EF.Functions.Collate(m.Name, collation))
                : query.OrderBy(m => m.Name);

            return RepositoryResult<IReadOnlyCollection<Municipality>>.Success(await ordered.ToListAsync(ctoken));
        }, ctoken);
    }

    public Task<RepositoryResult<Municipality>> GetByIdentifierAsync(string identifier, CancellationToken ctoken)
    {
        return QueryAsync(async context =>
        {
            var municipality = await context.Municipalities
                .AsNoTracking()
                .SingleOrDefaultAsync(m => m.Identifier == identifier, ctoken);

            return municipality is null
                ? RepositoryResult<Municipality>.NotFound()
                : RepositoryResult<Municipality>.Success(municipality);
        }, ctoken);
    }

    public Task<RepositoryResult<Municipality>> CreateAsync(Municipality municipality, CancellationToken ctoken)
    {
        return QueryAsync(async context =>
        {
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
        }, ctoken);
    }
}
