// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Infrastructure.Data.Entities;
using WebDataContracts.RequestModels.Municipality;
using WebDataContracts.ResponseModels.Municipality;

namespace Core.Services.Municipalities;

public class MunicipalityService : IMunicipalityService
{
    private readonly IMunicipalityRepository _municipalityRepository;
    private readonly MunicipalityResponseFactory _responseFactory;

    public MunicipalityService(IMunicipalityRepository municipalityRepository, MunicipalityResponseFactory responseFactory)
    {
        _municipalityRepository = municipalityRepository;
        _responseFactory = responseFactory;
    }

    public async Task<Result<IReadOnlyCollection<MunicipalityResponse>>> GetAllAsync(CancellationToken ctoken)
    {
        var municipalities = await _municipalityRepository.GetAllAsync(ctoken);

        return Result.Ok<IReadOnlyCollection<MunicipalityResponse>>(municipalities.Select(_responseFactory.Create).ToList());
    }

    public async Task<Result<MunicipalityResponse>> CreateAsync(CreateMunicipalityRequest request, CancellationToken ctoken)
    {
        var name = request.Name.Trim();
        var municipality = new Municipality { Name = name, Slug = Slug.From(name) };

        var result = await _municipalityRepository.CreateAsync(municipality, ctoken);

        if (!result.IsSuccess)
            return Result.Fail<MunicipalityResponse>(new Message(409, $"{name} already exists."));

        var created = result.Value;

        return Result.Ok(_responseFactory.Create(created));
    }
}
