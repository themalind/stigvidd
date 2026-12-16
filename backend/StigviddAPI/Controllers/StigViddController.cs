// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Logging.Abstractions;
using System.Net;
using System.Security.Claims;
using WebDataContracts.ResponseModels.User;

namespace StigviddAPI.Controllers;

public abstract class StigViddController : Controller
{
    protected ActionResult ToActionResult(Message message)
    {
        var refused = message.StatusCode is >= 400 and < 500;

        if (refused)
        {
            Logger.LogInformation(
                "{Controller}: refused with {StatusCode} {Code}: {ResultMessage}",
                GetType().Name,
                message.StatusCode,
                message.Code,
                message.ResultMessage);
        }

        // Coded errors are ProblemDetails like [ApiController]'s 400s; uncoded ones stay plain strings, which shipped apps read. keep-comment: why two shapes remain
        if (refused && message.Code is not null)
        {
            var problem = new ProblemDetails { Status = message.StatusCode, Detail = message.ResultMessage };
            problem.Extensions["code"] = message.Code;

            foreach (var (key, value) in message.Details ?? new Dictionary<string, object>())
                problem.Extensions[key] = value;

            return new ObjectResult(problem)
            {
                StatusCode = message.StatusCode,
                ContentTypes = { "application/problem+json" },
            };
        }

        return message.StatusCode switch
        {
            (int)HttpStatusCode.NotFound => NotFound(message.ResultMessage),
            (int)HttpStatusCode.BadRequest => BadRequest(message.ResultMessage),
            (int)HttpStatusCode.Conflict => Conflict(message.ResultMessage),
            (int)HttpStatusCode.Unauthorized => Unauthorized(message.ResultMessage),
            (int)HttpStatusCode.Forbidden => StatusCode(StatusCodes.Status403Forbidden, message.ResultMessage),
            (int)HttpStatusCode.TooManyRequests => StatusCode(StatusCodes.Status429TooManyRequests, message.ResultMessage),
            _ => ServerError(message)
        };

    }

    private StatusCodeResult ServerError(Message message)
    {
        // keep-comment: the caller hung up, so the failure is the cancelled query and nobody reads the answer
        var level = HttpContext?.RequestAborted.IsCancellationRequested == true ? LogLevel.Debug : LogLevel.Error;

        Logger.Log(
            level,
            "{Controller}: a {StatusCode} from the service layer was returned as 500: {ResultMessage}",
            GetType().Name,
            message.StatusCode,
            message.ResultMessage);

        return StatusCode(StatusCodes.Status500InternalServerError);
    }

    protected async Task<UserResponse?> GetAuthenticatedUserAsync(
        IUserService userService,
        CancellationToken ctoken)
    {
        var subjectId = User.FindFirst(ClaimTypes.NameIdentifier)?.Value;

        if (string.IsNullOrEmpty(subjectId))
        {
            // keep-comment: Debug, since an anonymous caller on an endpoint that only optionally identifies the user is routine
            Logger.LogDebug("{Controller}: the token carries no subject id.", GetType().Name);
            return null;
        }

        var userResult = await userService.GetUserBySubjectAsync(subjectId, ctoken);

        if (userResult?.Value is null)
        {
            Logger.LogInformation(
                "{Controller}: no user found for subject {SubjectId}.",
                GetType().Name,
                subjectId);
        }

        return userResult?.Value;
    }

    private ILogger Logger =>
        HttpContext?.RequestServices?.GetService<ILogger<StigViddController>>() ?? NullLogger<StigViddController>.Instance;
}
