// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using AwesomeAssertions;
using Core.DomainEvents;
using Infrastructure.Data;
using Infrastructure.Data.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using StigviddAPI;

namespace IntegrationTests.Repositories;

// The service deletes files depending on whether these methods throw, so a hang-up at the save must not make one lie.
public class HikeCommitIntegrationTests : IClassFixture<StigViddWebApplicationFactory<Program>>, IDisposable
{
    private const int SharedHikeId = 1;
    private const string ImageUrl = "hikes/commit.jpg";

    private readonly StigViddWebApplicationFactory<Program> _factory;
    private readonly CancellationTokenSource _caller = CancellationTokenSource.CreateLinkedTokenSource(Token);

    public HikeCommitIntegrationTests(StigViddWebApplicationFactory<Program> factory)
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

    private HikeRepository Repository()
    {
        return new HikeRepository(new InterceptedContextFactory(
            _factory.Services.GetRequiredService<DbContextOptions<StigViddDbContext>>(), new HangUpBeforeTheSave(_caller)), new DomainEventSignal());
    }

    private async Task<Hike> SaveHikeAsync(int? ownerId)
    {
        var hike = new Hike
        {
            Name = "Kvällspromenad",
            GeoPath = Utilities.GeoPath((12.94, 57.72), (12.95, 57.73)),
            UserId = ownerId,
            Images = [new HikeImage { ImageUrl = ImageUrl }],
        };

        await using var context = await Db.CreateDbContextAsync(Token);
        context.Hikes.Add(hike);
        await context.SaveChangesAsync(Token);

        return hike;
    }

    private async Task<int> CountAsync<T>(Func<StigViddDbContext, IQueryable<T>> rows)
    {
        await using var context = await Db.CreateDbContextAsync(Token);
        return await rows(context).CountAsync(Token);
    }

    [Fact]
    public async Task AddHikeImage_WhenTheCallerHangsUpAtTheSave_StillSavesAndSaysSo()
    {
        // Arrange
        var image = new HikeImage { HikeId = SharedHikeId, ImageUrl = ImageUrl };

        // Act
        var add = () => Repository().AddHikeImageAsync(image, _caller.Token);

        // Assert
        await add.Should().NotThrowAsync();
        _caller.IsCancellationRequested.Should().BeTrue();
        (await CountAsync(db => db.HikeImages.Where(i => i.ImageUrl == ImageUrl))).Should().Be(1);
    }

    [Fact]
    public async Task DeleteHikeImage_WhenTheCallerHangsUpAtTheSave_StillDeletesAndSaysSo()
    {
        // Arrange
        var hike = await SaveHikeAsync(ownerId: 1);
        hike.Images.Should().NotBeNull();

        // Act
        var delete = () => Repository().DeleteHikeImageAsync(hike.Images.Single(), _caller.Token);

        // Assert
        await delete.Should().NotThrowAsync();
        _caller.IsCancellationRequested.Should().BeTrue();
        (await CountAsync(db => db.HikeImages.Where(i => i.ImageUrl == ImageUrl))).Should().Be(0);
    }

    [Fact]
    public async Task DeleteHike_WhenTheCallerHangsUpAtTheSave_StillDeletesAndReturnsTheFiles()
    {
        // Arrange
        var hike = await SaveHikeAsync(ownerId: 1);

        // Act
        var imageUrls = await Repository().DeleteHikeAsync(hike, _caller.Token);

        // Assert
        _caller.IsCancellationRequested.Should().BeTrue();
        imageUrls.Should().Equal(ImageUrl);
        (await CountAsync(db => db.Hikes.Where(h => h.Id == hike.Id))).Should().Be(0);
    }

    [Fact]
    public async Task DeleteOrphanedHikes_WhenTheCallerHangsUpAtTheSave_StillDeletesAndReturnsTheFiles()
    {
        // Arrange
        var orphan = await SaveHikeAsync(ownerId: null);

        // Act
        var imageUrls = await Repository().DeleteOrphanedHikesAsync(_caller.Token);

        // Assert
        _caller.IsCancellationRequested.Should().BeTrue();
        imageUrls.Should().Contain(ImageUrl);
        (await CountAsync(db => db.Hikes.Where(h => h.Id == orphan.Id))).Should().Be(0);
    }
}
