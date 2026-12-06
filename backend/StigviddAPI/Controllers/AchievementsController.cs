// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using WebDataContracts.RequestModels.Achievement;
using WebDataContracts.ResponseModels.Achievement;

namespace StigviddAPI.Controllers;

// keep-comment: achievements are private, so every action reads and writes only the caller's own data
[Authorize]
[AllowWhenBanned]
[ApiController]
[Route("api/v1/[controller]")]
public class AchievementsController : StigViddController
{
    private readonly IAchievementSettingsService _settingsService;
    private readonly IAchievementBadgeService _badgeService;
    private readonly ITrailProgressService _trailProgressService;
    private readonly IUserService _userService;

    public AchievementsController(
        IAchievementSettingsService settingsService,
        IAchievementBadgeService badgeService,
        ITrailProgressService trailProgressService,
        IUserService userService)
    {
        _settingsService = settingsService;
        _badgeService = badgeService;
        _trailProgressService = trailProgressService;
        _userService = userService;
    }

    // keep-comment: the caller's current lap of the trail and how often they completed it; empty while achievements are off
    [HttpGet]
    [Route("trails/{trailIdentifier}/progress")]
    public async Task<ActionResult<TrailProgressResponse>> GetTrailProgressAsync([FromRoute] string trailIdentifier, CancellationToken ctoken)
    {
        var user = await GetAuthenticatedUserAsync(_userService, ctoken);
        if (user is null)
        {
            return Unauthorized();
        }

        var result = await _trailProgressService.GetAsync(user.Identifier, trailIdentifier, ctoken);
        if (!result.Success && result.Message != null)
        {
            return ToActionResult(result.Message);
        }

        return Ok(result.Value);
    }

    // keep-comment: every badge in the catalog, unlocked or with progress; empty while achievements are off
    [HttpGet]
    public async Task<ActionResult<AchievementsResponse>> GetAchievementsAsync(CancellationToken ctoken)
    {
        var user = await GetAuthenticatedUserAsync(_userService, ctoken);
        if (user is null)
        {
            return Unauthorized();
        }

        var result = await _badgeService.GetAsync(user.Identifier, ctoken);
        if (!result.Success && result.Message != null)
        {
            return ToActionResult(result.Message);
        }

        return Ok(result.Value);
    }

    [HttpGet]
    [Route("unseen")]
    public async Task<ActionResult<AchievementsResponse>> GetUnseenAchievementsAsync(CancellationToken ctoken)
    {
        var user = await GetAuthenticatedUserAsync(_userService, ctoken);
        if (user is null)
        {
            return Unauthorized();
        }

        var result = await _badgeService.GetUnseenAsync(user.Identifier, ctoken);
        if (!result.Success && result.Message != null)
        {
            return ToActionResult(result.Message);
        }

        return Ok(result.Value);
    }

    // keep-comment: marking again keeps the first time; keys the caller does not have are ignored
    [HttpPost]
    [Route("seen")]
    public async Task<ActionResult> MarkAchievementsSeenAsync([FromBody] MarkAchievementsSeenRequest request, CancellationToken ctoken)
    {
        var user = await GetAuthenticatedUserAsync(_userService, ctoken);
        if (user is null)
        {
            return Unauthorized();
        }

        var result = await _badgeService.MarkSeenAsync(user.Identifier, request, ctoken);
        if (!result.Success && result.Message != null)
        {
            return ToActionResult(result.Message);
        }

        return NoContent();
    }

    [HttpGet]
    [Route("settings")]
    public async Task<ActionResult<AchievementSettingsResponse>> GetSettingsAsync(CancellationToken ctoken)
    {
        var user = await GetAuthenticatedUserAsync(_userService, ctoken);
        if (user is null)
        {
            return Unauthorized();
        }

        var result = await _settingsService.GetAsync(user.Identifier, ctoken);
        if (!result.Success && result.Message != null)
        {
            return ToActionResult(result.Message);
        }

        return Ok(result.Value);
    }

    // keep-comment: turning on counts the caller's old hikes; turning off keeps everything
    [HttpPut]
    [Route("settings")]
    public async Task<ActionResult<AchievementSettingsResponse>> UpdateSettingsAsync(
        [FromBody] UpdateAchievementSettingsRequest request,
        CancellationToken ctoken)
    {
        var user = await GetAuthenticatedUserAsync(_userService, ctoken);
        if (user is null)
        {
            return Unauthorized();
        }

        var result = await _settingsService.UpdateAsync(user.Identifier, request, ctoken);
        if (!result.Success && result.Message != null)
        {
            return ToActionResult(result.Message);
        }

        return Ok(result.Value);
    }

    // keep-comment: turns achievements off and deletes all of the caller's achievements data; their hikes stay
    [HttpDelete]
    public async Task<ActionResult> DeleteAllAsync(CancellationToken ctoken)
    {
        var user = await GetAuthenticatedUserAsync(_userService, ctoken);
        if (user is null)
        {
            return Unauthorized();
        }

        var result = await _settingsService.DeleteAllAsync(user.Identifier, ctoken);
        if (!result.Success && result.Message != null)
        {
            return ToActionResult(result.Message);
        }

        return NoContent();
    }
}
