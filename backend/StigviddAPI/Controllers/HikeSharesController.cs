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
public class HikeSharesController : StigViddController
{
    private readonly IHikeShareService _hikeShareService;
    private readonly ICurrentUser _currentUser;

    public HikeSharesController(IHikeShareService hikeShareService, ICurrentUser currentUser)
    {
        _hikeShareService = hikeShareService;
        _currentUser = currentUser;
    }

    [HttpGet]
    [Route("outgoing")]
    public async Task<ActionResult<IReadOnlyCollection<OutgoingHikeShareResponse>>> GetOutgoingShares(CancellationToken ctoken)
    {
        var result = await _hikeShareService.GetOutgoingSharesAsync(_currentUser.Identifier, ctoken);

        if (!result.Success && result.Message != null)
        {
            return ToActionResult(result.Message);
        }

        return Ok(result.Value);
    }

    [HttpGet]
    [Route("{hikeIdentifier}")]
    public async Task<ActionResult<int>> GetHikeSharedByUserCount([FromRoute] string hikeIdentifier, CancellationToken ctoken)
    {
        var result = await _hikeShareService.GetHikeShareCountAsync(_currentUser.Identifier, hikeIdentifier, ctoken);

        if (!result.Success && result.Message != null)
        {
            return ToActionResult(result.Message);
        }

        return Ok(result.Value);
    }

    [HttpPost]
    [Route("share")]
    public async Task<ActionResult> ShareHike([FromBody] HikeShareRequest hikeShareRequest, CancellationToken ctoken)
    {
        var result = await _hikeShareService.ShareHikeAsync(_currentUser.Identifier, hikeShareRequest.HikeIdentifier, hikeShareRequest.SharedWithNames, hikeShareRequest.AllowResharing, ctoken);

        if (!result.Success && result.Message != null)
        {
            return ToActionResult(result.Message);
        }

        return Ok();
    }
}
