// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using AwesomeAssertions;
using Infrastructure.Data;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Moq;
using StigviddAPI;

namespace IntegrationTests.Repositories;

// The in-memory provider ignores transactions. keep-comment: why these are not unit tests
public class AccountDeletionCommitIntegrationTests : IClassFixture<StigViddWebApplicationFactory<Program>>
{
    private const string VandrarVennen = "b2c3d4e5-f6a7-4b8c-9d0e-1f2a3b4c5d6e";

    private readonly StigViddWebApplicationFactory<Program> _factory;

    public AccountDeletionCommitIntegrationTests(StigViddWebApplicationFactory<Program> factory)
    {
        _factory = factory;
        _factory.SeedDatabase();
    }

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    private IDbContextFactory<StigViddDbContext> Db => _factory.Services.GetRequiredService<IDbContextFactory<StigViddDbContext>>();

    private async Task<RepositoryResult<DeletedAccount>> DeleteAsync(IKeycloakAdminRepository keycloak, CancellationToken ctoken)
    {
        using var scope = _factory.Services.CreateScope();

        return await new AccountDeletionRepository(
                Db,
                keycloak,
                scope.ServiceProvider.GetRequiredService<ReportableContentHandlers>(),
                scope.ServiceProvider.GetServices<IAccountDeletionStep>())
            .DeleteAccountAsync(VandrarVennen, ctoken);
    }

    private async Task<bool> ExistsAsync()
    {
        await using var context = await Db.CreateDbContextAsync(Token);

        return await context.Users.AnyAsync(u => u.Identifier == VandrarVennen, Token);
    }

    [Fact]
    public async Task DeleteAccount_WhenTheCallerHangsUpOnceTheLoginIsGone_StillRemovesTheRows()
    {
        // Arrange
        using var caller = CancellationTokenSource.CreateLinkedTokenSource(Token);
        var keycloak = new Mock<IKeycloakAdminRepository>();
        keycloak.Setup(k => k.DeleteUserAsync(It.IsAny<string>(), It.IsAny<CancellationToken>()))
            .Returns(caller.CancelAsync);

        // Act
        var result = await DeleteAsync(keycloak.Object, caller.Token);

        // Assert
        result.IsSuccess.Should().BeTrue();
        (await ExistsAsync()).Should().BeFalse();
        keycloak.Verify(k => k.DeleteUserAsync(It.IsAny<string>(), CancellationToken.None), Times.Once);
    }

    [Fact]
    public async Task DeleteAccount_WhenTheLoginCannotBeRemoved_KeepsTheRowsAndPassesTheErrorOn()
    {
        // Arrange
        var keycloak = new Mock<IKeycloakAdminRepository>();
        keycloak.Setup(k => k.DeleteUserAsync(It.IsAny<string>(), It.IsAny<CancellationToken>()))
            .ThrowsAsync(new HttpRequestException("Keycloak is down."));

        // Act
        var delete = () => DeleteAsync(keycloak.Object, Token);

        // Assert
        await delete.Should().ThrowAsync<HttpRequestException>();
        (await ExistsAsync()).Should().BeTrue();
    }
}
