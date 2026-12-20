// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using AwesomeAssertions;
using Microsoft.AspNetCore.Mvc;
using StigviddAPI.Controllers;

namespace UnitTests.ControllerTests;

public class StigViddControllerAnswerTests
{
    private sealed class ProbeController : StigViddController
    {
        public ActionResult CreatedFrom(Result<string?> result)
        {
            return AnswerOr(result, value => Created("/api/v1/things/1", value));
        }

        public ActionResult EmptyFrom(Result result)
        {
            return EmptyOkOr(result);
        }
    }

    [Fact]
    public void AnswerOr_ForAValue_GivesTheActionsOwnAnswer()
    {
        // Arrange
        var controller = new ProbeController();

        // Act
        var answer = controller.CreatedFrom(Result.Ok<string?>("thing"));

        // Assert
        var created = answer.Should().BeOfType<CreatedResult>().Subject;
        created.Location.Should().Be("/api/v1/things/1");
        created.Value.Should().Be("thing");
    }

    [Fact]
    public void AnswerOr_ForAFailure_GivesTheServicesStatusAndText()
    {
        // Arrange
        var controller = new ProbeController();

        // Act
        var answer = controller.CreatedFrom(Result.Fail<string?>(new Message(409, "Already there.")));

        // Assert
        var refused = answer.Should().BeAssignableTo<ObjectResult>().Subject;
        refused.StatusCode.Should().Be(409);
        refused.Value.Should().Be("Already there.");
    }

    [Fact]
    public void AnswerOr_ForASuccessWithoutAValue_Answers500()
    {
        // Arrange
        var controller = new ProbeController();

        // Act
        var answer = controller.CreatedFrom(Result.Ok<string?>(null));

        // Assert
        answer.Should().BeOfType<StatusCodeResult>().Which.StatusCode.Should().Be(500);
    }

    [Fact]
    public void EmptyOkOr_ForASuccess_Answers200WithoutABody()
    {
        // Arrange
        var controller = new ProbeController();

        // Act
        var answer = controller.EmptyFrom(Result.Ok());

        // Assert
        answer.Should().BeOfType<OkResult>();
    }
}
