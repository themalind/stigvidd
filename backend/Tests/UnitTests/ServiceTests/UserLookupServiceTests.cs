// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using System.Linq.Expressions;
using AwesomeAssertions;
using Infrastructure.Data.Entities;
using Moq;

namespace UnitTests.ServiceTests;

public class UserLookupServiceTests
{
    private const string SubjectId = "keycloak-sub-1";

    private static UserLookupService ServiceFinding<T>(RepositoryResult<T> found)
    {
        var repository = new Mock<IUserRepository>();
        repository
            .Setup(r => r.GetUserBySubjectAsync(SubjectId, It.IsAny<Expression<Func<User, T>>>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(found);

        return new UserLookupService(repository.Object);
    }

    [Fact]
    public async Task GetIdentifierBySubject_WhenFound_ReturnsTheIdentifier()
    {
        // Act
        var result = await ServiceFinding(RepositoryResult<string>.Success("user-1"))
            .GetIdentifierBySubjectAsync(SubjectId, TestContext.Current.CancellationToken);

        // Assert
        result.Success.Should().BeTrue();
        result.Value.Should().Be("user-1");
    }

    [Fact]
    public async Task GetIdentifierBySubject_WhenNotFound_ReturnsNotFound()
    {
        // Act
        var result = await ServiceFinding(RepositoryResult<string>.NotFound())
            .GetIdentifierBySubjectAsync(SubjectId, TestContext.Current.CancellationToken);

        // Assert
        result.Message.Should().NotBeNull();
        result.Message.StatusCode.Should().Be(404);
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task IsBanned_ReturnsTheBanState(bool banned)
    {
        // Act
        var result = await ServiceFinding(RepositoryResult<bool>.Success(banned))
            .IsBannedAsync(SubjectId, TestContext.Current.CancellationToken);

        // Assert
        result.Value.Should().Be(banned);
    }

    [Fact]
    public async Task IsBanned_WithoutAnAccount_IsFalse()
    {
        // Act
        var result = await ServiceFinding(RepositoryResult<bool>.NotFound())
            .IsBannedAsync(SubjectId, TestContext.Current.CancellationToken);

        // Assert
        result.Success.Should().BeTrue();
        result.Value.Should().BeFalse();
    }
}
