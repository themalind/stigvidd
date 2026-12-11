// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using AwesomeAssertions;
using Infrastructure.Data;
using Infrastructure.Data.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using StigviddAPI;

namespace IntegrationTests.Repositories;

// ExecuteDelete and the cascade from UserPushTokens, which the unit tests' in-memory provider cannot run. keep-comment: why these are not unit tests
public class PendingPushReceiptRepositoryIntegrationTests : IClassFixture<StigViddWebApplicationFactory<Program>>
{
    private static readonly DateTime Now = new(2026, 12, 11, 12, 0, 0, DateTimeKind.Utc);

    private readonly StigViddWebApplicationFactory<Program> _factory;

    public PendingPushReceiptRepositoryIntegrationTests(StigViddWebApplicationFactory<Program> factory)
    {
        _factory = factory;
        _factory.SeedDatabase();
    }

    private async Task<(int TokenA, int TokenB)> SeedTokensAsync(IDbContextFactory<StigViddDbContext> dbFactory, string prefix)
    {
        await using var db = await dbFactory.CreateDbContextAsync(TestContext.Current.CancellationToken);
        var a = new UserPushToken { UserId = 1, ExpoToken = $"{prefix}-a", Platform = "ios" };
        var b = new UserPushToken { UserId = 2, ExpoToken = $"{prefix}-b", Platform = "android" };
        db.UserPushTokens.AddRange(a, b);
        await db.SaveChangesAsync(TestContext.Current.CancellationToken);
        return (a.Id, b.Id);
    }

    [Fact]
    public async Task DeletingThePushToken_DeletesItsPendingReceipts()
    {
        var ctoken = TestContext.Current.CancellationToken;
        using var scope = _factory.Services.CreateScope();
        var dbFactory = scope.ServiceProvider.GetRequiredService<IDbContextFactory<StigViddDbContext>>();
        var repo = scope.ServiceProvider.GetRequiredService<IPendingPushReceiptRepository>();
        var tokens = scope.ServiceProvider.GetRequiredService<IUserPushTokenRepository>();
        var (a, b) = await SeedTokensAsync(dbFactory, "cascade");
        await repo.AddAsync([new PushTicket(a, "cascade-ticket-a"), new PushTicket(b, "cascade-ticket-b")], Now, ctoken);

        await tokens.DeleteByTokenAsync("cascade-a", ctoken);

        await using var db = await dbFactory.CreateDbContextAsync(ctoken);
        (await db.PendingPushReceipts.Where(r => r.TicketId.StartsWith("cascade-")).Select(r => r.TicketId).ToListAsync(ctoken))
            .Should().Equal("cascade-ticket-b");
    }

    [Fact]
    public async Task DeleteAsyncAndDeleteSentBeforeAsync_RemoveOnlyTheirRows()
    {
        var ctoken = TestContext.Current.CancellationToken;
        using var scope = _factory.Services.CreateScope();
        var dbFactory = scope.ServiceProvider.GetRequiredService<IDbContextFactory<StigViddDbContext>>();
        var repo = scope.ServiceProvider.GetRequiredService<IPendingPushReceiptRepository>();
        var (a, b) = await SeedTokensAsync(dbFactory, "delete");
        await repo.AddAsync([new PushTicket(a, "delete-day-old")], Now.AddHours(-25), ctoken);
        await repo.AddAsync([new PushTicket(a, "delete-read"), new PushTicket(b, "delete-kept")], Now, ctoken);
        int readId;
        await using (var lookup = await dbFactory.CreateDbContextAsync(ctoken))
            readId = await lookup.PendingPushReceipts.Where(r => r.TicketId == "delete-read").Select(r => r.Id).SingleAsync(ctoken);

        (await repo.DeleteAsync([readId], ctoken)).Value.Should().Be(1);
        (await repo.DeleteSentBeforeAsync(Now.AddHours(-24), ctoken)).Value.Should().Be(1);

        await using var db = await dbFactory.CreateDbContextAsync(ctoken);
        (await db.PendingPushReceipts.Where(r => r.TicketId.StartsWith("delete-")).Select(r => r.TicketId).ToListAsync(ctoken))
            .Should().Equal("delete-kept");
    }
}
