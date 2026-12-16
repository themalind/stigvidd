// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Infrastructure.Data;
using Infrastructure.Data.Entities;
using Infrastructure.Enums;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;

namespace Core.Repositories.Facilities;

public class FacilityRepository : RepositoryBase, IFacilityRepository
{
    private readonly ILogger<FacilityRepository> _logger;

    public FacilityRepository(IDbContextFactory<StigViddDbContext> dbContextFactory, ILogger<FacilityRepository> logger)
        : base(dbContextFactory, logger)
    {
        _logger = logger;
    }

    public Task<RepositoryResult<Facility>> CreateFacilityAsync(Facility facility, CancellationToken ctoken)
    {
        return QueryAsync(async context =>
        {
            context.Facilities.Add(facility);
            await context.SaveChangesAsync(ctoken);

            return RepositoryResult<Facility>.Success(facility);
        }, ctoken);
    }

    public Task<RepositoryResult<IReadOnlyCollection<Facility>>> GetAllAsync(CancellationToken ctoken)
    {
        return QueryAsync(async dbContext =>
        {
            // keep-comment: feeds the map markers, so a facility without coordinates is left out
            var facilities = await dbContext.Facilities
                .Where(f => f.Coordinates != null)
                .ToListAsync(ctoken);

            return RepositoryResult<IReadOnlyCollection<Facility>>.Success(facilities);
        }, ctoken);
    }

    public Task<RepositoryResult<IReadOnlyCollection<Facility>>> GetAllIncludingUnmappedAsync(CancellationToken ctoken)
    {
        return QueryAsync(async dbContext =>
        {
            var facilities = await dbContext.Facilities
                .AsNoTracking()
                .OrderBy(f => f.Name)
                .ToListAsync(ctoken);

            return RepositoryResult<IReadOnlyCollection<Facility>>.Success(facilities);
        }, ctoken);
    }

    public Task<RepositoryResult<IReadOnlyDictionary<int, IReadOnlyCollection<string>>>> GetAllAreaNamesAsync(CancellationToken ctoken)
    {
        return AreaNamesAsync(null, ctoken);
    }

    public Task<RepositoryResult<IReadOnlyDictionary<int, IReadOnlyCollection<string>>>> GetAreaNamesAsync(
        IReadOnlyCollection<int> facilityIds,
        CancellationToken ctoken)
    {
        return AreaNamesAsync(facilityIds, ctoken);
    }

    // keep-comment: only the names, so a facility list never carries the areas' boundary polygons; null reads every facility's
    private Task<RepositoryResult<IReadOnlyDictionary<int, IReadOnlyCollection<string>>>> AreaNamesAsync(
        IReadOnlyCollection<int>? facilityIds,
        CancellationToken ctoken)
    {
        return QueryAsync(async dbContext =>
        {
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

            return RepositoryResult<IReadOnlyDictionary<int, IReadOnlyCollection<string>>>.Success(names);
        }, ctoken);
    }

    public Task<RepositoryResult<Facility>> GetByIdentifierAsync(string identifier, CancellationToken ctoken)
    {
        return QueryAsync(async context =>
        {
            var facility = await context.Facilities
                .AsNoTracking()
                .FirstOrDefaultAsync(x => x.Identifier == identifier, ctoken);

            return facility is null
             ? RepositoryResult<Facility>.NotFound()
             : RepositoryResult<Facility>.Success(facility);
        }, ctoken);
    }

    public Task<RepositoryResult<Facility>> UpdateAsync(Facility facility, CancellationToken ctoken)
    {
        return QueryAsync(async context =>
        {
            facility.LastUpdatedAt = DateTime.UtcNow;

            context.Facilities.Update(facility);
            await context.SaveChangesAsync(ctoken);

            return RepositoryResult<Facility>.Success(facility);
        }, ctoken);
    }

    public Task<RepositoryResult> DeleteAsync(Facility facility, CancellationToken ctoken)
    {
        return QueryAsync(async context =>
        {
            context.Facilities.Remove(facility);
            await context.SaveChangesAsync(ctoken);

            return RepositoryResult.Success();
        }, ctoken);
    }

    public Task<RepositoryResult<IReadOnlyCollection<FacilityImage>>> AddFacilityImagesAsync(int facilityId, IReadOnlyCollection<FacilityImage> images, CancellationToken ctoken)
    {
        return QueryAsync(async context =>
        {
            var facilityExists = await context.Facilities.AnyAsync(f => f.Id == facilityId, ctoken);

            if (!facilityExists)
                return RepositoryResult<IReadOnlyCollection<FacilityImage>>.NotFound();

            foreach (var image in images)
                image.FacilityId = facilityId;

            context.FacilityImages.AddRange(images);
            await context.SaveChangesAsync(ctoken);

            return RepositoryResult<IReadOnlyCollection<FacilityImage>>.Success(images);
        }, ctoken);
    }

    public Task<RepositoryResult> DeleteFacilityImageAsync(string imageIdentifier, CancellationToken ctoken)
    {
        return QueryAsync(async context =>
        {
            var image = await context.FacilityImages
                .FirstOrDefaultAsync(img => img.Identifier == imageIdentifier, ctoken);

            if (image is null)
                return RepositoryResult.NotFound();

            context.FacilityImages.Remove(image);
            await context.SaveChangesAsync(ctoken);

            return RepositoryResult.Success();
        }, ctoken);
    }

    public Task<RepositoryResult<IReadOnlyCollection<Facility>>> GetImportCandidatesAsync(
        string sourceName, FacilityType facilityType, CancellationToken ctoken)
    {
        return QueryAsync(async context =>
        {
            var prefix = sourceName + ":";
            var facilities = await context.Facilities
                .AsNoTracking()
                .Where(f => f.SourceId != null
                    ? f.SourceId.StartsWith(prefix)
                    : (f.FacilityType & facilityType) != 0)
                .ToListAsync(ctoken);

            return RepositoryResult<IReadOnlyCollection<Facility>>.Success(facilities);
        }, ctoken);
    }

    public Task<RepositoryResult> ApplyImportAsync(
        int sourceId, string mapping, IReadOnlyCollection<Facility> creates, IReadOnlyCollection<Facility> updates, CancellationToken ctoken)
    {
        return QueryAsync(async context =>
        {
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
        }, ctoken);
    }
}
