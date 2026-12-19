// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using WebDataContracts.RequestModels.Event;
using WebDataContracts.ResponseModels.Event;

namespace StigviddAPI.Controllers;

// The literal "invitations" segment outranks {identifier} in routing, so these never reach EventsController. keep-comment: pinned by an integration test
[ApiController]
[Route("api/v1/events")]
[Authorize]
[RequireUser]
public class EventInvitationsController : StigViddController
{
    private readonly IEventInvitationService _invitationService;
    private readonly ICurrentUser _currentUser;

    public EventInvitationsController(IEventInvitationService invitationService, ICurrentUser currentUser)
    {
        _invitationService = invitationService;
        _currentUser = currentUser;
    }

    [HttpPost]
    [Route("{identifier}/invite")]
    public async Task<ActionResult> Invite([FromRoute] string identifier, [FromBody] EventInviteRequest request, CancellationToken ctoken)
    {
        return NoContentOr(await _invitationService.InviteAsync(_currentUser.Identifier, identifier, request, ctoken));
    }

    [HttpGet]
    [Route("invitations")]
    public async Task<ActionResult<IReadOnlyList<EventInvitationResponse>>> GetInvitations(CancellationToken ctoken)
    {
        var result = await _invitationService.GetPendingAsync(_currentUser.Identifier, ctoken);

        if (!result.Success || result.Value is null)
        {
            return ToActionResult(result.Message ?? new Message(500));
        }

        return Ok(result.Value);
    }

    [HttpPost]
    [Route("invitations/{identifier}/accept")]
    public async Task<ActionResult> AcceptInvitation([FromRoute] string identifier, CancellationToken ctoken)
    {
        return NoContentOr(await _invitationService.AcceptAsync(_currentUser.Identifier, identifier, ctoken));
    }

    [AllowWhenBanned]
    [HttpDelete]
    [Route("invitations/{identifier}")]
    public async Task<ActionResult> DeclineInvitation([FromRoute] string identifier, CancellationToken ctoken)
    {
        return NoContentOr(await _invitationService.DeclineAsync(_currentUser.Identifier, identifier, ctoken));
    }

    [AllowWhenBanned]
    [HttpDelete]
    [Route("{identifier}/invitations/{inviteeIdentifier}")]
    public async Task<ActionResult> RevokeInvitation([FromRoute] string identifier, [FromRoute] string inviteeIdentifier, CancellationToken ctoken)
    {
        return NoContentOr(await _invitationService.RevokeAsync(_currentUser.Identifier, identifier, inviteeIdentifier, ctoken));
    }
}
