// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Infrastructure.Data;
using Infrastructure.Data.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;

namespace Core.Repositories.Facilities;

public class FacilityImportSourceRepository : RepositoryBase, IFacilityImportSourceRepository
{
    public FacilityImportSourceRepository(
        IDbContextFactory<StigViddDbContext> dbContextFactory, ILogger<FacilityImportSourceRepository> logger)
        : base(dbContextFactory, logger)
    {
    }

    public Task<RepositoryResult<IReadOnlyCollection<FacilityImportSource>>> GetAllAsync(CancellationToken ctoken)
    {
        return QueryAsync(async context =>
        {
            var query = context.FacilityImportSources.AsNoTracking().Include(s => s.Municipality);
            var ordered = SwedishCollation.For(context) is { } collation
                ? query
                    .OrderBy(s => EF.Functions.Collate(s.Municipality == null ? "" : s.Municipality.Name, collation))
                    .ThenBy(s => EF.Functions.Collate(s.Name, collation))
                : query
                    .OrderBy(s => s.Municipality == null ? "" : s.Municipality.Name)
                    .ThenBy(s => s.Name);

            return RepositoryResult<IReadOnlyCollection<FacilityImportSource>>.Success(await ordered.ToListAsync(ctoken));
        }, ctoken);
    }

    public Task<RepositoryResult<FacilityImportSource>> GetByIdentifierAsync(string identifier, CancellationToken ctoken)
    {
        return QueryAsync(async context =>
        {
            var source = await context.FacilityImportSources
                .AsNoTracking()
                .Include(s => s.Municipality)
                .SingleOrDefaultAsync(s => s.Identifier == identifier, ctoken);

            return source is null
                ? RepositoryResult<FacilityImportSource>.NotFound()
                : RepositoryResult<FacilityImportSource>.Success(source);
        }, ctoken);
    }

    public Task<RepositoryResult<FacilityImportSource>> CreateAsync(FacilityImportSource source, CancellationToken ctoken)
    {
        return QueryAsync(async context =>
        {
            try
            {
                var taken = await context.FacilityImportSources.AnyAsync(
                    s => s.Key == source.Key || (s.MunicipalityId == source.MunicipalityId && s.Name == source.Name), ctoken);

                if (taken)
                    return RepositoryResult<FacilityImportSource>.Conflict();

                context.FacilityImportSources.Add(source);
                await context.SaveChangesAsync(ctoken);

                return RepositoryResult<FacilityImportSource>.Success(source);
            }
            catch (DbUpdateException ex) when (UniqueViolation.Is(ex))
            {
                return RepositoryResult<FacilityImportSource>.Conflict();
            }
        }, ctoken);
    }
}
