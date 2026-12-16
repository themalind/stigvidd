// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using AwesomeAssertions;
using Infrastructure.Data;
using Infrastructure.Data.Entities;
using Microsoft.EntityFrameworkCore;

namespace UnitTests.RepositoryTests;

public class UserPushTokenRepositoryTests : TestBase
{
    private const string ExistingToken = "ExponentPushToken[existing-token]";
    private const int ExistingUserId = 1;

    private static IDbContextFactory<StigViddDbContext> CreateSeededFactoryWithTokens()
    {
        return CreateSeededFactory(ctx => ctx.UserPushTokens.Add(
            new UserPushToken { UserId = ExistingUserId, ExpoToken = ExistingToken, Platform = "android" }));
    }

    private static UserPushTokenRepository BuildRepo(IDbContextFactory<StigViddDbContext>? factory = null)
    {
        return new(factory ?? CreateSeededFactory());
    }

    [Fact]
    public async Task GetByTokenAndUserAsync_WhenFound_ReturnsTheToken()
    {
        var repo = BuildRepo(CreateSeededFactoryWithTokens());

        var result = await repo.GetByTokenAndUserAsync(ExistingToken, ExistingUserId, TestContext.Current.CancellationToken);

        result.Should().NotBeNull();
        result.ExpoToken.Should().Be(ExistingToken);
    }

    [Fact]
    public async Task GetByTokenAndUserAsync_WhenTokenNotFound_ReturnsNull()
    {
        var repo = BuildRepo(CreateSeededFactoryWithTokens());

        var result = await repo.GetByTokenAndUserAsync("nonexistent-token", ExistingUserId, TestContext.Current.CancellationToken);

        result.Should().BeNull();
    }

    [Fact]
    public async Task GetByTokenAndUserAsync_WhenTokenBelongsToDifferentUser_ReturnsNull()
    {
        var repo = BuildRepo(CreateSeededFactoryWithTokens());

        var result = await repo.GetByTokenAndUserAsync(ExistingToken, 999, TestContext.Current.CancellationToken);

        result.Should().BeNull();
    }

    [Fact]
    public async Task GetTokensForUsersAsync_WhenUserHasTokens_ReturnsNonEmptyList()
    {
        var repo = BuildRepo(CreateSeededFactoryWithTokens());

        var result = await repo.GetTokensForUsersAsync([ExistingUserId], TestContext.Current.CancellationToken);

        result.Should().HaveCount(1);
    }

    [Fact]
    public async Task GetTokensForUsersAsync_WhenUserHasNoTokens_ReturnsEmptyList()
    {
        var repo = BuildRepo(CreateSeededFactoryWithTokens());

        var result = await repo.GetTokensForUsersAsync([999], TestContext.Current.CancellationToken);

        result.Should().BeEmpty();
    }

    [Fact]
    public async Task UpsertAsync_WhenTokenDoesNotExist_InsertsToken()
    {
        const string newToken = "ExponentPushToken[new-token]";
        var repo = BuildRepo(CreateSeededFactory());

        await repo.UpsertAsync(ExistingUserId, newToken, "android", TestContext.Current.CancellationToken);

        var verify = await repo.GetByTokenAndUserAsync(newToken, ExistingUserId, TestContext.Current.CancellationToken);
        verify.Should().NotBeNull();
        verify.Platform.Should().Be("android");
    }

    [Fact]
    public async Task UpsertAsync_WhenTokenAlreadyExists_UpdatesPlatform()
    {
        var repo = BuildRepo(CreateSeededFactoryWithTokens());

        await repo.UpsertAsync(ExistingUserId, ExistingToken, "android", TestContext.Current.CancellationToken);

        var verify = await repo.GetByTokenAndUserAsync(ExistingToken, ExistingUserId, TestContext.Current.CancellationToken);
        verify.Should().NotBeNull();
        verify.Platform.Should().Be("android");
    }

    [Fact]
    public async Task UpsertAsync_WhenTokenBelongsToAnotherUser_MovesItToTheNewUser()
    {
        const int newUserId = 2;
        var repo = BuildRepo(CreateSeededFactoryWithTokens());

        await repo.UpsertAsync(newUserId, ExistingToken, "ios", TestContext.Current.CancellationToken);

        var newOwner = await repo.GetTokensForUsersAsync([newUserId], TestContext.Current.CancellationToken);
        newOwner.Should().ContainSingle(t => t.ExpoToken == ExistingToken);

        var oldOwner = await repo.GetTokensForUsersAsync([ExistingUserId], TestContext.Current.CancellationToken);
        oldOwner.Should().BeEmpty();
    }

    [Fact]
    public async Task DeleteByTokenAsync_WhenFound_RemovesIt()
    {
        var repo = BuildRepo(CreateSeededFactoryWithTokens());

        await repo.DeleteByTokenAsync(ExistingToken, TestContext.Current.CancellationToken);

        (await repo.GetByTokenAndUserAsync(ExistingToken, ExistingUserId, TestContext.Current.CancellationToken)).Should().BeNull();
    }

    [Fact]
    public async Task DeleteByTokenAsync_WhenNotFound_LeavesTheOthers()
    {
        var repo = BuildRepo(CreateSeededFactoryWithTokens());

        await repo.DeleteByTokenAsync("nonexistent-token", TestContext.Current.CancellationToken);

        (await repo.GetByTokenAndUserAsync(ExistingToken, ExistingUserId, TestContext.Current.CancellationToken)).Should().NotBeNull();
    }
}
