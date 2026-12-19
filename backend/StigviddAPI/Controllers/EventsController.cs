// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using WebDataContracts.RequestModels.Event;
using WebDataContracts.ResponseModels.Event;

namespace StigviddAPI.Controllers;

[ApiController]
[Route("api/v1/[controller]")]
[Authorize]
public class EventsController : StigViddController
{
    private readonly IEventService _eventService;
    private readonly ICurrentUser _currentUser;

    public EventsController(IEventService eventService, ICurrentUser currentUser)
    {
        _eventService = eventService;
        _currentUser = currentUser;
    }

    [RequireUser]
    [HttpPost]
    public async Task<ActionResult<EventResponse>> CreateEvent([FromBody] CreateEventRequest request, CancellationToken ctoken)
    {
        var result = await _eventService.CreateAsync(_currentUser.Identifier, request, ctoken);

        if (!result.Success || result.Value is null)
        {
            return ToActionResult(result.Message ?? new Message(500));
        }

        return CreatedAtAction(nameof(GetEvent), new { identifier = result.Value.Identifier }, result.Value);
    }

    // Signed out sees the open feed; signed in also gets their blocks and own status. keep-comment: AllowAnonymous still authenticates a sent token
    [HttpGet]
    [AllowAnonymous]
    public async Task<ActionResult<EventPageResponse>> GetEvents([FromQuery] EventFeedQuery query, CancellationToken ctoken)
    {
        var viewerIdentifier = await _currentUser.FindIdentifierAsync(ctoken);

        var result = await _eventService.GetFeedAsync(viewerIdentifier, query, ctoken);

        if (!result.Success || result.Value is null)
        {
            return ToActionResult(result.Message ?? new Message(500));
        }

        return Ok(result.Value);
    }

    [RequireUser]
    [HttpGet]
    [Route("mine")]
    public async Task<ActionResult<EventPageResponse>> GetMyEvents([FromQuery] MyEventsQuery query, CancellationToken ctoken)
    {
        var result = await _eventService.GetMineAsync(_currentUser.Identifier, query, ctoken);

        if (!result.Success || result.Value is null)
        {
            return ToActionResult(result.Message ?? new Message(500));
        }

        return Ok(result.Value);
    }

    // The link.stigvidd.se share page reads this without a token. keep-comment: why one event route is anonymous
    [HttpGet]
    [AllowAnonymous]
    [Route("{identifier}/preview")]
    public async Task<ActionResult<EventPreviewResponse>> GetEventPreview([FromRoute] string identifier, CancellationToken ctoken)
    {
        var result = await _eventService.GetPreviewAsync(identifier, ctoken);

        if (!result.Success || result.Value is null)
        {
            return ToActionResult(result.Message ?? new Message(500));
        }

        return Ok(result.Value);
    }

    [HttpGet]
    [AllowAnonymous]
    [Route("{identifier}")]
    public async Task<ActionResult<EventResponse>> GetEvent([FromRoute] string identifier, CancellationToken ctoken)
    {
        var viewerIdentifier = await _currentUser.FindIdentifierAsync(ctoken);

        var result = await _eventService.GetAsync(viewerIdentifier, identifier, ctoken);

        if (!result.Success || result.Value is null)
        {
            return ToActionResult(result.Message ?? new Message(500));
        }

        return Ok(result.Value);
    }

    [RequireUser]
    [HttpPut]
    [Route("{identifier}")]
    public async Task<ActionResult<EventResponse>> UpdateEvent([FromRoute] string identifier, [FromBody] UpdateEventRequest request, CancellationToken ctoken)
    {
        var result = await _eventService.UpdateAsync(_currentUser.Identifier, identifier, request, ctoken);

        if (!result.Success || result.Value is null)
        {
            return ToActionResult(result.Message ?? new Message(500));
        }

        return Ok(result.Value);
    }

    [RequireUser]
    [HttpPost]
    [Route("{identifier}/cancel")]
    public async Task<ActionResult> CancelEvent([FromRoute] string identifier, CancellationToken ctoken)
    {
        return NoContentOr(await _eventService.CancelAsync(_currentUser.Identifier, identifier, ctoken));
    }

    [RequireUser]
    [HttpDelete]
    [Route("{identifier}")]
    public async Task<ActionResult> DeleteEvent([FromRoute] string identifier, CancellationToken ctoken)
    {
        return NoContentOr(await _eventService.DeleteAsync(_currentUser.Identifier, identifier, ctoken));
    }
}
