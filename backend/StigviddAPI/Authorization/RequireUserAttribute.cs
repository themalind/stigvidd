// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;

namespace StigviddAPI.Authorization;

// Answers 401 when the signed-in person has no account, so the action can read ICurrentUser.Identifier.
[AttributeUsage(AttributeTargets.Class | AttributeTargets.Method)]
public sealed class RequireUserAttribute : Attribute, IAsyncActionFilter
{
    public async Task OnActionExecutionAsync(ActionExecutingContext context, ActionExecutionDelegate next)
    {
        var currentUser = context.HttpContext.RequestServices.GetRequiredService<ICurrentUser>();

        if (await currentUser.FindIdentifierAsync(context.HttpContext.RequestAborted) is null)
        {
            context.Result = new UnauthorizedObjectResult("User not found");
            return;
        }

        await next();
    }
}
