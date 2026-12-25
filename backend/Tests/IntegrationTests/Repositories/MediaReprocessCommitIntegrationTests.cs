// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using AwesomeAssertions;
using Infrastructure.Data;
using Infrastructure.Data.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using StigviddAPI;

namespace IntegrationTests.Repositories;

// The in-memory provider ignores transactions. keep-comment: why this is not a unit test
public class MediaReprocessCommitIntegrationTests : IClassFixture<StigViddWebApplicationFactory<Program>>
{
    private const string OldFile = "trails/before.jpg";

    private readonly StigViddWebApplicationFactory<Program> _factory;

    public MediaReprocessCommitIntegrationTests(StigViddWebApplicationFactory<Program> factory)
    {
        _factory = factory;
        _factory.SeedDatabase();
    }

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    [Fact]
    public async Task MarkSucceeded_WhenTheReadAfterTheSaveFails_LeavesTheRowOnTheOldFile()
    {
        // Arrange
        var image = new TrailImage { TrailId = 1, ImageUrl = OldFile };
        var item = new MediaReprocessItem { MediaIdentifier = image.Identifier, OwnerType = "Trail" };
        await using (var seed = await Db.CreateDbContextAsync(Token))
        {
            seed.TrailImages.Add(image);
            seed.MediaReprocessJobs.Add(new MediaReprocessJob { OptionsJson = "{}", Items = [item] });
            await seed.SaveChangesAsync(Token);
        }

        var repository = new MediaReprocessRepository(new InterceptedContextFactory(
            _factory.Services.GetRequiredService<DbContextOptions<StigViddDbContext>>(), new FailAfterTheSave()));

        // Act
        var mark = () => repository.MarkSucceededAsync(item.Id, OldFile, "trails/after.webp", 10, 10, 100, Token);

        // Assert
        await mark.Should().ThrowAsync<InvalidOperationException>();
        await using var context = await Db.CreateDbContextAsync(Token);
        (await context.TrailImages.AsNoTracking().SingleAsync(i => i.Id == image.Id, Token)).ImageUrl.Should().Be(OldFile);
    }

    private IDbContextFactory<StigViddDbContext> Db => _factory.Services.GetRequiredService<IDbContextFactory<StigViddDbContext>>();
}
