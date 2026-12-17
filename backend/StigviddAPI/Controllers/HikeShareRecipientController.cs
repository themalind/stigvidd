// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using WebDataContracts.RequestModels.HikeShare;
using WebDataContracts.ResponseModels.HikeShare;

namespace StigviddAPI.Controllers;

[ApiController]
[Route("api/v1/[controller]")]
[Authorize]
[RequireUser]
public class HikeShareRecipientController : StigViddController
{
    private readonly IHikeShareRecipientService _hikeShareRecipientService;
    private readonly ICurrentUser _currentUser;

    public HikeShareRecipientController(IHikeShareRecipientService hikeShareRecipientService, ICurrentUser currentUser)
    {
        _hikeShareRecipientService = hikeShareRecipientService;
        _currentUser = currentUser;
    }

    [HttpGet]
    [Route("")]
    public async Task<ActionResult<IReadOnlyCollection<HikeShareRecipientResponse>>> GetHikesSharedWithUser(CancellationToken ctoken)
    {
        var result = await _hikeShareRecipientService.GetAllHikesSharedWithUserAsync(_currentUser.Identifier, ctoken);

        if (!result.Success && result.Message != null)
        {
            return ToActionResult(result.Message);
        }

        return Ok(result.Value);
    }

    [HttpGet]
    [Route("incoming/{hikeIdentifier}")]
    public async Task<ActionResult<HikeShareRecipientResponse>> GetIncomingPendingShare([FromRoute] string hikeIdentifier, CancellationToken ctoken)
    {
        var result = await _hikeShareRecipientService.GetIncomingPendingShareAsync(_currentUser.Identifier, hikeIdentifier, ctoken);

        if (!result.Success && result.Message != null)
        {
            return ToActionResult(result.Message);
        }

        return Ok(result.Value);
    }

    [HttpGet]
    [Route("incoming")]
    public async Task<ActionResult<IReadOnlyCollection<HikeShareRecipientResponse>>> GetPendingShares(CancellationToken ctoken)
    {
        var result = await _hikeShareRecipientService.GetIncomingPendingSharesAsync(_currentUser.Identifier, ctoken);

        if (!result.Success && result.Message != null)
        {
            return ToActionResult(result.Message);
        }

        return Ok(result.Value);
    }

    [AllowWhenBanned]
    [HttpPut]
    [Route("accept/{hikeIdentifier}")]
    public async Task<ActionResult> AcceptSharedHike([FromRoute] string hikeIdentifier, CancellationToken ctoken)
    {
        var result = await _hikeShareRecipientService.AcceptHikeShareAsync(_currentUser.Identifier, hikeIdentifier, ctoken);

        if (!result.Success && result.Message != null)
        {
            return ToActionResult(result.Message);
        }

        return Ok();
    }

    [HttpPost]
    [Route("re-share")]
    public async Task<ActionResult> ReshareSharedHike([FromBody] ReshareSharedHikeRequest request, CancellationToken ctoken)
    {
        var result = await _hikeShareRecipientService.ReshareSharedHikeAsync(request.HikeIdentifier, _currentUser.Identifier, request.ReShareToNames, ctoken);

        if (!result.Success && result.Message != null)
        {
            return ToActionResult(result.Message);
        }

        return Ok();
    }

    [AllowWhenBanned]
    [HttpDelete]
    [Route("reject/{hikeIdentifier}")]
    public async Task<ActionResult> RejectSharedHike([FromRoute] string hikeIdentifier, CancellationToken ctoken)
    {
        var result = await _hikeShareRecipientService.RejectHikeShareAsync(_currentUser.Identifier, hikeIdentifier, ctoken);

        if (!result.Success && result.Message != null)
        {
            return ToActionResult(result.Message);
        }

        return Ok();
    }

    [AllowWhenBanned]
    [HttpDelete]
    [Route("{hikeIdentifier}")]
    public async Task<ActionResult> RemoveSharedHike([FromRoute] string hikeIdentifier, CancellationToken ctoken)
    {
        var result = await _hikeShareRecipientService.RemoveSharedHikeAsync(hikeIdentifier, _currentUser.Identifier, ctoken);

        if (!result.Success && result.Message != null)
        {
            return ToActionResult(result.Message);
        }
        return Ok();
    }
}
