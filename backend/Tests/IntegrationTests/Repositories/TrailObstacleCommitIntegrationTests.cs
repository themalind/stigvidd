// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using AwesomeAssertions;
using Infrastructure.Data;
using Infrastructure.Data.Entities;
using Infrastructure.Enums;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using StigviddAPI;

namespace IntegrationTests.Repositories;

// The in-memory provider ignores transactions. keep-comment: why these are not unit tests
public class TrailObstacleCommitIntegrationTests : IClassFixture<StigViddWebApplicationFactory<Program>>, IDisposable
{
    private const int Obstacle1Id = 1;
    private const int ExpiredObstacleId = 4; // 40 days old
    private const int Tiveden = 1;
    private const int NaturElskaren = 1;

    private readonly StigViddWebApplicationFactory<Program> _factory;
    private readonly CancellationTokenSource _caller = CancellationTokenSource.CreateLinkedTokenSource(Token);

    public TrailObstacleCommitIntegrationTests(StigViddWebApplicationFactory<Program> factory)
    {
        _factory = factory;
        _factory.SeedDatabase();
    }

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    private IDbContextFactory<StigViddDbContext> Db => _factory.Services.GetRequiredService<IDbContextFactory<StigViddDbContext>>();

    public void Dispose()
    {
        _caller.Dispose();
        GC.SuppressFinalize(this);
    }

    private TrailObstacleRepository Repository(IInterceptor interceptor)
    {
        return new TrailObstacleRepository(
            new InterceptedContextFactory(_factory.Services.GetRequiredService<DbContextOptions<StigViddDbContext>>(), interceptor),
            _factory.Services.GetRequiredService<IConfiguration>());
    }

    private async Task<TrailObstacle?> FindAsync(int id)
    {
        await using var context = await Db.CreateDbContextAsync(Token);
        return await context.TrailObstacles.AsNoTracking().SingleOrDefaultAsync(o => o.Id == id, Token);
    }

    [Fact]
    public async Task AddTrailObstacle_WhenTheCallerHangsUpAtTheSave_StillSavesAndReturnsItWithItsReporter()
    {
        // Arrange
        var obstacle = new TrailObstacle
        {
            Description = "Stort träd över stigen",
            IssueType = TrailIssueType.FallenTree,
            TrailId = Tiveden,
            UserId = NaturElskaren,
            Images = [new TrailObstacleImage { ImageUrl = "obstacles/new.jpg" }],
        };

        // Act
        var saved = await Repository(new HangUpBeforeTheSave(_caller)).AddTrailObstacleAsync(obstacle, _caller.Token);

        // Assert
        _caller.IsCancellationRequested.Should().BeTrue();
        saved.Should().BeSameAs(obstacle);
        saved.User.Should().NotBeNull();
        (await FindAsync(saved.Id)).Should().NotBeNull();
    }

    [Fact]
    public async Task UpdateWithImages_WhenTheCallerHangsUpAtTheCommit_StillSavesAndSaysSo()
    {
        // Arrange
        var update = new TrailObstacleUpdate(Obstacle1Id, "Ändrad text", TrailIssueType.Mud, [], ["obstacles/new.jpg"], 3, DateTime.UtcNow);

        // Act
        var result = await Repository(new HangUpAtTheCommit(_caller)).UpdateTrailObstacleWithImagesAsync(update, _caller.Token);

        // Assert
        _caller.IsCancellationRequested.Should().BeTrue();
        result.IsSuccess.Should().BeTrue();
        var stored = await FindAsync(Obstacle1Id);
        stored.Should().NotBeNull();
        stored.Description.Should().Be("Ändrad text");
    }

    [Fact]
    public async Task DeleteTrailObstacle_WhenTheCallerHangsUpAtTheCommit_StillDeletesAndSaysSo()
    {
        // Arrange
        var obstacle = await FindAsync(Obstacle1Id);
        obstacle.Should().NotBeNull();

        // Act
        var delete = () => Repository(new HangUpAtTheCommit(_caller)).DeleteTrailObstacleAsync(obstacle, _caller.Token);

        // Assert
        await delete.Should().NotThrowAsync();
        _caller.IsCancellationRequested.Should().BeTrue();
        (await FindAsync(Obstacle1Id)).Should().BeNull();
    }

    [Fact]
    public async Task DeleteExpiredObstacles_WhenTheAppStopsAtTheCommit_StillDeletesAndReturnsTheFiles()
    {
        // Arrange
        await using (var context = await Db.CreateDbContextAsync(Token))
        {
            context.TrailObstacleImages.Add(new TrailObstacleImage { ImageUrl = "obstacles/expired.jpg", TrailObstacleId = ExpiredObstacleId });
            await context.SaveChangesAsync(Token);
        }

        // Act
        var deleted = await Repository(new HangUpAtTheCommit(_caller)).DeleteExpiredObstaclesAsync(_caller.Token);

        // Assert
        _caller.IsCancellationRequested.Should().BeTrue();
        deleted.ImageUrls.Should().Equal("obstacles/expired.jpg");
        (await FindAsync(ExpiredObstacleId)).Should().BeNull();
    }
}
