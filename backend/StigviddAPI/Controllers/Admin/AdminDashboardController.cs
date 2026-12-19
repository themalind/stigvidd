// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using WebDataContracts.ResponseModels.Admin;

namespace StigviddAPI.Controllers.Admin;

[ApiController]
[Route("api/v1/admin/dashboard")]
[Authorize(Policy = "AdminOnly")]
public class AdminDashboardController : StigViddController
{
    private readonly IAdminDashboardService _dashboardService;

    public AdminDashboardController(IAdminDashboardService dashboardService)
    {
        _dashboardService = dashboardService;
    }

    [HttpGet]
    public async Task<ActionResult<AdminDashboardResponse>> GetDashboard(CancellationToken ctoken)
    {
        var result = await _dashboardService.GetDashboardAsync(ctoken);

        return OkOr(result);
    }

    [HttpGet("attention")]
    public async Task<ActionResult<AdminAttentionResponse>> GetAttention(CancellationToken ctoken)
    {
        var result = await _dashboardService.GetAttentionAsync(ctoken);

        return OkOr(result);
    }
}
