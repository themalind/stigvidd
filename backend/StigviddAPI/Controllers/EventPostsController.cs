// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using StigviddAPI.Extensions;
using WebDataContracts.RequestModels.Event;
using WebDataContracts.ResponseModels.Event;

namespace StigviddAPI.Controllers;

// The literal "posts" segment outranks {identifier} in routing, so posts/{postIdentifier} never reaches an event route. keep-comment: pinned by an integration test
[ApiController]
[Route("api/v1/events")]
[Authorize]
[RequireUser]
public class EventPostsController : StigViddController
{
    private readonly IEventBoardService _boardService;
    private readonly ICurrentUser _currentUser;

    public EventPostsController(IEventBoardService boardService, ICurrentUser currentUser)
    {
        _boardService = boardService;
        _currentUser = currentUser;
    }

    [HttpGet]
    [Route("{identifier}/posts")]
    public async Task<ActionResult<EventBoardResponse>> GetPosts([FromRoute] string identifier, [FromQuery] EventBoardQuery query, CancellationToken ctoken)
    {
        var result = await _boardService.GetBoardAsync(_currentUser.Identifier, identifier, query, ctoken);

        if (!result.Success || result.Value is null)
        {
            return ToActionResult(result.Message ?? new Message(500));
        }

        return Ok(result.Value);
    }

    [HttpPost]
    [Route("{identifier}/posts")]
    [EnableRateLimiting(RateLimitingExtensions.EventPosts)]
    public async Task<ActionResult<EventPostResponse>> CreatePost([FromRoute] string identifier, [FromBody] EventPostRequest request, CancellationToken ctoken)
    {
        var result = await _boardService.CreatePostAsync(_currentUser.Identifier, identifier, request, ctoken);

        if (!result.Success || result.Value is null)
        {
            return ToActionResult(result.Message ?? new Message(500));
        }

        return StatusCode(StatusCodes.Status201Created, result.Value);
    }

    [AllowWhenBanned]
    [HttpPut]
    [Route("{identifier}/posts/read")]
    public async Task<ActionResult> MarkPostsRead([FromRoute] string identifier, [FromBody] EventPostsReadRequest request, CancellationToken ctoken)
    {
        return NoContentOr(await _boardService.MarkReadAsync(_currentUser.Identifier, identifier, request, ctoken));
    }

    [HttpPut]
    [Route("posts/{postIdentifier}")]
    public async Task<ActionResult<EventPostResponse>> UpdatePost([FromRoute] string postIdentifier, [FromBody] EventPostRequest request, CancellationToken ctoken)
    {
        var result = await _boardService.UpdatePostAsync(_currentUser.Identifier, postIdentifier, request, ctoken);

        if (!result.Success || result.Value is null)
        {
            return ToActionResult(result.Message ?? new Message(500));
        }

        return Ok(result.Value);
    }

    [AllowWhenBanned]
    [HttpDelete]
    [Route("posts/{postIdentifier}")]
    public async Task<ActionResult> DeletePost([FromRoute] string postIdentifier, CancellationToken ctoken)
    {
        return NoContentOr(await _boardService.DeletePostAsync(_currentUser.Identifier, postIdentifier, ctoken));
    }

    [HttpPut]
    [Route("posts/{postIdentifier}/pin")]
    public async Task<ActionResult> SetPostPinned([FromRoute] string postIdentifier, [FromBody] EventPostPinRequest request, CancellationToken ctoken)
    {
        return NoContentOr(await _boardService.SetPinnedAsync(_currentUser.Identifier, postIdentifier, request, ctoken));
    }
}
