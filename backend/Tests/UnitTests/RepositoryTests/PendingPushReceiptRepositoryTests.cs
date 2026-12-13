// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using AwesomeAssertions;
using Infrastructure.Data;
using Infrastructure.Data.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;

namespace UnitTests.RepositoryTests;

public class PendingPushReceiptRepositoryTests : TestBase
{
    private static readonly DateTime Now = new(2026, 12, 11, 12, 0, 0, DateTimeKind.Utc);

    private static IDbContextFactory<StigViddDbContext> SeedTokens()
    {
        return CreateSeededFactory(ctx => ctx.UserPushTokens.AddRange(
            new UserPushToken { Id = 10, UserId = 1, ExpoToken = "token-a", Platform = "ios" },
            new UserPushToken { Id = 11, UserId = 2, ExpoToken = "token-b", Platform = "android" }));
    }

    private static PendingPushReceiptRepository BuildRepo(IDbContextFactory<StigViddDbContext> factory)
    {
        return new(factory, NullLogger<PendingPushReceiptRepository>.Instance);
    }

    [Fact]
    public async Task GetDueAsync_ReturnsOnlyTicketsSentBeforeTheCutoffAndAfterTheGivenId_WithTheirToken()
    {
        var ctoken = TestContext.Current.CancellationToken;
        var factory = SeedTokens();
        var repo = BuildRepo(factory);
        await repo.AddAsync([new PushTicket(10, "old-a"), new PushTicket(11, "old-b")], Now.AddMinutes(-20), ctoken);
        await repo.AddAsync([new PushTicket(10, "fresh")], Now.AddMinutes(-5), ctoken);

        var all = (await repo.GetDueAsync(Now.AddMinutes(-15), 0, 1000, ctoken)).Value;
        all.Should().NotBeNull();
        all.Select(r => (r.TicketId, r.ExpoToken, r.UserId)).Should().BeEquivalentTo(
            [("old-a", "token-a", 1), ("old-b", "token-b", 2)]);

        var afterFirst = (await repo.GetDueAsync(Now.AddMinutes(-15), all.Min(r => r.Id), 1000, ctoken)).Value;
        afterFirst.Should().NotBeNull();
        afterFirst.Select(r => r.TicketId).Should().Equal("old-b");
    }
}
