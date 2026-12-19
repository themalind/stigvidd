// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using WebDataContracts.RequestModels.Event;
using WebDataContracts.ResponseModels.Event;

namespace StigviddAPI.Controllers;

[ApiController]
[Route("api/v1/events")]
[Authorize]
[RequireUser]
public class EventParticipantsController : StigViddController
{
    private readonly IEventParticipationService _participationService;
    private readonly ICurrentUser _currentUser;

    public EventParticipantsController(IEventParticipationService participationService, ICurrentUser currentUser)
    {
        _participationService = participationService;
        _currentUser = currentUser;
    }

    [HttpPost]
    [Route("{identifier}/join")]
    public async Task<ActionResult> JoinEvent([FromRoute] string identifier, CancellationToken ctoken)
    {
        return NoContentOr(await _participationService.JoinAsync(_currentUser.Identifier, identifier, ctoken));
    }

    [HttpPost]
    [Route("{identifier}/interested")]
    public async Task<ActionResult> MarkInterested([FromRoute] string identifier, CancellationToken ctoken)
    {
        return NoContentOr(await _participationService.MarkInterestedAsync(_currentUser.Identifier, identifier, ctoken));
    }

    [AllowWhenBanned]
    [HttpDelete]
    [Route("{identifier}/interested")]
    public async Task<ActionResult> UnmarkInterested([FromRoute] string identifier, CancellationToken ctoken)
    {
        return NoContentOr(await _participationService.UnmarkInterestedAsync(_currentUser.Identifier, identifier, ctoken));
    }

    [AllowWhenBanned]
    [HttpDelete]
    [Route("{identifier}/leave")]
    public async Task<ActionResult> LeaveEvent([FromRoute] string identifier, CancellationToken ctoken)
    {
        return NoContentOr(await _participationService.LeaveAsync(_currentUser.Identifier, identifier, ctoken));
    }

    [HttpGet]
    [Route("{identifier}/participants")]
    public async Task<ActionResult<EventParticipantsResponse>> GetParticipants([FromRoute] string identifier, CancellationToken ctoken)
    {
        var result = await _participationService.GetParticipantsAsync(_currentUser.Identifier, identifier, ctoken);

        if (!result.Success || result.Value is null)
        {
            return ToActionResult(result.Message ?? new Message(500));
        }

        return Ok(result.Value);
    }

    [HttpDelete]
    [Route("{identifier}/participants/{participantIdentifier}")]
    public async Task<ActionResult> RemoveParticipant([FromRoute] string identifier, [FromRoute] string participantIdentifier, CancellationToken ctoken)
    {
        return NoContentOr(await _participationService.RemoveParticipantAsync(_currentUser.Identifier, identifier, participantIdentifier, ctoken));
    }

    [HttpPut]
    [Route("{identifier}/participants/{participantIdentifier}/role")]
    public async Task<ActionResult> SetParticipantRole(
        [FromRoute] string identifier,
        [FromRoute] string participantIdentifier,
        [FromBody] EventRoleRequest request,
        CancellationToken ctoken)
    {
        return NoContentOr(await _participationService.SetRoleAsync(_currentUser.Identifier, identifier, participantIdentifier, request, ctoken));
    }

    [AllowWhenBanned]
    [HttpPut]
    [Route("{identifier}/mute")]
    public async Task<ActionResult> SetMuted([FromRoute] string identifier, [FromBody] EventMuteRequest request, CancellationToken ctoken)
    {
        return NoContentOr(await _participationService.SetMutedAsync(_currentUser.Identifier, identifier, request, ctoken));
    }
}
