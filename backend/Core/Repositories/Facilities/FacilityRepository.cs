// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Infrastructure.Data;
using Infrastructure.Data.Entities;
using Infrastructure.Enums;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;

namespace Core.Repositories.Facilities;

// Returns the outcomes a caller can act on; any other exception goes on to the caller.
public class FacilityRepository : IFacilityRepository
{
    private readonly IDbContextFactory<StigViddDbContext> _contextFactory;
    private readonly ILogger<FacilityRepository> _logger;

    public FacilityRepository(IDbContextFactory<StigViddDbContext> contextFactory, ILogger<FacilityRepository> logger)
    {
        _contextFactory = contextFactory;
        _logger = logger;
    }

    public async Task CreateFacilityAsync(Facility facility, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        context.Facilities.Add(facility);
        await context.SaveChangesAsync(ctoken);
    }

    public async Task<IReadOnlyCollection<Facility>> GetAllAsync(CancellationToken ctoken)
    {
        await using var dbContext = await _contextFactory.CreateDbContextAsync(ctoken);

        // keep-comment: feeds the map markers, so a facility without coordinates is left out
        return await dbContext.Facilities
            .Where(f => f.Coordinates != null)
            .ToListAsync(ctoken);
    }

    public async Task<IReadOnlyCollection<Facility>> GetAllIncludingUnmappedAsync(CancellationToken ctoken)
    {
        await using var dbContext = await _contextFactory.CreateDbContextAsync(ctoken);

        return await dbContext.Facilities
            .AsNoTracking()
            .OrderBy(f => f.Name)
            .ToListAsync(ctoken);
    }

    public Task<IReadOnlyDictionary<int, IReadOnlyCollection<string>>> GetAllAreaNamesAsync(CancellationToken ctoken)
    {
        return AreaNamesAsync(null, ctoken);
    }

    public Task<IReadOnlyDictionary<int, IReadOnlyCollection<string>>> GetAreaNamesAsync(
        IReadOnlyCollection<int> facilityIds,
        CancellationToken ctoken)
    {
        return AreaNamesAsync(facilityIds, ctoken);
    }

    // keep-comment: only the names, so a facility list never carries the areas' boundary polygons; null reads every facility's
    private async Task<IReadOnlyDictionary<int, IReadOnlyCollection<string>>> AreaNamesAsync(
        IReadOnlyCollection<int>? facilityIds,
        CancellationToken ctoken)
    {
        await using var dbContext = await _contextFactory.CreateDbContextAsync(ctoken);

        var query =
            from link in dbContext.Set<Dictionary<string, object>>("CityAreaFacility")
            join area in dbContext.CityAreas on EF.Property<int>(link, "CityAreaId") equals area.Id
            let facilityId = EF.Property<int>(link, "FacilityId")
            where facilityIds == null || facilityIds.Contains(facilityId)
            select new { FacilityId = facilityId, area.Name };
        var ordered = SwedishCollation.For(dbContext) is { } collation
            ? query.OrderBy(link => EF.Functions.Collate(link.Name, collation))
            : query.OrderBy(link => link.Name);
        var links = await ordered.AsNoTracking().ToListAsync(ctoken);

        IReadOnlyDictionary<int, IReadOnlyCollection<string>> names = links
            .GroupBy(link => link.FacilityId)
            .ToDictionary(
                group => group.Key,
                group => (IReadOnlyCollection<string>)[.. group.Select(link => link.Name)]);

        return names;
    }

    public async Task<RepositoryResult<Facility>> GetByIdentifierAsync(string identifier, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        var facility = await context.Facilities
            .AsNoTracking()
            .FirstOrDefaultAsync(x => x.Identifier == identifier, ctoken);

        return facility is null
         ? RepositoryResult<Facility>.NotFound()
         : RepositoryResult<Facility>.Success(facility);
    }

    public async Task UpdateAsync(Facility facility, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        facility.LastUpdatedAt = DateTime.UtcNow;

        context.Facilities.Update(facility);
        await context.SaveChangesAsync(ctoken);
    }

    public async Task DeleteAsync(Facility facility, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        context.Facilities.Remove(facility);
        await context.SaveChangesAsync(ctoken);
    }

    public async Task<RepositoryResult<IReadOnlyCollection<FacilityImage>>> AddFacilityImagesAsync(int facilityId, IReadOnlyCollection<FacilityImage> images, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        var facilityExists = await context.Facilities.AnyAsync(f => f.Id == facilityId, ctoken);

        if (!facilityExists)
            return RepositoryResult<IReadOnlyCollection<FacilityImage>>.NotFound();

        foreach (var image in images)
            image.FacilityId = facilityId;

        context.FacilityImages.AddRange(images);
        // keep-comment: not cancellable, since the service deletes the uploaded files if this throws
        await context.SaveChangesAsync(CancellationToken.None);

        return RepositoryResult<IReadOnlyCollection<FacilityImage>>.Success(images);
    }

    public async Task<RepositoryResult> DeleteFacilityImageAsync(string imageIdentifier, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        var image = await context.FacilityImages
            .FirstOrDefaultAsync(img => img.Identifier == imageIdentifier, ctoken);

        if (image is null)
            return RepositoryResult.NotFound();

        context.FacilityImages.Remove(image);
        await context.SaveChangesAsync(ctoken);

        return RepositoryResult.Success();
    }

    public async Task<IReadOnlyCollection<Facility>> GetImportCandidatesAsync(
        string sourceName, FacilityType facilityType, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        var prefix = sourceName + ":";
        return await context.Facilities
            .AsNoTracking()
            .Where(f => f.SourceId != null
                ? f.SourceId.StartsWith(prefix)
                : (f.FacilityType & facilityType) != 0)
            .ToListAsync(ctoken);
    }

    public async Task<RepositoryResult> ApplyImportAsync(
        int sourceId, string mapping, IReadOnlyCollection<Facility> creates, IReadOnlyCollection<Facility> updates, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        try
        {
            var now = DateTime.UtcNow;
            var source = await context.FacilityImportSources.SingleOrDefaultAsync(s => s.Id == sourceId, ctoken);

            if (source is null)
                return RepositoryResult.Conflict();

            source.Mapping = mapping;
            source.LastUpdatedAt = now;

            // keep-comment: only the fields the import owns are written, so an edit to anything else since the preview survives
            foreach (var facility in updates)
            {
                facility.LastUpdatedAt = now;
                var entry = context.Facilities.Attach(facility);
                entry.Property(f => f.Description).IsModified = true;
                entry.Property(f => f.Url).IsModified = true;
                entry.Property(f => f.Coordinates).IsModified = true;
                entry.Property(f => f.FacilityType).IsModified = true;
                entry.Property(f => f.SourceId).IsModified = true;
                entry.Property(f => f.SourceSnapshot).IsModified = true;
                entry.Property(f => f.LastUpdatedAt).IsModified = true;
            }

            context.Facilities.AddRange(creates);
            await context.SaveChangesAsync(ctoken);

            return RepositoryResult.Success();
        }
        catch (DbUpdateConcurrencyException ex)
        {
            _logger.LogWarning(ex, "FacilityRepository: ApplyImportAsync -> A facility was deleted while the import ran.");
            return RepositoryResult.Conflict();
        }
        catch (DbUpdateException ex) when (UniqueViolation.On(ex, "IX_Facilities_SourceId"))
        {
            _logger.LogWarning(ex, "FacilityRepository: ApplyImportAsync -> Another import created the same source facility first.");
            return RepositoryResult.Conflict();
        }
    }
}
