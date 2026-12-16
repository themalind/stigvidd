// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using AwesomeAssertions;
using Infrastructure.Data;
using Infrastructure.Data.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.Extensions.DependencyInjection;
using StigviddAPI;

namespace IntegrationTests.Repositories;

// The in-memory provider ignores transactions. keep-comment: why these are not unit tests
public class ReviewCommitIntegrationTests : IClassFixture<StigViddWebApplicationFactory<Program>>
{
    private const int Review1Id = 1;
    private const int Tiveden = 1;
    private const int NaturElskaren = 1; // has not reviewed Tiveden

    private readonly StigViddWebApplicationFactory<Program> _factory;

    public ReviewCommitIntegrationTests(StigViddWebApplicationFactory<Program> factory)
    {
        _factory = factory;
        _factory.SeedDatabase();
    }

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    private IDbContextFactory<StigViddDbContext> Db => _factory.Services.GetRequiredService<IDbContextFactory<StigViddDbContext>>();

    private sealed class HangUpAfterTheSave(CancellationTokenSource caller) : SaveChangesInterceptor
    {
        public override async ValueTask<int> SavedChangesAsync(
            SaveChangesCompletedEventData eventData, int result, CancellationToken cancellationToken = default)
        {
            await caller.CancelAsync();
            return result;
        }
    }

    private ReviewRepository Repository(IInterceptor interceptor)
    {
        return new ReviewRepository(new InterceptedContextFactory(
            _factory.Services.GetRequiredService<DbContextOptions<StigViddDbContext>>(), interceptor));
    }

    private static Review NewReview()
    {
        return new Review { Rating = 4M, TrailId = Tiveden, UserId = NaturElskaren };
    }

    private async Task<bool> IsStoredAsync()
    {
        await using var context = await Db.CreateDbContextAsync(Token);

        return await context.Reviews.AnyAsync(r => r.TrailId == Tiveden && r.UserId == NaturElskaren, Token);
    }

    [Fact]
    public async Task AddReview_WhenItFailsAfterTheSave_StoresNothing()
    {
        // Arrange
        using var caller = CancellationTokenSource.CreateLinkedTokenSource(Token);
        var repository = Repository(new HangUpAfterTheSave(caller));

        // Act
        var add = () => repository.AddReviewAsync(NewReview(), caller.Token);

        // Assert
        await add.Should().ThrowAsync<OperationCanceledException>();
        (await IsStoredAsync()).Should().BeFalse();
    }

    [Fact]
    public async Task AddReview_WhenTheCallerHangsUpAtTheCommit_StillSavesAndSaysSo()
    {
        // Arrange
        using var caller = CancellationTokenSource.CreateLinkedTokenSource(Token);
        var repository = Repository(new HangUpAtTheCommit(caller));

        // Act
        var result = await repository.AddReviewAsync(NewReview(), caller.Token);

        // Assert
        caller.IsCancellationRequested.Should().BeTrue();
        result.IsSuccess.Should().BeTrue();
        (await IsStoredAsync()).Should().BeTrue();
    }

    [Fact]
    public async Task DeleteReview_WhenTheCallerHangsUpAtTheCommit_StillDeletesAndSaysSo()
    {
        // Arrange
        using var caller = CancellationTokenSource.CreateLinkedTokenSource(Token);
        var repository = Repository(new HangUpAtTheCommit(caller));
        await using var context = await Db.CreateDbContextAsync(Token);
        var review = await context.Reviews.AsNoTracking().SingleAsync(r => r.Id == Review1Id, Token);

        // Act
        var delete = () => repository.DeleteReviewAsync(review, caller.Token);

        // Assert
        await delete.Should().NotThrowAsync();
        caller.IsCancellationRequested.Should().BeTrue();
        (await context.Reviews.AnyAsync(r => r.Id == Review1Id, Token)).Should().BeFalse();
    }

    [Fact]
    public async Task UpdateReview_WhenTheCallerHangsUpAtTheCommit_StillSavesAndSaysSo()
    {
        // Arrange
        using var caller = CancellationTokenSource.CreateLinkedTokenSource(Token);
        var repository = Repository(new HangUpAtTheCommit(caller));

        // Act
        var result = await repository.UpdateReviewAsync(
            new ReviewUpdate(Review1Id, "Ändrad text", 2M, [], [], 3, DateTime.UtcNow), caller.Token);

        // Assert
        caller.IsCancellationRequested.Should().BeTrue();
        result.IsSuccess.Should().BeTrue();

        await using var context = await Db.CreateDbContextAsync(Token);
        (await context.Reviews.SingleAsync(r => r.Id == Review1Id, Token)).TrailReview.Should().Be("Ändrad text");
    }
}
