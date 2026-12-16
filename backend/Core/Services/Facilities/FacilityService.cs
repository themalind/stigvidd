// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using System.Runtime.CompilerServices;
using Infrastructure.Data.Entities;
using Infrastructure.Enums;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;
using WebDataContracts.RequestModels.Facility;
using WebDataContracts.ResponseModels.Facility;

namespace Core.Services.Facilities;

public class FacilityService : IFacilityService
{
    private readonly IFacilityRepository _facilityRepository;
    private readonly FacilityResponseFactory _facilityResponseFactory;
    private readonly IMediaUploadService _mediaUploadService;
    private readonly IWebDavService _webDavService;
    private readonly ILogger<FacilityService> _logger;
    private readonly ICityAreaMembershipService _cityAreaMembership;
    private readonly string _presentableBaseUrl;

    public FacilityService(
        IFacilityRepository facilityRepository,
        FacilityResponseFactory facilityResponseFactory,
        IMediaUploadService mediaUploadService,
        IWebDavService webDavService,
        ILogger<FacilityService> logger,
        IConfiguration configuration,
        ICityAreaMembershipService cityAreaMembership)
    {
        _facilityRepository = facilityRepository;
        _cityAreaMembership = cityAreaMembership;
        _facilityResponseFactory = facilityResponseFactory;
        _mediaUploadService = mediaUploadService;
        _webDavService = webDavService;
        _logger = logger;
        _presentableBaseUrl = configuration["PresentableBaseUrl"]
            ?? throw new InvalidOperationException("PresentableBaseUrl configuration is missing");
    }

    public async Task<Result<AdminFacilityResponse>> CreateFacilityAsync(SaveFacilityRequest request, CancellationToken ctoken)
    {
        var facility = new Facility { Name = string.Empty };
        Apply(facility, request);

        await _facilityRepository.CreateFacilityAsync(facility, ctoken);

        await _cityAreaMembership.FacilitiesMovedAsync([facility.Id]);

        return Result.Ok(await AdminResponseAsync(facility, ctoken));
    }

    public async Task<Result<IReadOnlyCollection<FacilityResponse>>> GetAllAsync(CancellationToken ctoken)
    {
        var result = await _facilityRepository.GetAllAsync(ctoken);

        return Result.Ok(_facilityResponseFactory.Create(result));
    }

    public async Task<Result<IReadOnlyCollection<AdminFacilityResponse>>> GetAllIncludingUnmappedAsync(CancellationToken ctoken)
    {
        var result = await _facilityRepository.GetAllIncludingUnmappedAsync(ctoken);

        var areaNames = await _facilityRepository.GetAllAreaNamesAsync(ctoken);

        return Result.Ok<IReadOnlyCollection<AdminFacilityResponse>>(
            [.. result.Select(f => _facilityResponseFactory.CreateAdmin(f, areaNames.GetValueOrDefault(f.Id, [])))]);
    }

    public async Task<Result<FacilityResponse>> GetByIdentifierAsync(string identifier, CancellationToken ctoken)
    {
        var result = await _facilityRepository.GetByIdentifierAsync(identifier, ctoken);

        if (!result.IsSuccess)
            return Result.Fail<FacilityResponse>(new Message(404, $"No facility found with identifier: {identifier}"));

        return Result.Ok(_facilityResponseFactory.Create(result.Value));
    }

    public async Task<Result<AdminFacilityResponse>> UpdateFacilityAsync(string facilityIdentifier, SaveFacilityRequest request, CancellationToken ctoken)
    {
        var facility = await _facilityRepository.GetByIdentifierAsync(facilityIdentifier, ctoken);

        if (!facility.IsSuccess)
            return Result.Fail<AdminFacilityResponse>(new Message(404, $"No facility found with identifier: {facilityIdentifier}"));

        var existingFacility = facility.Value;
        Apply(existingFacility, request);

        await _facilityRepository.UpdateAsync(existingFacility, ctoken);

        await _cityAreaMembership.FacilitiesMovedAsync([existingFacility.Id]);

        return Result.Ok(await AdminResponseAsync(existingFacility, ctoken));
    }

    // keep-comment: read after FacilitiesMovedAsync, which puts a saved facility in its areas; the save already
    // keep-comment: succeeded, so a failed read shows no areas instead of failing it
    private async Task<AdminFacilityResponse> AdminResponseAsync(Facility facility, CancellationToken ctoken)
    {
        IReadOnlyCollection<string> names = [];

        try
        {
            var areaNames = await _facilityRepository.GetAreaNamesAsync([facility.Id], ctoken);
            names = areaNames.GetValueOrDefault(facility.Id, []);
        }
        catch (Exception ex) when (!ctoken.IsCancellationRequested)
        {
            _logger.LogError(ex, "FacilityService: Could not read the areas of facility {FacilityIdentifier}.", facility.Identifier);
        }

        return _facilityResponseFactory.CreateAdmin(facility, names);
    }

