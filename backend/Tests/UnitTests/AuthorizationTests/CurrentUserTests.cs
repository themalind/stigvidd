// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using System.Security.Claims;
using AwesomeAssertions;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Logging;
using Moq;
using StigviddAPI.Authorization;

namespace UnitTests.AuthorizationTests;

public class CurrentUserTests
{
    private const string SubjectId = "keycloak-sub-1";

    private readonly Mock<IUserLookupService> _userLookup = new();
    private readonly RecordingLogger<CurrentUser> _logger = new();

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    private CurrentUser Build(string? subjectId = SubjectId)
    {
        var identity = subjectId is null
            ? new ClaimsIdentity()
            : new ClaimsIdentity([new Claim(ClaimTypes.NameIdentifier, subjectId)], "Bearer");
        var httpContext = new DefaultHttpContext { User = new ClaimsPrincipal(identity) };

        return new CurrentUser(new HttpContextAccessor { HttpContext = httpContext }, _userLookup.Object, _logger);
    }

    private void LookupGives(Result<string> result)
    {
        _userLookup.Setup(s => s.GetIdentifierBySubjectAsync(SubjectId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(result);
    }

    private void VerifyLookups(Times times)
    {
        _userLookup.Verify(s => s.GetIdentifierBySubjectAsync(It.IsAny<string>(), It.IsAny<CancellationToken>()), times);
    }

    [Fact]
    public async Task FindIdentifier_AskedTwice_LooksUpOnceAndFillsIdentifier()
    {
        // Arrange
        LookupGives(Result.Ok("user-1"));
        var currentUser = Build();

        // Act
        await currentUser.FindIdentifierAsync(Token);
        var identifier = await currentUser.FindIdentifierAsync(Token);

        // Assert
        identifier.Should().Be("user-1");
        currentUser.Identifier.Should().Be("user-1");
        VerifyLookups(Times.Once());
    }

    [Fact]
    public async Task FindIdentifier_WhenThePersonHasNoAccount_IsNullLooksUpOnceAndLogsIt()
    {
        // Arrange
        LookupGives(Result.Fail<string>(new Message(404, "User not found.")));
        var currentUser = Build();

        // Act
        await currentUser.FindIdentifierAsync(Token);
        var identifier = await currentUser.FindIdentifierAsync(Token);

        // Assert
        identifier.Should().BeNull();
        VerifyLookups(Times.Once());
        var entry = _logger.Entries.Should().ContainSingle().Subject;
        entry.Level.Should().Be(LogLevel.Information);
        entry.Values["SubjectId"].Should().Be(SubjectId);
    }

    [Fact]
    public async Task FindIdentifier_WhenNobodyIsSignedIn_IsNullWithoutALookup()
    {
        // Act
        var identifier = await Build(subjectId: null).FindIdentifierAsync(Token);

        // Assert
        identifier.Should().BeNull();
        VerifyLookups(Times.Never());
    }

    [Fact]
    public void Identifier_BeforeTheLookup_Throws()
    {
        // Arrange
        var currentUser = Build();

        // Act
        var read = () => currentUser.Identifier;

        // Assert
        read.Should().Throw<InvalidOperationException>().WithMessage("*RequireUser*");
    }
}
