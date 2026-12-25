// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using AwesomeAssertions;
using Microsoft.Extensions.Logging.Abstractions;
using Moq;
using WebDataContracts.ResponseModels.User;

namespace UnitTests.ServiceTests;

public class AccountRegistrationServiceTests
{
    private const string SubjectId = "kc-subject-id";
    private const string UserIdentifier = "new-user";
    private const int UserId = 7;

    private readonly Mock<IKeycloakAdminRepository> _keycloak = new();
    private readonly Mock<IUserService> _users = new();
    private readonly Mock<IEmailVerificationService> _verification = new();

    public AccountRegistrationServiceTests()
    {
        _users.Setup(u => u.CheckForUsernameAsync(It.IsAny<string>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(Result.Ok(new UserNameResponse { Exists = false }));
        _keycloak.Setup(k => k.CreateUserAsync(It.IsAny<string>(), It.IsAny<string>(), It.IsAny<string>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(SubjectId);
        _users.Setup(u => u.CreateUserAsync(It.IsAny<string>(), It.IsAny<string>(), SubjectId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(Result.Ok<UserResponse?>(UserResponse.Create(UserIdentifier, "Ralf", "ralf@example.local")));
        _users.Setup(u => u.GetUserIdByIdentifierAsync(UserIdentifier, It.IsAny<CancellationToken>()))
            .ReturnsAsync(Result.Ok(UserId));
        _verification.Setup(v => v.IssueAndSendAsync(UserId, It.IsAny<string>(), It.IsAny<string>(), It.IsAny<string>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(Result.Ok());
    }

    private Task<AccountRegistrationResult> RegisterAsync(CancellationToken ctoken)
    {
        return new AccountRegistrationService(
                _keycloak.Object, _users.Object, _verification.Object, NullLogger<AccountRegistrationService>.Instance)
            .RegisterAsync("ralf@example.local", "Ralf", "a-password", "https://api.test.local", ctoken);
    }

    // The roll-back must not depend on a caller that may have hung up.
    private void VerifyTheLoginIsRemoved(Times times)
    {
        _keycloak.Verify(k => k.DeleteUserAsync(SubjectId, CancellationToken.None), times);
    }

    private void VerifyTheAccountIsRemoved(Times times)
    {
        _users.Verify(u => u.DeleteUserAsync(UserIdentifier, CancellationToken.None), times);
    }

    [Fact]
    public async Task Register_WhenEverythingWorks_RemovesNothing()
    {
        var result = await RegisterAsync(TestContext.Current.CancellationToken);

        result.Outcome.Should().Be(AccountRegistrationOutcome.Created);
        VerifyTheLoginIsRemoved(Times.Never());
        VerifyTheAccountIsRemoved(Times.Never());
    }

    [Fact]
    public async Task Register_WhenSavingTheAccountThrows_RemovesTheLoginAndPassesTheErrorOn()
    {
        // Arrange
        _users.Setup(u => u.CreateUserAsync(It.IsAny<string>(), It.IsAny<string>(), SubjectId, It.IsAny<CancellationToken>()))
            .ThrowsAsync(new InvalidOperationException("The database is gone."));

        // Act
        var register = () => RegisterAsync(TestContext.Current.CancellationToken);

        // Assert
        await register.Should().ThrowAsync<InvalidOperationException>();
        VerifyTheLoginIsRemoved(Times.Once());
    }

    [Fact]
    public async Task Register_WhenTheNicknameWasTakenMeanwhile_RemovesTheLoginAndSaysSo()
    {
        // Arrange
        _users.Setup(u => u.CreateUserAsync(It.IsAny<string>(), It.IsAny<string>(), SubjectId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(Result.Fail<UserResponse?>(new Message(409, "Taken.")));

        // Act
        var result = await RegisterAsync(TestContext.Current.CancellationToken);

        // Assert
        result.Outcome.Should().Be(AccountRegistrationOutcome.NickNameTaken);
        VerifyTheLoginIsRemoved(Times.Once());
    }

    [Fact]
    public async Task Register_WhenSendingTheVerificationThrows_RemovesTheAccountAndTheLoginAndPassesTheErrorOn()
    {
        // Arrange
        _verification.Setup(v => v.IssueAndSendAsync(UserId, It.IsAny<string>(), It.IsAny<string>(), It.IsAny<string>(), It.IsAny<CancellationToken>()))
            .ThrowsAsync(new InvalidOperationException("The database is gone."));

        // Act
        var register = () => RegisterAsync(TestContext.Current.CancellationToken);

        // Assert
        await register.Should().ThrowAsync<InvalidOperationException>();
        VerifyTheAccountIsRemoved(Times.Once());
        VerifyTheLoginIsRemoved(Times.Once());
    }

    [Fact]
    public async Task Register_WhenRemovingTheAccountFailsToo_StillRemovesTheLogin()
    {
        // Arrange
        _verification.Setup(v => v.IssueAndSendAsync(UserId, It.IsAny<string>(), It.IsAny<string>(), It.IsAny<string>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(Result.Fail(new Message(500, "No mail.")));
        _users.Setup(u => u.DeleteUserAsync(UserIdentifier, It.IsAny<CancellationToken>()))
            .ThrowsAsync(new InvalidOperationException("The database is gone."));

        // Act
        var result = await RegisterAsync(TestContext.Current.CancellationToken);

        // Assert
        result.Outcome.Should().Be(AccountRegistrationOutcome.Failed);
        VerifyTheLoginIsRemoved(Times.Once());
    }
}