    private static void Apply(Facility facility, SaveFacilityRequest request)
    {
        facility.Name = request.Name.Trim();
        facility.FacilityType = MapToFacilityType(request.FacilityType);
        facility.IsAccessible = request.IsAccessible;
        facility.Coordinates = GeoPointFactory.FromLonLat(request.Longitude, request.Latitude);
        facility.Location = OrNull(request.Location);
        facility.Description = OrNull(request.Description);
        facility.Url = OrNull(request.Url);
    }

    private static string? OrNull(string value)
    {
        var trimmed = value.Trim();
        return trimmed.Length == 0 ? null : trimmed;
    }

    public async Task<Result> DeleteAsync(string facilityIdentifier, CancellationToken ctoken)
    {
        var facilityResult = await _facilityRepository.GetByIdentifierAsync(facilityIdentifier, ctoken);

        if (!facilityResult.IsSuccess)
            return Result.Fail(new Message(404, $"No facility found with identifier: {facilityIdentifier}"));

        await _facilityRepository.DeleteAsync(facilityResult.Value, ctoken);

        return Result.Ok();
    }

    public async Task<Result<IReadOnlyCollection<FacilityImageResponse>>> AddFacilityImagesAsync(
        string facilityIdentifier,
        IFormFileCollection images,
        ImageProcessingOptions options,
        CancellationToken ctoken)
    {
        var facilityResult = await _facilityRepository.GetByIdentifierAsync(facilityIdentifier, ctoken);

        if (!facilityResult.IsSuccess)
            return Result.Fail<IReadOnlyCollection<FacilityImageResponse>>(new Message(404, $"No facility found with identifier: {facilityIdentifier}"));

        var facilityImages = new List<FacilityImage>();
        RepositoryResult<IReadOnlyCollection<FacilityImage>> addResult;

        try
        {
            var uploaded = await MediaFiles.UploadAsync(_mediaUploadService, images, "facilities", options, media => facilityImages.Add(new FacilityImage
            {
                ImageUrl = media.Path,
                Width = media.Width,
                Height = media.Height,
                SizeBytes = media.SizeBytes,
            }));

            if (!uploaded)
            {
                await DeleteFilesAsync(facilityImages.Select(i => i.ImageUrl), $"Rollback of images for facility {facilityIdentifier}");
                return Result.Fail<IReadOnlyCollection<FacilityImageResponse>>(new Message(500, "Something went wrong uploading images. Try again later."));
            }

            addResult = await _facilityRepository.AddFacilityImagesAsync(facilityResult.Value.Id, facilityImages, ctoken);
        }
        catch
        {
            await DeleteFilesAsync(facilityImages.Select(i => i.ImageUrl), $"Rollback of images for facility {facilityIdentifier}");
            throw;
        }

        if (!addResult.IsSuccess)
        {
            await DeleteFilesAsync(facilityImages.Select(i => i.ImageUrl), $"Rollback of images for facility {facilityIdentifier}");
            return Result.Fail<IReadOnlyCollection<FacilityImageResponse>>(new Message(404, $"No facility found with identifier: {facilityIdentifier}"));
        }

        return Result.Ok<IReadOnlyCollection<FacilityImageResponse>>(
            [.. addResult.Value.Select(img => FacilityImageResponse.Create(
                _presentableBaseUrl, img.Identifier, img.ImageUrl,
                img.AltText, img.Caption, img.Width, img.Height, img.SizeBytes))]);
    }

    private Task DeleteFilesAsync(IEnumerable<string> urls, string context, [CallerMemberName] string operation = "")
    {
        return MediaFiles.DeleteAsync(_webDavService, _logger, urls, context, operation);
    }

    public async Task<Result> DeleteFacilityImageAsync(string imageIdentifier, CancellationToken ctoken)
    {
        var result = await _facilityRepository.DeleteFacilityImageAsync(imageIdentifier, ctoken);

        if (!result.IsSuccess)
            return Result.Fail(new Message(404, $"Image with identifier {imageIdentifier} not found."));

        return Result.Ok();
    }

    private static FacilityType MapToFacilityType(int facilityType)
    {
        return FacilityTypes.IsKnown(facilityType) ? (FacilityType)facilityType : FacilityType.None;
    }
}
