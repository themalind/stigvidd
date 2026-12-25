// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using WebDataContracts.RequestModels.Trail;
using WebDataContracts.ResponseModels.Trail;

namespace StigviddAPI.Controllers;

[ApiController]
[Route("api/v1/[controller]")]
public class TrailsController : StigViddController
{
    private readonly ITrailService _trailService;
    private readonly ICurrentUser _currentUser;

    public TrailsController(ITrailService trailService, ICurrentUser currentUser)
    {
        _trailService = trailService;
        _currentUser = currentUser;
    }

    [AllowAnonymous]
    [HttpGet("{identifier}")]
    public async Task<ActionResult<TrailResponse?>> GetTrailByIdentifier(
        string identifier,
        CancellationToken ctoken)
    {
        var result = await _trailService.GetTrailByIdentifierWithoutCoordinatesAsync(identifier, ctoken);

        return OkOr(result);
    }

    [AllowAnonymous]
    [HttpGet("popular")]
    public async Task<ActionResult<IReadOnlyCollection<TrailOverviewResponse?>>> GetPopularTrails(
        [FromQuery] double? latitude,
        [FromQuery] double? longitude,
        CancellationToken ctoken)
    {
        var result = await _trailService.GetPopularTrailOverviewsAsync(latitude, longitude, ctoken);

        return OkOr(result);
    }

    [AllowAnonymous]
    [HttpGet("popular-contributions")]
    public async Task<ActionResult<IReadOnlyCollection<TrailCardResponse>>> GetPopularContributedTrails(
        [FromQuery] double? latitude,
        [FromQuery] double? longitude,
        CancellationToken ctoken)
    {
        var result = await _trailService.GetPopularContributedTrailsAsync(latitude, longitude, ctoken);

        return OkOr(result);
    }

    [Authorize]
    [RequireUser]
    [HttpGet("{identifier}/like")]
    public async Task<ActionResult<TrailLikeResponse>> GetTrailLike(string identifier, CancellationToken ctoken)
    {
        var result = await _trailService.GetTrailLikeAsync(identifier, _currentUser.Identifier, ctoken);

        return OkOr(result);
    }

    [Authorize]
    [RequireUser]
    [HttpPut("{identifier}/like")]
    public Task<ActionResult<TrailLikeResponse>> LikeTrail(string identifier, CancellationToken ctoken)
    {
        return SetTrailLikeAsync(identifier, _currentUser.Identifier, true, ctoken);
    }

    [Authorize]
    [RequireUser]
    [AllowWhenBanned]
    [HttpDelete("{identifier}/like")]
    public Task<ActionResult<TrailLikeResponse>> UnlikeTrail(string identifier, CancellationToken ctoken)
    {
        return SetTrailLikeAsync(identifier, _currentUser.Identifier, false, ctoken);
    }

    private async Task<ActionResult<TrailLikeResponse>> SetTrailLikeAsync(
        string identifier,
        string userIdentifier,
        bool liked,
        CancellationToken ctoken)
    {
        var result = await _trailService.SetTrailLikeAsync(identifier, userIdentifier, liked, ctoken);

        return OkOr(result);
    }

    [AllowAnonymous]
    [HttpGet("")]
    public async Task<ActionResult<IReadOnlyCollection<TrailShortInfoResponse>>> GetAllTrails(CancellationToken ctoken)
    {
        var result = await _trailService.GetAllTrailsWithBasicInfoAsync(ctoken);

        return OkOr(result);
    }

    [AllowAnonymous]
    [HttpGet("{identifier}/coordinates")]
    public async Task<ActionResult<CoordinatesResponse?>> GetCoordinatesByTrailIdentifier(
        string identifier,
        CancellationToken ctoken)
    {
        var result = await _trailService.GetCoordinatesByTrailIdentifierAsync(identifier, ctoken);

        return OkOr(result);
    }

    [AllowAnonymous]
    [HttpGet("{identifier}/card")]
    public async Task<ActionResult<TrailCardResponse?>> GetTrailCard(
        string identifier,
        CancellationToken ctoken)
    {
        var result = await _trailService.GetTrailCardByIdentifierAsync(identifier, ctoken);

        return OkOr(result);
    }

    [AllowAnonymous]
    [AllowWhenBanned]
    [HttpPost("cards")]
    public async Task<ActionResult<IReadOnlyCollection<TrailCardResponse>>> GetTrailCards(
        [FromBody] GetTrailCardsRequest request,
        CancellationToken ctoken)
    {
        var result = await _trailService.GetTrailCardsByIdentifiersAsync(request.Identifiers, ctoken);

        return OkOr(result);
    }

    [AllowAnonymous]
    [HttpGet("markers")]
    public async Task<ActionResult<IReadOnlyCollection<TrailMarkerResponse>>> GetTrailMarkers(
               CancellationToken ctoken)
    {
        var result = await _trailService.GetAllTrailMarkersAsync(ctoken);

        return OkOr(result);
    }

    [Authorize(Policy = "AdminOnly")]
    [RequireUser]
    [HttpPost]
    [Route("create")]
    public async Task<ActionResult> AddTrail(
        [FromForm] CreateTrailRequest request,
        [FromForm] IFormFile trailSymbolImage,
        [FromForm] IFormFileCollection images,
        CancellationToken ctoken)
    {
        var result = await _trailService.AddTrailAsync(request, trailSymbolImage, images, _currentUser.Identifier, ctoken);

        if (!result.Success && result.Message != null)
        {
            return ToActionResult(result.Message);
        }

        if (result.Value == null)
        {
            return BadRequest("Trail could not be created.");
        }

        return Created($"/api/v1/trail/{result.Value.Identifier}", result.Value);
    }
}