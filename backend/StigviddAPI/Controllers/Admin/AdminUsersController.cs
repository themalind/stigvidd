// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using WebDataContracts.RequestModels.User;
using WebDataContracts.ResponseModels.Admin;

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

    // keep-comment: a POST so the query, which may be an e-mail address, never lands in a URL or an access log
    [HttpPost("lookup")]
    public async Task<ActionResult<List<AdminUserMatchResponse>>> FindUsers([FromBody] FindUserRequest request, CancellationToken ctoken)
    {
        return OkOr(await _adminUserService.FindAsync(request, ctoken));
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
