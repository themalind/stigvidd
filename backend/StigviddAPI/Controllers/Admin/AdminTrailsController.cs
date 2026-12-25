// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using WebDataContracts.RequestModels.Media;
using WebDataContracts.RequestModels.Trail;
using WebDataContracts.ResponseModels.Trail;

namespace StigviddAPI.Controllers.Admin;

/// <summary>
/// Trail content management for the admin dashboard. Admin-only.
/// Every action here is resolved by the "AdminOnly" policy alone — none of them needs
/// the caller's app-side user row, and the admin dashboard never provisions one.
/// </summary>
[ApiController]
[Route("api/v1/admin/trails")]
[Authorize(Policy = "AdminOnly")]
public class AdminTrailsController : StigViddController
{
    private readonly ITrailService _trailService;

    public AdminTrailsController(ITrailService trailService)
    {
        _trailService = trailService;
    }

    [HttpGet]
    public async Task<ActionResult<IReadOnlyCollection<AdminTrailListItemResponse>>> GetAllTrails(CancellationToken ctoken)
    {
        var result = await _trailService.GetAllTrailsForAdminAsync(ctoken);

        return OkOr(result);
    }

    [HttpGet("{identifier}")]
    public async Task<ActionResult<TrailResponse?>> GetTrail(string identifier, CancellationToken ctoken)
    {
        var result = await _trailService.GetTrailForAdminAsync(identifier, ctoken);

        return OkOr(result);
    }

    [HttpGet("{identifier}/path")]
    public async Task<ActionResult<AdminTrailPathResponse>> GetTrailPath(string identifier, CancellationToken ctoken)
    {
        var result = await _trailService.GetTrailPathForAdminAsync(identifier, ctoken);

        return OkOr(result);
    }

    [HttpPut("{identifier}/verified")]
    public async Task<ActionResult> SetTrailVerified(
        string identifier,
        [FromBody] SetTrailVerifiedRequest request,
        CancellationToken ctoken)
    {
        var result = await _trailService.SetTrailVerifiedAsync(identifier, request.IsVerified, ctoken);

        return NoContentOr(result);
    }

    [HttpPut("{identifier}")]
    public async Task<ActionResult<TrailResponse?>> UpdateTrail(
        string identifier,
        [FromBody] UpdateTrailRequest request,
        CancellationToken ctoken)
    {
        var result = await _trailService.UpdateTrailAsync(request, identifier, ctoken);

        return OkOr(result);
    }

    [HttpDelete("images/{imageIdentifier}")]
    public async Task<ActionResult> DeleteTrailImage(
        string imageIdentifier,
        CancellationToken ctoken)
    {
        var result = await _trailService.DeleteTrailImageAsync(imageIdentifier, ctoken);

        return NoContentOr(result);
    }

    [HttpPost("{identifier}/images")]
    public async Task<ActionResult<IReadOnlyCollection<TrailImageResponse>>> AddTrailImages(
        string identifier,
        [FromForm] IFormFileCollection images,
        [FromForm] ImageProcessingOptionsRequest options,
        CancellationToken ctoken)
    {
        var result = await _trailService.AddTrailImagesAsync(identifier, images, options.ToOptions(), ctoken);

        return OkOr(result);
    }

    [HttpPost("{identifier}/symbol")]
    public async Task<ActionResult<TrailSymbolResponse>> SetTrailSymbol(
        string identifier,
        [FromForm] IFormFile symbol,
        [FromForm] ImageProcessingOptionsRequest options,
        CancellationToken ctoken)
    {
        var result = await _trailService.SetTrailSymbolAsync(identifier, symbol, options.ToOptions(), ctoken);

        if (!result.Success && result.Message != null)
        {
            return ToActionResult(result.Message);
        }

        if (result.Value is null)
            return ToActionResult(new Message(StatusCodes.Status500InternalServerError, "An error occurred while setting the symbol."));

        return Ok(new TrailSymbolResponse { SymbolUrl = result.Value });
    }
}
