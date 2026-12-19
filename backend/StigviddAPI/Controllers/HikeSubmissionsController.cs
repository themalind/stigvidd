// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using WebDataContracts.RequestModels.HikeSubmission;
using WebDataContracts.ResponseModels.HikeSubmission;

namespace StigviddAPI.Controllers;

[ApiController]
[Route("api/v1/[controller]")]
[Authorize]
[RequireUser]
public class HikeSubmissionsController : StigViddController
{
    private readonly IHikeSubmissionService _submissionService;
    private readonly ICurrentUser _currentUser;

    public HikeSubmissionsController(IHikeSubmissionService submissionService, ICurrentUser currentUser)
    {
        _submissionService = submissionService;
        _currentUser = currentUser;
    }

    [HttpPost]
    public async Task<ActionResult<HikeSubmissionResponse>> CreateSubmission(
        [FromBody] CreateHikeSubmissionRequest request,
        CancellationToken ctoken)
    {
        var result = await _submissionService.CreateAsync(request, _currentUser.Identifier, ctoken);

        if (!result.Success && result.Message != null)
            return ToActionResult(result.Message);

        if (result.Value is null)
            return StatusCode(500);

        return Created($"/api/v1/hikesubmissions/{result.Value.Identifier}", result.Value);
    }

    [HttpGet]
    public async Task<ActionResult<IReadOnlyCollection<HikeSubmissionResponse>>> GetMySubmissions(CancellationToken ctoken)
    {
        var result = await _submissionService.GetMineAsync(_currentUser.Identifier, ctoken);

        return OkOr(result);
    }

    [AllowWhenBanned]
    [HttpDelete("{identifier}")]
    public async Task<ActionResult> WithdrawSubmission(string identifier, CancellationToken ctoken)
    {
        var result = await _submissionService.WithdrawAsync(identifier, _currentUser.Identifier, ctoken);

        return NoContentOr(result);
    }
}
