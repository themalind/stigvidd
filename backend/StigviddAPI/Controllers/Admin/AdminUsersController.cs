// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using WebDataContracts.RequestModels.User;

namespace StigviddAPI.Controllers.Admin;

/// <summary>
/// Banning an account: it keeps reading the app and stops being able to write to it. Barring
/// sign-in altogether is not this, and is not done from here.
/// </summary>
[ApiController]
[Route("api/v1/admin/users")]
[Authorize(Policy = "AdminOnly")]
public class AdminUsersController : StigViddController
{
    private readonly IAdminUserService _adminUserService;

    public AdminUsersController(IAdminUserService adminUserService)
    {
        _adminUserService = adminUserService;
    }

    [HttpPost("{identifier}/ban")]
    public async Task<ActionResult> BanUser(
        [FromRoute] string identifier,
        [FromBody] BanUserRequest request,
        CancellationToken ctoken)
    {
        var result = await _adminUserService.BanAsync(identifier, User.AdminName(), request.Reason, ctoken);

        return NoContentOr(result);
    }

    [HttpDelete("{identifier}/ban")]
    public async Task<ActionResult> UnbanUser([FromRoute] string identifier, CancellationToken ctoken)
    {
        var result = await _adminUserService.UnbanAsync(identifier, User.AdminName(), ctoken);

        return NoContentOr(result);
    }
}
