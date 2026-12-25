// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using WebDataContracts.RequestModels.PushToken;

namespace StigviddAPI.Controllers;

[Authorize]
[RequireUser]
[AllowWhenBanned]
[ApiController]
[Route("api/v1/[controller]")]
public class NotificationsController : StigViddController
{
    private readonly IPushNotificationService _pushNotificationService;
    private readonly ICurrentUser _currentUser;

    public NotificationsController(IPushNotificationService pushNotificationService, ICurrentUser currentUser)
    {
        _pushNotificationService = pushNotificationService;
        _currentUser = currentUser;
    }

    [HttpPost]
    [Route("tokens")]
    public async Task<ActionResult> RegisterTokenAsync(
        [FromBody] RegisterPushTokenRequest request,
        CancellationToken ctoken)
    {
        var result = await _pushNotificationService.RegisterTokenAsync(_currentUser.Identifier, request.ExpoToken, request.Platform, ctoken);
        if (!result.Success && result.Message != null)
            return ToActionResult(result.Message);

        return Ok();
    }

    [HttpDelete]
    [Route("tokens/{expoToken}")]
    public async Task<ActionResult> DeleteTokenAsync(
        [FromRoute] string expoToken,
        CancellationToken ctoken)
    {
        var result = await _pushNotificationService.UnregisterTokenAsync(_currentUser.Identifier, expoToken, ctoken);
        if (!result.Success && result.Message != null)
            return ToActionResult(result.Message);

        return Ok();
    }
}
