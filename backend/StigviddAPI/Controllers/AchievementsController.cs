// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using WebDataContracts.RequestModels.Achievement;
using WebDataContracts.ResponseModels.Achievement;

namespace StigviddAPI.Controllers;

// keep-comment: achievements are private, so every action reads and writes only the caller's own data
[Authorize]
[RequireUser]
[AllowWhenBanned]
[ApiController]
[Route("api/v1/[controller]")]
public class AchievementsController : StigViddController
{
    private readonly IAchievementSettingsService _settingsService;
    private readonly IAchievementBadgeService _badgeService;
    private readonly ITrailProgressService _trailProgressService;
    private readonly ISharedWalkService _sharedWalkService;
    private readonly ICurrentUser _currentUser;

    public AchievementsController(
        IAchievementSettingsService settingsService,
        IAchievementBadgeService badgeService,
        ITrailProgressService trailProgressService,
        ISharedWalkService sharedWalkService,
        ICurrentUser currentUser)
    {
        _settingsService = settingsService;
        _badgeService = badgeService;
        _trailProgressService = trailProgressService;
        _sharedWalkService = sharedWalkService;
        _currentUser = currentUser;
    }

    // keep-comment: the caller's current lap of the trail and how often they completed it; empty while achievements are off
    [HttpGet]
    [Route("trails/{trailIdentifier}/progress")]
    public async Task<ActionResult<TrailProgressResponse>> GetTrailProgressAsync([FromRoute] string trailIdentifier, CancellationToken ctoken)
    {
        return OkOr(await _trailProgressService.GetAsync(_currentUser.Identifier, trailIdentifier, ctoken));
    }

    // keep-comment: the same for a hike someone has shared with the caller
    [HttpGet]
    [Route("shared-hikes/{hikeIdentifier}/progress")]
    public async Task<ActionResult<TrailProgressResponse>> GetSharedHikeProgressAsync([FromRoute] string hikeIdentifier, CancellationToken ctoken)
    {
        return OkOr(await _sharedWalkService.GetAsync(_currentUser.Identifier, hikeIdentifier, ctoken));
    }

    // keep-comment: every badge in the catalog, unlocked or with progress; empty while achievements are off
    [HttpGet]
    public async Task<ActionResult<AchievementsResponse>> GetAchievementsAsync(CancellationToken ctoken)
    {
        return OkOr(await _badgeService.GetAsync(_currentUser.Identifier, ctoken));
    }

    [HttpGet]
    [Route("unseen")]
    public async Task<ActionResult<AchievementsResponse>> GetUnseenAchievementsAsync(CancellationToken ctoken)
    {
        return OkOr(await _badgeService.GetUnseenAsync(_currentUser.Identifier, ctoken));
    }

    // keep-comment: marking again keeps the first time; keys the caller does not have are ignored
    [HttpPost]
    [Route("seen")]
    public async Task<ActionResult> MarkAchievementsSeenAsync([FromBody] MarkAchievementsSeenRequest request, CancellationToken ctoken)
    {
        return NoContentOr(await _badgeService.MarkSeenAsync(_currentUser.Identifier, request, ctoken));
    }

    [HttpGet]
    [Route("settings")]
    public async Task<ActionResult<AchievementSettingsResponse>> GetSettingsAsync(CancellationToken ctoken)
    {
        return OkOr(await _settingsService.GetAsync(_currentUser.Identifier, ctoken));
    }

    // keep-comment: turning on counts the caller's old hikes; turning off keeps everything
    [HttpPut]
    [Route("settings")]
    public async Task<ActionResult<AchievementSettingsResponse>> UpdateSettingsAsync(
        [FromBody] UpdateAchievementSettingsRequest request,
        CancellationToken ctoken)
    {
        return OkOr(await _settingsService.UpdateAsync(_currentUser.Identifier, request, ctoken));
    }

    // keep-comment: 404 for a title the caller has not unlocked, 409 while achievements are off
    [HttpPut]
    [Route("title")]
    public async Task<ActionResult<AchievementSettingsResponse>> ChooseTitleAsync(
        [FromBody] ChooseAchievementTitleRequest request,
        CancellationToken ctoken)
    {
        return OkOr(await _settingsService.ChooseTitleAsync(_currentUser.Identifier, request, ctoken));
    }

    // keep-comment: 409 while achievements are off
    [HttpPut]
    [Route("title/visibility")]
    public async Task<ActionResult<AchievementSettingsResponse>> ShowTitleToFriendsAsync(
        [FromBody] ShowAchievementTitleRequest request,
        CancellationToken ctoken)
    {
        return OkOr(await _settingsService.ShowTitleToFriendsAsync(_currentUser.Identifier, request, ctoken));
    }

    // keep-comment: turns achievements off and deletes all of the caller's achievements data; their hikes stay
    [HttpDelete]
    public async Task<ActionResult> DeleteAllAsync(CancellationToken ctoken)
    {
        return NoContentOr(await _settingsService.DeleteAllAsync(_currentUser.Identifier, ctoken));
    }
}
