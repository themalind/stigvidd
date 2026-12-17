// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using System.Security.Claims;
using AwesomeAssertions;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Abstractions;
using Microsoft.AspNetCore.Mvc.Filters;
using Microsoft.AspNetCore.Routing;
using Microsoft.Extensions.Logging;
using Moq;
using StigviddAPI.Authorization;

namespace UnitTests.AuthorizationTests;

public class BannedUserWriteFilterLoggingTests
{
    private const string SubjectId = "keycloak-sub-1";

    private static async Task<(ActionExecutingContext Context, RecordingLogger<BannedUserWriteFilter> Logger)> RunAsync(Func<Result<bool>> lookup)
    {
        var userLookup = new Mock<IUserLookupService>();
        userLookup
            .Setup(s => s.IsBannedAsync(SubjectId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(lookup);

        var httpContext = new DefaultHttpContext
        {
            User = new ClaimsPrincipal(new ClaimsIdentity([new Claim(ClaimTypes.NameIdentifier, SubjectId)], "Bearer")),
        };
        httpContext.Request.Method = "POST";

        var context = new ActionExecutingContext(
            new ActionContext(httpContext, new RouteData(), new ActionDescriptor { EndpointMetadata = [] }),
            [],
            new Dictionary<string, object?>(),
            new object());

        var logger = new RecordingLogger<BannedUserWriteFilter>();
        await new BannedUserWriteFilter(userLookup.Object, logger)
            .OnActionExecutionAsync(context, () => Task.FromResult(new ActionExecutedContext(context, [], new object())));

        return (context, logger);
    }

    [Fact]
    public async Task BannedWrite_IsRefusedAndLogged()
    {
        // Act
        var (context, logger) = await RunAsync(() => Result.Ok(true));

        // Assert
        context.Result.Should().BeOfType<ObjectResult>().Which.StatusCode.Should().Be(StatusCodes.Status403Forbidden);
        var entry = logger.Entries.Should().ContainSingle().Subject;
        entry.Level.Should().Be(LogLevel.Information);
        entry.Values["SubjectId"].Should().Be(SubjectId);
        entry.Values["Method"].Should().Be("POST");
    }

    [Fact]
    public async Task WriteByAnUnbannedUser_LogsNothing()
    {
        // Act
        var (context, logger) = await RunAsync(() => Result.Ok(false));

        // Assert
        context.Result.Should().BeNull();
        logger.Entries.Should().BeEmpty();
    }

    [Fact]
    public async Task WriteWhoseBanLookupFails_IsLetThroughAndLogged()
    {
        // Arrange
        var broken = new InvalidOperationException("The database is gone.");

        // Act
        var (context, logger) = await RunAsync(() => throw broken);

        // Assert
        context.Result.Should().BeNull();
        var entry = logger.Entries.Should().ContainSingle().Subject;
        entry.Level.Should().Be(LogLevel.Error);
        entry.Exception.Should().Be(broken);
    }
}
