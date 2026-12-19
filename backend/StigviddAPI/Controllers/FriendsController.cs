// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using WebDataContracts.RequestModels.Friend;
using WebDataContracts.ResponseModels.Friend;

namespace StigviddAPI.Controllers;

[ApiController]
[Route("api/v1/[controller]")]
[Authorize]
[RequireUser]
public class FriendsController : StigViddController
{
    private readonly IFriendService _friendService;
    private readonly IFriendProfileService _friendProfileService;
    private readonly IUserBlockService _userBlockService;
    private readonly ICurrentUser _currentUser;

    public FriendsController(IFriendService friendService, IFriendProfileService friendProfileService, IUserBlockService userBlockService, ICurrentUser currentUser)
    {
        _friendService = friendService;
        _friendProfileService = friendProfileService;
        _userBlockService = userBlockService;
        _currentUser = currentUser;
    }

    [HttpGet]
    [Route("blocks")]
    public async Task<ActionResult<IReadOnlyCollection<BlockedUserResponse>>> GetBlockedUsers(CancellationToken ctoken)
    {
        var result = await _userBlockService.GetBlockedUsersAsync(_currentUser.Identifier, ctoken);

        return OkOr(result);
    }

    [AllowWhenBanned]
    [HttpPost]
    [Route("blocks/{identifier}")]
    public async Task<ActionResult> BlockUser([FromRoute] string identifier, CancellationToken ctoken)
    {
        var result = await _userBlockService.BlockUserAsync(_currentUser.Identifier, identifier, ctoken);

        return NoContentOr(result);
    }

    [AllowWhenBanned]
    [HttpDelete]
    [Route("blocks/{identifier}")]
    public async Task<ActionResult> UnblockUser([FromRoute] string identifier, CancellationToken ctoken)
    {
        var result = await _userBlockService.UnblockUserAsync(_currentUser.Identifier, identifier, ctoken);

        return NoContentOr(result);
    }

    [HttpGet]
    [Route("")]
    public async Task<ActionResult> GetFriends(CancellationToken ctoken)
    {
        var result = await _friendService.GetFriendsAsync(_currentUser.Identifier, ctoken);

        return OkOr(result);
    }

    [HttpGet]
    [Route("{identifier}/profile")]
    public async Task<ActionResult<FriendProfileResponse>> GetFriendProfile([FromRoute] string identifier, CancellationToken ctoken)
    {
        var result = await _friendProfileService.GetProfileAsync(_currentUser.Identifier, identifier, ctoken);

        return OkOr(result);
    }

    [HttpPut]
    [Route("{identifier}/note")]
    public async Task<ActionResult> SetFriendNote([FromRoute] string identifier, [FromBody] SetFriendNoteRequest request, CancellationToken ctoken)
    {
        var result = await _friendService.SetNoteAsync(_currentUser.Identifier, identifier, request.Note, ctoken);

        return NoContentOr(result);
    }

    [HttpGet]
    [Route("requests/incoming")]
    public async Task<ActionResult> GetIncomingFriendRequests(CancellationToken ctoken)
    {
        var result = await _friendService.GetIncomingRequestsAsync(_currentUser.Identifier, ctoken);

        return OkOr(result);
    }

    [HttpGet]
    [Route("requests/outgoing")]
    public async Task<ActionResult<IReadOnlyCollection<OutgoingFriendRequestResponse>>> GetOutgoingFriendRequests(CancellationToken ctoken)
    {
        var result = await _friendService.GetOutgoingRequestsAsync(_currentUser.Identifier, ctoken);

        return OkOr(result);
    }

    [HttpPost]
    [Route("requests")]
    public async Task<ActionResult> SendFriendRequest([FromBody] SendFriendRequestRequest request, CancellationToken ctoken)
    {
        var result = await _friendService.SendFriendRequestAsync(_currentUser.Identifier, request.ReceiverNickName, ctoken);

        return NoContentOr(result);
    }

    [HttpPut]
    [Route("requests/accept/{requesterIdentifier}")]
    public async Task<ActionResult> AcceptFriendRequest(string requesterIdentifier, CancellationToken ctoken)
    {
        var result = await _friendService.AcceptFriendRequestAsync(_currentUser.Identifier, requesterIdentifier, ctoken);

        return NoContentOr(result);
    }

    [AllowWhenBanned]
    [HttpDelete]
    [Route("reject/{otherIdentifier}")]
    public async Task<ActionResult> RemoveConnection(string otherIdentifier, CancellationToken ctoken)
    {
        var result = await _friendService.RemoveConnectionAsync(_currentUser.Identifier, otherIdentifier, ctoken);

        return NoContentOr(result);
    }

    [AllowWhenBanned]
    [HttpDelete]
    [Route("{friendIdentifier}")]
    public async Task<ActionResult> RemoveFriend(string friendIdentifier, CancellationToken ctoken)
    {
        var result = await _friendService.RemoveConnectionAsync(_currentUser.Identifier, friendIdentifier, ctoken);

        return NoContentOr(result);
    }
}
