// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using AwesomeAssertions;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Infrastructure;
using Moq;
using StigviddAPI.Authorization;
using StigviddAPI.Controllers;
using WebDataContracts.RequestModels.PushToken;

namespace UnitTests.ControllerTests;

public class NotificationsControllerTests
{
    private static NotificationsController BuildController(Mock<IPushNotificationService> pushServiceMock)
    {
        var currentUser = new Mock<ICurrentUser>();
        currentUser.Setup(u => u.Identifier).Returns(Utilities.Identifiers.User);

        return new NotificationsController(pushServiceMock.Object, currentUser.Object);
    }

    private static RegisterPushTokenRequest ValidRegisterRequest()
    {
        return new()
        {
            ExpoToken = "ExponentPushToken[xxxxxx]",
            Platform = "ios"
        };
    }

    // RegisterTokenAsync

    [Fact]
    public async Task RegisterTokenAsync_WhenPushServiceReturnsNotFound_Returns404()
    {
        var pushServiceMock = new Mock<IPushNotificationService>();
        pushServiceMock.Setup(p => p.RegisterTokenAsync(It.IsAny<string>(), It.IsAny<string>(), It.IsAny<string>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(Result.Fail(new Message(404, "User not found")));

        var controller = BuildController(pushServiceMock: pushServiceMock);

        var result = await controller.RegisterTokenAsync(ValidRegisterRequest(), TestContext.Current.CancellationToken);

        result.Should().BeAssignableTo<IStatusCodeActionResult>()
            .Which.StatusCode.Should().Be(404);
    }

    [Fact]
    public async Task RegisterTokenAsync_WhenPushServiceErrors_Returns500()
    {
        var pushServiceMock = new Mock<IPushNotificationService>();
        pushServiceMock.Setup(p => p.RegisterTokenAsync(It.IsAny<string>(), It.IsAny<string>(), It.IsAny<string>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(Result.Fail(new Message(500, "Internal error")));

        var controller = BuildController(pushServiceMock: pushServiceMock);

        var result = await controller.RegisterTokenAsync(ValidRegisterRequest(), TestContext.Current.CancellationToken);

        result.Should().BeAssignableTo<IStatusCodeActionResult>()
            .Which.StatusCode.Should().Be(500);
    }

    [Fact]
    public async Task RegisterTokenAsync_WhenSuccessful_ReturnsOk()
    {
        var pushServiceMock = new Mock<IPushNotificationService>();
        pushServiceMock.Setup(p => p.RegisterTokenAsync(It.IsAny<string>(), It.IsAny<string>(), It.IsAny<string>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(Result.Ok());

        var controller = BuildController(pushServiceMock: pushServiceMock);

        var result = await controller.RegisterTokenAsync(ValidRegisterRequest(), TestContext.Current.CancellationToken);

        result.Should().BeOfType<OkResult>();
    }

    // DeleteTokenAsync

    [Fact]
    public async Task DeleteTokenAsync_WhenPushServiceReturnsNotFound_Returns404()
    {
        var pushServiceMock = new Mock<IPushNotificationService>();
        pushServiceMock.Setup(p => p.UnregisterTokenAsync(It.IsAny<string>(), It.IsAny<string>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(Result.Fail(new Message(404, "Token not found")));

        var controller = BuildController(pushServiceMock: pushServiceMock);

        var result = await controller.DeleteTokenAsync("ExponentPushToken[xxx]", TestContext.Current.CancellationToken);

        result.Should().BeAssignableTo<IStatusCodeActionResult>()
            .Which.StatusCode.Should().Be(404);
    }

    [Fact]
    public async Task DeleteTokenAsync_WhenPushServiceErrors_Returns500()
    {
        var pushServiceMock = new Mock<IPushNotificationService>();
        pushServiceMock.Setup(p => p.UnregisterTokenAsync(It.IsAny<string>(), It.IsAny<string>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(Result.Fail(new Message(500, "Internal error")));

        var controller = BuildController(pushServiceMock: pushServiceMock);

        var result = await controller.DeleteTokenAsync("ExponentPushToken[xxx]", TestContext.Current.CancellationToken);

        result.Should().BeAssignableTo<IStatusCodeActionResult>()
            .Which.StatusCode.Should().Be(500);
    }

    [Fact]
    public async Task DeleteTokenAsync_WhenSuccessful_ReturnsOk()
    {
        var pushServiceMock = new Mock<IPushNotificationService>();
        pushServiceMock.Setup(p => p.UnregisterTokenAsync(It.IsAny<string>(), It.IsAny<string>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(Result.Ok());

        var controller = BuildController(pushServiceMock: pushServiceMock);

        var result = await controller.DeleteTokenAsync("ExponentPushToken[xxx]", TestContext.Current.CancellationToken);

        result.Should().BeOfType<OkResult>();
    }
}
