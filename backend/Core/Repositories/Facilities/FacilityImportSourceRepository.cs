// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Infrastructure.Data;
using Infrastructure.Data.Entities;
using Microsoft.EntityFrameworkCore;

namespace Core.Repositories.Facilities;

// Returns the outcomes a caller can act on; any other exception goes on to the caller.
public class FacilityImportSourceRepository : IFacilityImportSourceRepository
{
    private readonly IDbContextFactory<StigViddDbContext> _contextFactory;

    public FacilityImportSourceRepository(
        IDbContextFactory<StigViddDbContext> contextFactory)
    {
        _contextFactory = contextFactory;
    }

    public async Task<IReadOnlyCollection<FacilityImportSource>> GetAllAsync(CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        var query = context.FacilityImportSources.AsNoTracking().Include(s => s.Municipality);
        var ordered = SwedishCollation.For(context) is { } collation
            ? query
                .OrderBy(s => EF.Functions.Collate(s.Municipality == null ? "" : s.Municipality.Name, collation))
                .ThenBy(s => EF.Functions.Collate(s.Name, collation))
            : query
                .OrderBy(s => s.Municipality == null ? "" : s.Municipality.Name)
                .ThenBy(s => s.Name);

        return await ordered.ToListAsync(ctoken);
    }

    public async Task<RepositoryResult<FacilityImportSource>> GetByIdentifierAsync(string identifier, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        var source = await context.FacilityImportSources
            .AsNoTracking()
            .Include(s => s.Municipality)
            .SingleOrDefaultAsync(s => s.Identifier == identifier, ctoken);

        return source is null
            ? RepositoryResult<FacilityImportSource>.NotFound()
            : RepositoryResult<FacilityImportSource>.Success(source);
    }

    public async Task<RepositoryResult<FacilityImportSource>> CreateAsync(FacilityImportSource source, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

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
    }
}
