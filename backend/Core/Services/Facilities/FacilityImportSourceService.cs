// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Infrastructure.Data.Entities;
using WebDataContracts.RequestModels.Facility;
using WebDataContracts.ResponseModels.Facility;

namespace Core.Services.Facilities;

public class FacilityImportSourceService : IFacilityImportSourceService
{
    private readonly IFacilityImportSourceRepository _sourceRepository;
    private readonly IMunicipalityRepository _municipalityRepository;
    private readonly FacilityImportSourceResponseFactory _responseFactory;

    public FacilityImportSourceService(
        IFacilityImportSourceRepository sourceRepository,
        IMunicipalityRepository municipalityRepository,
        FacilityImportSourceResponseFactory responseFactory)
    {
        _sourceRepository = sourceRepository;
        _municipalityRepository = municipalityRepository;
        _responseFactory = responseFactory;
    }

    public async Task<Result<IReadOnlyCollection<FacilityImportSourceResponse>>> GetAllAsync(CancellationToken ctoken)
    {
        var sources = await _sourceRepository.GetAllAsync(ctoken);

        return Result.Ok<IReadOnlyCollection<FacilityImportSourceResponse>>(sources.Select(_responseFactory.Create).ToList());
    }

    public async Task<Result<FacilityImportSourceResponse>> CreateAsync(CreateFacilityImportSourceRequest request, CancellationToken ctoken)
    {
        var municipality = await _municipalityRepository.GetByIdentifierAsync(request.MunicipalityIdentifier, ctoken);

        if (!municipality.IsSuccess)
            return Result.Fail<FacilityImportSourceResponse>(new Message(400, "Choose a municipality from the list."));

        var found = municipality.Value;

        var name = request.Name.Trim();
        var slug = Slug.From(name);
        var source = new FacilityImportSource
        {
            MunicipalityId = found.Id,
            Name = name,
            Slug = slug,
            Key = FacilitySourceIds.KeyFor(found.Slug, slug),
        };

        var result = await _sourceRepository.CreateAsync(source, ctoken);

        if (!result.IsSuccess)
            return Result.Fail<FacilityImportSourceResponse>(new Message(409, $"{found.Name} already has a data source called {name}, or one whose name differs only in case or punctuation."));

        var created = result.Value;

        created.Municipality = found;

        return Result.Ok(_responseFactory.Create(created));
    }
}
