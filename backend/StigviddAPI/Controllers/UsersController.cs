// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using WebDataContracts.RequestModels.User;
using WebDataContracts.ResponseModels.Friend;
using WebDataContracts.ResponseModels.User;

namespace StigviddAPI.Controllers;

[Authorize]
[AllowWhenBanned]
[ApiController]
[Route("/api/v1/[controller]")]
public class UsersController : StigViddController
{
    private readonly IUserService _userService;
    private readonly ICurrentUser _currentUser;
    private readonly ILogger<UsersController> _logger;

    public UsersController(IUserService userService, ICurrentUser currentUser, ILogger<UsersController> logger)
    {
        _userService = userService;
        _currentUser = currentUser;
        _logger = logger;
    }

    [HttpPost]
    [Route("create")]
    public async Task<ActionResult<UserResponse?>> CreateUser(
        [FromBody] CreateUserRequest createUserRequest,
              CancellationToken ctoken)
    {
        var subjectId = RequestLoggingMiddleware.SubjectId(User);
        if (string.IsNullOrEmpty(subjectId))
        {
            _logger.LogInformation("UsersController: CreateUser -> the token carries no subject id.");
            return Unauthorized("Subject id not found in token.");
        }

        var result = await _userService.CreateUserAsync(createUserRequest.Email, createUserRequest.NickName, subjectId, ctoken);

        if (!result.Success && result.Message != null)
        {
            return ToActionResult(result.Message);
        }

        if (result.Value is null)
            return StatusCode(500);

        return Created($"{result.Value.Identifier}", result.Value);
    }

    [HttpGet]
    [Route("")]
    public async Task<ActionResult<UserResponse?>> GetStigViddUser(
       CancellationToken ctoken)
    {
        var subjectId = RequestLoggingMiddleware.SubjectId(User);
        if (string.IsNullOrEmpty(subjectId))
        {
            _logger.LogInformation("UsersController: GetStigViddUser -> the token carries no subject id.");
            return Unauthorized("Subject id not found in token.");
        }

        var result = await _userService.GetUserBySubjectAsync(subjectId, ctoken);

        if (!result.Success && result.Message != null)
        {
            return ToActionResult(result.Message);
        }
        return Ok(result.Value);
    }

    [RequireUser]
    [HttpGet]
    [Route("favorites")]
    public async Task<ActionResult<IReadOnlyCollection<UserFavoritesTrailResponse>>> GetAuthenticatedUsersFavorites(
              CancellationToken ctoken)
    {
        var result = await _userService.GetFavoritesByUserIdentifierAsync(_currentUser.Identifier, ctoken);

        if (!result.Success && result.Message != null)
        {
            return ToActionResult(result.Message);
        }

        return Ok(result.Value);
    }

    [RequireUser]
    [HttpGet]
    [Route("wishlist")]
    public async Task<ActionResult<IReadOnlyCollection<UserWishlistTrailResponse>>> GetAuthenticatedUsersWishList(
           CancellationToken ctoken)
    {
        var result = await _userService.GetWishListByUserIdentifierAsync(_currentUser.Identifier, ctoken);

        if (!result.Success && result.Message != null)
        {
            return ToActionResult(result.Message);
        }

        return Ok(result.Value);
    }

    [RequireUser]
    [HttpGet]
    [Route("check-username")]
    public async Task<ActionResult<UserNameResponse>> CheckUsername([FromQuery] CheckUsernameRequest request, CancellationToken ctoken)
    {
        var result = await _userService.CheckForUsername(request.Username, ctoken);

        if (!result.Success && result.Message != null)
        {
            return ToActionResult(result.Message);
        }

        return Ok(result.Value);
    }

    [RequireUser]
    [HttpPost]
    [Route("favorites")]
    public async Task<ActionResult<UserFavoritesTrailResponse?>> AddTrailToUserFavoritesList(
       [FromBody] AddToUserFavoritesRequest favoriteRequest,
       CancellationToken ctoken)
    {
        var result = await _userService.AddTrailToUserFavoritesListAsync(_currentUser.Identifier, favoriteRequest.TrailIdentifier, ctoken);

        if (!result.Success && result.Message != null)
        {
            return ToActionResult(result.Message);
        }

        return Created($"{favoriteRequest.TrailIdentifier}", result.Value);
    }

    [RequireUser]
    [HttpPost]
    [Route("wishlist")]
    public async Task<ActionResult<UserWishlistTrailResponse?>> AddTrailToUserWishList(
      [FromBody] AddToUserWishlistRequest addToUserWishlistRequest,
      CancellationToken ctoken)
    {
        var result = await _userService.AddTrailToUserWishListAsync(_currentUser.Identifier, addToUserWishlistRequest.TrailIdentifier, ctoken);

        if (!result.Success && result.Message != null)
        {
            return ToActionResult(result.Message);
        }

        return Created($"{addToUserWishlistRequest.TrailIdentifier}", result.Value);
    }

    [RequireUser]
    [HttpGet]
    [Route("search")]
    public async Task<ActionResult<IReadOnlyCollection<SearchFriendResultResponse>>> SearchForUserByUsername([FromQuery] CheckUsernameRequest request, CancellationToken ctoken)
    {
        var result = await _userService.FindUsersByNickNameAsync(request.Username, _currentUser.Identifier, ctoken);

        if (!result.Success && result.Message != null)
        {
            return ToActionResult(result.Message);
        }

        if (result.Value is null)
            return NotFound();

        return Ok(result.Value);
    }

    [RequireUser]
    [HttpDelete]
    [Route("favorites/{trailIdentifier}")]
    public async Task<ActionResult> RemoveTrailFromUserFavoritesList(
      [FromRoute] RemoveFromUserFavoriteRequest request,
      CancellationToken ctoken)
    {
        var result = await _userService.RemoveTrailFromUserFavoritesListAsync(_currentUser.Identifier, request.TrailIdentifier, ctoken);

        if (!result.Success && result.Message != null)
        {
            return ToActionResult(result.Message);
        }

        return NoContent();
    }

    [RequireUser]
    [HttpDelete]
    [Route("wishlist/{trailIdentifier}")]
    public async Task<ActionResult> RemoveTrailFromUserWishList(
      [FromRoute] RemoveFromUserwishListRequest request,
      CancellationToken ctoken)
    {
        var result = await _userService.RemoveTrailFromUserWishListAsync(_currentUser.Identifier, request.TrailIdentifier, ctoken);

        if (!result.Success && result.Message != null)
        {
            return ToActionResult(result.Message);
        }

        return NoContent();
    }

    [RequireUser]
    [HttpDelete]
    [Route("delete")]
    public async Task<ActionResult> DeleteUser(
      CancellationToken ctoken)
    {
        var result = await _userService.DeleteUserAsync(_currentUser.Identifier, ctoken);

        if (!result.Success && result.Message != null)
        {
            return ToActionResult(result.Message);
        }

        return NoContent();
    }
}
