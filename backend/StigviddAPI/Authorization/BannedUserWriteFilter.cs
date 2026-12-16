// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;
using System.Security.Claims;

namespace StigviddAPI.Authorization;

/// <summary>
/// A ban is read-only, and this is where that is enforced: every write by a banned account is
/// refused with 403 unless the endpoint carries <see cref="AllowWhenBannedAttribute"/>.
/// </summary>
public class BannedUserWriteFilter : IAsyncActionFilter
{
    private static readonly string[] ReadMethods = ["GET", "HEAD", "OPTIONS", "TRACE"];

    private readonly IUserRepository _userRepository;
    private readonly ILogger<BannedUserWriteFilter> _logger;

    public BannedUserWriteFilter(IUserRepository userRepository, ILogger<BannedUserWriteFilter> logger)
    {
        _userRepository = userRepository;
        _logger = logger;
    }

    public async Task OnActionExecutionAsync(ActionExecutingContext context, ActionExecutionDelegate next)
    {
        if (await IsBannedWriteAsync(context))
        {
            context.Result = new ObjectResult("account-banned") { StatusCode = StatusCodes.Status403Forbidden };
            return;
        }

        await next();
    }

    private async Task<bool> IsBannedWriteAsync(ActionExecutingContext context)
    {
        if (ReadMethods.Contains(context.HttpContext.Request.Method))
            return false;

        if (context.ActionDescriptor.EndpointMetadata.OfType<AllowWhenBannedAttribute>().Any())
            return false;

        var subjectId = context.HttpContext.User.FindFirst(ClaimTypes.NameIdentifier)?.Value;

        if (string.IsNullOrEmpty(subjectId))
            return false;

        if (!await IsBannedAsync(subjectId, context.HttpContext.RequestAborted))
            return false;

        _logger.LogInformation(
            "BannedUserWriteFilter: refused {Method} {Endpoint} for banned subject {SubjectId}.",
            context.HttpContext.Request.Method,
            RequestLoggingMiddleware.RouteTemplate(context.HttpContext) ?? "unmatched",
            subjectId);

        return true;
    }

    // A failed lookup lets the write through; a database blip must not stop every user writing.
    private async Task<bool> IsBannedAsync(string subjectId, CancellationToken ctoken)
    {
        try
        {
            var result = await _userRepository.GetUserBySubjectAsync(
                subjectId, u => u.Bans.Any(b => b.LiftedAt == null), ctoken);

            return result.IsSuccess && result.Value;
        }
        catch (Exception ex) when (!ctoken.IsCancellationRequested)
        {
            _logger.LogError(ex, "BannedUserWriteFilter: could not read the ban state for subject {SubjectId}.", subjectId);
            return false;
        }
    }
}
