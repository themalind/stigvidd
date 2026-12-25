// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using WebDataContracts.ResponseModels.Event;

namespace StigviddAPI.Controllers;

[ApiController]
[Route("api/v1/events")]
[Authorize]
[RequireUser]
public class EventImageController : StigViddController
{
    private readonly IEventImageService _imageService;
    private readonly ICurrentUser _currentUser;

    public EventImageController(IEventImageService imageService, ICurrentUser currentUser)
    {
        _imageService = imageService;
        _currentUser = currentUser;
    }

    [HttpPost]
    [Route("{identifier}/image")]
    public async Task<ActionResult<EventImageResponse>> SetImage([FromRoute] string identifier, IFormFile image, [FromForm] double? focusY, CancellationToken ctoken)
    {
        var result = await _imageService.SetImageAsync(_currentUser.Identifier, identifier, image, focusY, ctoken);

        if (!result.Success || result.Value is null)
        {
            return ToActionResult(result.Message ?? new Message(500));
        }

        return StatusCode(StatusCodes.Status201Created, result.Value);
    }

    [HttpDelete]
    [Route("{identifier}/image")]
    public async Task<ActionResult> DeleteImage([FromRoute] string identifier, CancellationToken ctoken)
    {
        return NoContentOr(await _imageService.DeleteImageAsync(_currentUser.Identifier, identifier, ctoken));
    }
}
