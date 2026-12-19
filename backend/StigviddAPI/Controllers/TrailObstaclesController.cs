// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Infrastructure.Enums;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using WebDataContracts.RequestModels.TrailObstacle;
using WebDataContracts.ResponseModels.TrailObstacle;


namespace StigviddAPI.Controllers;

[ApiController]
[Route("api/v1/[controller]")]
public class TrailObstaclesController : StigViddController
{
    private readonly ITrailObstaclesService _obstaclesService;
    private readonly ICurrentUser _currentUser;

    public TrailObstaclesController(ITrailObstaclesService obstaclesService, ICurrentUser currentUser)
    {
        _obstaclesService = obstaclesService;
        _currentUser = currentUser;
    }

    [AllowAnonymous]
    [HttpGet]
    [Route("trail/{trailIdentifier}")]
    public async Task<ActionResult<IReadOnlyCollection<TrailObstacleResponse>>> GetTrailObstacles(
         [FromRoute] string trailIdentifier,
        CancellationToken ctoken)
    {
        // AllowAnonymous skips authorization, not authentication, so a signed-in reader is
        // still known here and gets their blocks applied.
        var viewerIdentifier = await _currentUser.FindIdentifierAsync(ctoken);

        var result = await _obstaclesService.GetTrailObstaclesByTrailIdentifierAsync(trailIdentifier, viewerIdentifier, ctoken);

        return OkOr(result);
    }

    [AllowAnonymous]
    [HttpGet]
    [Route("issue-types")]
    public ActionResult<IReadOnlyCollection<string>> GetTrailObstacleIssueTypes()
    {
        return Ok(Enum.GetNames<TrailIssueType>());
    }

    // keep-comment: kept for app builds from before obstacle images; current builds use it for text-only reports too
    [Authorize]
    [RequireUser]
    [HttpPost]
    [Route("")]
    public async Task<ActionResult> CreateTrailObstacle(
       TrailObstacleRequest obstacleRequest,
        CancellationToken ctoken)
    {
        var result = await _obstaclesService.AddTrailObstacle(
            _currentUser.Identifier,
            obstacleRequest.TrailIdentifier,
            obstacleRequest.Description,
            obstacleRequest.IssueType,
            obstacleRequest.IncidentLongitude,
            obstacleRequest.IncidentLatitude,
            obstacleRequest.ClientRequestId,
            null,
            ctoken);

        if (!result.Success && result.Message != null)
        {
            return ToActionResult(result.Message);
        }

        return Created();
    }

    [Authorize]
    [RequireUser]
    [HttpPost]
    [Route("with-images")]
    public async Task<ActionResult<TrailObstacleResponse>> CreateTrailObstacleWithImages(
        [FromForm] CreateTrailObstacleRequest request,
        [FromForm] IFormFileCollection? images,
        CancellationToken ctoken)
    {
        var result = await _obstaclesService.AddTrailObstacle(
            _currentUser.Identifier,
            request.TrailIdentifier,
            request.Description,
            request.IssueType,
            request.IncidentLongitude,
            request.IncidentLatitude,
            request.ClientRequestId,
            images,
            ctoken);

        if (!result.Success && result.Message != null)
        {
            return ToActionResult(result.Message);
        }

        if (result.Value == null)
        {
            return BadRequest("Obstacle could not be created.");
        }

        return StatusCode(StatusCodes.Status201Created, result.Value);
    }

    [Authorize]
    [RequireUser]
    [HttpPost]
    [Route("solve/{trailObstacleIdentifier}")]
    public async Task<ActionResult> AddSolvedVote([FromRoute] string trailObstacleIdentifier, CancellationToken ctoken)
    {
        var result = await _obstaclesService.AddSolvedVoteAsync(_currentUser.Identifier, trailObstacleIdentifier, ctoken);

        if (!result.Success && result.Message != null)
        {
            return ToActionResult(result.Message);
        }

        return Ok();
    }

    [Authorize]
    [RequireUser]
    [HttpPut]
    [Route("{trailObstacleIdentifier}/with-images")]
    public async Task<ActionResult<TrailObstacleResponse>> UpdateTrailObstacleWithImages(
        [FromRoute] string trailObstacleIdentifier,
        [FromForm] UpdateTrailObstacleRequest request,
        [FromForm] IFormFileCollection? images,
        CancellationToken ctoken)
    {
        var result = await _obstaclesService.UpdateTrailObstacleWithImagesAsync(_currentUser.Identifier, trailObstacleIdentifier, request, images, ctoken);

        return OkOr(result);
    }

    // keep-comment: kept for app builds from before obstacle image editing
    [Authorize]
    [RequireUser]
    [HttpPut]
    [Route("{trailObstacleIdentifier}")]
    public async Task<ActionResult> UpdateTrailObstacle(
        [FromRoute] string trailObstacleIdentifier,
        TrailObstacleUpdateRequest updateRequest,
        CancellationToken ctoken)
    {
        var result = await _obstaclesService.UpdateTrailObstacleAsync(
            _currentUser.Identifier,
            trailObstacleIdentifier,
            updateRequest.Description,
            updateRequest.IssueType,
            ctoken);

        return NoContentOr(result);
    }

    [Authorize]
    [RequireUser]
    [AllowWhenBanned]
    [HttpDelete]
    [Route("solve/{trailObstacleIdentifier}")]
    public async Task<ActionResult> DeleteSolvedVoteByUserIdentifier([FromRoute] string trailObstacleIdentifier, CancellationToken ctoken)
    {
        var result = await _obstaclesService.DeleteSolvedVoteByUserIdentifierAsync(_currentUser.Identifier, trailObstacleIdentifier, ctoken);

        return NoContentOr(result);
    }

    [Authorize]
    [RequireUser]
    [AllowWhenBanned]
    [HttpDelete]
    [Route("{trailObstacleIdentifier}")]
    public async Task<ActionResult> DeleteTrailObstacle([FromRoute] string trailObstacleIdentifier, CancellationToken ctoken)
    {
        var result = await _obstaclesService.DeleteTrailObstacleAsync(_currentUser.Identifier, trailObstacleIdentifier, ctoken);

        return NoContentOr(result);
    }
}