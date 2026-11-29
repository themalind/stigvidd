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
    private readonly IUserService _userService;
    private readonly ILogger<TrailObstaclesController> _logger;

    public TrailObstaclesController(ITrailObstaclesService obstaclesService, IUserService userService, ILogger<TrailObstaclesController> logger)
    {
        _obstaclesService = obstaclesService;
        _userService = userService;
        _logger = logger;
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
        var viewer = await GetAuthenticatedUserAsync(_userService, ctoken);

        var result = await _obstaclesService.GetTrailObstaclesByTrailIdentifierAsync(trailIdentifier, viewer?.Identifier, ctoken);

        if (!result.Success && result.Message != null)
        {
            _logger.LogInformation(
                "GetTrailObstacles: Failed to fetch obstacles for trail with identifier: {identifier}.", trailIdentifier);

            return ToActionResult(result.Message);
        }

        return Ok(result.Value);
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
    [HttpPost]
    [Route("")]
    public async Task<ActionResult> CreateTrailObstacle(
       TrailObstacleRequest obstacleRequest,
        CancellationToken ctoken)
    {
        var user = await GetAuthenticatedUserAsync(_userService, ctoken);

        if (user is null)
        {
            return Unauthorized("User not found");
        }

        var result = await _obstaclesService.AddTrailObstacle(
            user.Identifier,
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
            _logger.LogInformation("AddTrailObstacle: Failed to save trail obstacle for user {user}", user.Identifier);
            return ToActionResult(result.Message);
        }

        return Created();
    }

    [Authorize]
    [HttpPost]
    [Route("with-images")]
    public async Task<ActionResult<TrailObstacleResponse>> CreateTrailObstacleWithImages(
        [FromForm] CreateTrailObstacleRequest request,
        [FromForm] IFormFileCollection? images,
        CancellationToken ctoken)
    {
        var user = await GetAuthenticatedUserAsync(_userService, ctoken);

        if (user is null)
        {
            return Unauthorized("User not found");
        }

        var result = await _obstaclesService.AddTrailObstacle(
            user.Identifier,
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
            _logger.LogInformation("CreateTrailObstacleWithImages: Failed to save trail obstacle for user {user}", user.Identifier);
            return ToActionResult(result.Message);
        }

        if (result.Value == null)
        {
            return BadRequest("Obstacle could not be created.");
        }

        return StatusCode(StatusCodes.Status201Created, result.Value);
    }

    [Authorize]
    [HttpPost]
    [Route("solve/{trailObstacleIdentifier}")]
    public async Task<ActionResult> AddSolvedVote([FromRoute] string trailObstacleIdentifier, CancellationToken ctoken)
    {
        var user = await GetAuthenticatedUserAsync(_userService, ctoken);

        if (user is null)
        {
            return Unauthorized("User not found");
        }

        var result = await _obstaclesService.AddSolvedVoteAsync(user.Identifier, trailObstacleIdentifier, ctoken);

        if (!result.Success && result.Message != null)
        {
            _logger.LogInformation("AddSolvedVote: Failed to add solved vote for user: {userIdentifier}", user.Identifier);

            return ToActionResult(result.Message);
        }

        return Ok();
    }

    [Authorize]
    [HttpPut]
    [Route("{trailObstacleIdentifier}/with-images")]
    public async Task<ActionResult<TrailObstacleResponse>> UpdateTrailObstacleWithImages(
        [FromRoute] string trailObstacleIdentifier,
        [FromForm] UpdateTrailObstacleRequest request,
        [FromForm] IFormFileCollection? images,
        CancellationToken ctoken)
    {
        var user = await GetAuthenticatedUserAsync(_userService, ctoken);

        if (user is null)
        {
            return Unauthorized("User not found");
        }

        var result = await _obstaclesService.UpdateTrailObstacleWithImagesAsync(user.Identifier, trailObstacleIdentifier, request, images, ctoken);

        if (!result.Success && result.Message != null)
        {
            _logger.LogInformation("UpdateTrailObstacleWithImages: Failed to update trail obstacle for user: {userIdentifier}", user.Identifier);
            return ToActionResult(result.Message);
        }

        return Ok(result.Value);
    }

    // keep-comment: kept for app builds from before obstacle image editing
    [Authorize]
    [HttpPut]
    [Route("{trailObstacleIdentifier}")]
    public async Task<ActionResult> UpdateTrailObstacle(
        [FromRoute] string trailObstacleIdentifier,
        TrailObstacleUpdateRequest updateRequest,
        CancellationToken ctoken)
    {
        var user = await GetAuthenticatedUserAsync(_userService, ctoken);

        if (user is null)
        {
            return Unauthorized("User not found");
        }

        var result = await _obstaclesService.UpdateTrailObstacleAsync(
            user.Identifier,
            trailObstacleIdentifier,
            updateRequest.Description,
            updateRequest.IssueType,
            ctoken);

        if (!result.Success && result.Message != null)
        {
            _logger.LogInformation("UpdateTrailObstacle: Failed to update trail obstacle for user: {userIdentifier}", user.Identifier);
            return ToActionResult(result.Message);
        }

        return NoContent();
    }

    [Authorize]
    [AllowWhenBanned]
    [HttpDelete]
    [Route("solve/{trailObstacleIdentifier}")]
    public async Task<ActionResult> DeleteSolvedVoteByUserIdentifier([FromRoute] string trailObstacleIdentifier, CancellationToken ctoken)
    {
        var user = await GetAuthenticatedUserAsync(_userService, ctoken);

        if (user is null)
        {
            return Unauthorized("User not found");
        }

        var result = await _obstaclesService.DeleteSolvedVoteByUserIdentifierAsync(user.Identifier, trailObstacleIdentifier, ctoken);

        if (!result.Success && result.Message != null)
        {
            _logger.LogInformation("DeleteSolvedVoteByUserIdentifier: Failed to delete solved vote for user: {userIdentifier}", user.Identifier);

            return ToActionResult(result.Message);
        }

        return NoContent();
    }

    [Authorize]
    [AllowWhenBanned]
    [HttpDelete]
    [Route("{trailObstacleIdentifier}")]
    public async Task<ActionResult> DeleteTrailObstacle([FromRoute] string trailObstacleIdentifier, CancellationToken ctoken)
    {
        var user = await GetAuthenticatedUserAsync(_userService, ctoken);

        if (user is null)
        {
            return Unauthorized("User not found");
        }

        var result = await _obstaclesService.DeleteTrailObstacleAsync(user.Identifier, trailObstacleIdentifier, ctoken);

        if (!result.Success && result.Message != null)
        {
            _logger.LogInformation($"DeleteTrailObstacle: Failed to delete trail obstacle for user: {user.Identifier}");

            return ToActionResult(result.Message);
        }

        return NoContent();
    }
}