// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Infrastructure.Enums;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using WebDataContracts.RequestModels.ContentReport;
using WebDataContracts.ResponseModels.ContentReport;

namespace StigviddAPI.Controllers;

[ApiController]
[Route("api/v1/[controller]")]
public class ContentReportsController : StigViddController
{
    private readonly IContentReportService _reportService;
    private readonly ICurrentUser _currentUser;

    public ContentReportsController(IContentReportService reportService, ICurrentUser currentUser)
    {
        _reportService = reportService;
        _currentUser = currentUser;
    }

    // Reporting stays open to a banned account: it reaches a moderator, not the public.
    [AllowWhenBanned]
    [Authorize]
    [RequireUser]
    [HttpPost]
    [Route("")]
    [ProducesResponseType(StatusCodes.Status201Created)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    [ProducesResponseType(StatusCodes.Status429TooManyRequests)]
    public async Task<ActionResult<ContentReportResponse>> CreateContentReport(
        CreateContentReportRequest request,
        CancellationToken ctoken)
    {
        var result = await _reportService.CreateAsync(_currentUser.Identifier, request, ctoken);

        if (!result.Success && result.Message != null)
        {
            return ToActionResult(result.Message);
        }

        return Created(string.Empty, result.Value);
    }

    [Authorize]
    [HttpGet]
    [Route("reasons")]
    public ActionResult<IReadOnlyCollection<string>> GetReportReasons()
    {
        return Ok(Enum.GetNames<ReportReason>());
    }
}
