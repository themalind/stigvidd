// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using WebDataContracts.ResponseModels.Achievement;

namespace StigviddAPI.Controllers.Admin;

[ApiController]
[Route("api/v1/admin/users/{identifier}/achievements")]
[Authorize(Policy = "AdminOnly")]
public class AdminUserAchievementsController : StigViddController
{
    private readonly IAchievementAdminService _achievementAdminService;

    public AdminUserAchievementsController(IAchievementAdminService achievementAdminService)
    {
        _achievementAdminService = achievementAdminService;
    }

    [HttpGet]
    public async Task<ActionResult<AdminUserAchievementsResponse>> GetAchievements([FromRoute] string identifier, CancellationToken ctoken)
    {
        var result = await _achievementAdminService.GetAsync(identifier, ctoken);

        if (!result.Success && result.Message != null)
        {
            return ToActionResult(result.Message);
        }

        return Ok(result.Value);
    }

    [HttpPost("recalculate")]
    public async Task<ActionResult<AdminUserAchievementsResponse>> RecalculateAchievements([FromRoute] string identifier, CancellationToken ctoken)
    {
        var result = await _achievementAdminService.RecalculateAsync(identifier, ctoken);

        if (!result.Success && result.Message != null)
        {
            return ToActionResult(result.Message);
        }

        return Ok(result.Value);
    }
}
