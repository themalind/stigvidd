// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using WebDataContracts.RequestModels.Hike;
using WebDataContracts.ResponseModels.Hike;

namespace StigviddAPI.Controllers;

[ApiController]
[Route("api/v1/[controller]")]
[Authorize]
[RequireUser]
public class HikesController : StigViddController
{
    private readonly IHikeService _hikeService;
    private readonly ICurrentUser _currentUser;

    public HikesController(IHikeService hikeService, ICurrentUser currentUser)
    {
        _hikeService = hikeService;
        _currentUser = currentUser;
    }

    [HttpGet("{hikeIdentifier}")]
    public async Task<ActionResult<HikeResponse>> GetHikeByIdentifier(
        string hikeIdentifier,
        CancellationToken ctoken
    )
    {
        var result = await _hikeService.GetHikeByIdentifierAsync(hikeIdentifier, _currentUser.Identifier, ctoken);

        if (!result.Success && result.Message != null)
        {
            return ToActionResult(result.Message);
        }

        return Ok(result.Value);
    }

    [HttpGet]
    public async Task<ActionResult<IReadOnlyCollection<HikeResponse>>> GetHikes(
        [FromQuery] string? createdBy,
        CancellationToken ctoken)
    {
        // keep-comment: hikes are private, so a caller lists only their own whatever createdBy says
        if (createdBy is not null && createdBy != _currentUser.Identifier)
        {
            return StatusCode(StatusCodes.Status403Forbidden);
        }

        var result = await _hikeService.GetHikesAsync(_currentUser.Identifier, ctoken);

        if (!result.Success && result.Message != null)
        {
            return ToActionResult(result.Message);
        }

        return Ok(result.Value);
    }

    [AllowWhenBanned]
    [HttpPost]
    public async Task<ActionResult<HikeResponse>> CreateHike(
        [FromBody] CreateHikeRequest request,
        CancellationToken ctoken)
    {
        var result = await _hikeService.CreateHikeAsync(request, _currentUser.Identifier, ctoken);

        if (!result.Success && result.Message != null)
        {
            return ToActionResult(result.Message);
        }

        if (result.Value is null)
            return StatusCode(500);

        return Created($"/api/v1/hikes/{result.Value.Identifier}", result.Value);
    }

    [HttpPut]
    [Route("{hikeIdentifier}")]
    public async Task<ActionResult<HikeResponse>> UpdateHike(
        [FromRoute] string hikeIdentifier,
        [FromBody] UpdateHikeRequest request,
        CancellationToken ctoken)
    {
        var result = await _hikeService.UpdateHikeAsync(
            hikeIdentifier,
            _currentUser.Identifier,
            request.Name,
            request.Description,
            request.GettingThere,
            request.ParkingInfo, ctoken);

        if (!result.Success && result.Message != null)
        {
            return ToActionResult(result.Message);
        }

        return Ok(result.Value);
    }

    [AllowWhenBanned]
    [HttpDelete]
    [Route("{hikeIdentifier}")]
    public async Task<ActionResult> DeleteHike(
        string hikeIdentifier,
        CancellationToken ctoken)
    {
        var result = await _hikeService.DeleteHikeAsync(hikeIdentifier, _currentUser.Identifier, ctoken);

        if (!result.Success && result.Message != null)
        {
            return ToActionResult(result.Message);
        }

        return NoContent();
    }

    [HttpPost("{hikeIdentifier}/images")]
    public async Task<ActionResult<HikeImageResponse>> AddHikeImage(
        [FromRoute] string hikeIdentifier,
        IFormFile image,
        CancellationToken ctoken)
    {
        var result = await _hikeService.AddHikeImageAsync(hikeIdentifier, _currentUser.Identifier, image, ctoken);

        if (!result.Success && result.Message != null)
        {
            return ToActionResult(result.Message);
        }

        if (result.Value is null)
            return StatusCode(500);

        return Created($"/api/v1/hikes/{hikeIdentifier}/images/{result.Value.Identifier}", result.Value);
    }

    [AllowWhenBanned]
    [HttpDelete("{hikeIdentifier}/images/{imageIdentifier}")]
    public async Task<ActionResult> DeleteHikeImage(
        [FromRoute] string hikeIdentifier,
        [FromRoute] string imageIdentifier,
        CancellationToken ctoken)
    {
        var result = await _hikeService.DeleteHikeImageAsync(hikeIdentifier, imageIdentifier, _currentUser.Identifier, ctoken);

        if (!result.Success && result.Message != null)
        {
            return ToActionResult(result.Message);
        }

        return NoContent();
    }
}