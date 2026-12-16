// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using AwesomeAssertions;
using Infrastructure.Data;
using Infrastructure.Data.Entities;
using Infrastructure.Enums;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging.Abstractions;
using StigviddAPI;

namespace IntegrationTests.Repositories;

// A save whose files depend on its outcome must not be cancelled halfway.
public class TrailCommitIntegrationTests : IClassFixture<StigViddWebApplicationFactory<Program>>, IDisposable
{
    private const int FirstId = 1;

    private readonly StigViddWebApplicationFactory<Program> _factory;
    private readonly CancellationTokenSource _caller = CancellationTokenSource.CreateLinkedTokenSource(Token);

    public TrailCommitIntegrationTests(StigViddWebApplicationFactory<Program> factory)
    {
        _factory = factory;
        _factory.SeedDatabase();
    }

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    private IDbContextFactory<StigViddDbContext> Db => _factory.Services.GetRequiredService<IDbContextFactory<StigViddDbContext>>();

    private InterceptedContextFactory HangingUp()
    {
        return new InterceptedContextFactory(
            _factory.Services.GetRequiredService<DbContextOptions<StigViddDbContext>>(), new HangUpBeforeTheSave(_caller));
    }

    public void Dispose()
    {
        _caller.Dispose();
        GC.SuppressFinalize(this);
    }

    [Fact]
    public async Task AddTrail_WhenTheCallerHangsUpAtTheSave_StillSaves()
    {
        var trail = new Trail { Name = "Ny led", TrailLength = 2M };

        await new TrailRepository(HangingUp()).AddTrailAsync(trail, _caller.Token);

        _caller.IsCancellationRequested.Should().BeTrue();
        trail.Id.Should().BePositive();
    }

    [Fact]
    public async Task AddTrailImages_WhenTheCallerHangsUpAtTheSave_StillSaves()
    {
        var result = await new TrailRepository(HangingUp())
            .AddTrailImagesAsync(FirstId, [new TrailImage { ImageUrl = "trails/new.jpg" }], _caller.Token);

        _caller.IsCancellationRequested.Should().BeTrue();
        result.IsSuccess.Should().BeTrue();
    }

    [Fact]
    public async Task UpdateTrailSymbol_WhenTheCallerHangsUpAtTheSave_StillSaves()
    {
        await using var context = await Db.CreateDbContextAsync(Token);
        var identifier = await context.Trails.Where(t => t.Id == FirstId).Select(t => t.Identifier).SingleAsync(Token);

        var result = await new TrailRepository(HangingUp()).UpdateTrailSymbolAsync(identifier, "symbols/new.jpg", _caller.Token);

        _caller.IsCancellationRequested.Should().BeTrue();
        result.IsSuccess.Should().BeTrue();
    }

    [Fact]
    public async Task AddFacilityImages_WhenTheCallerHangsUpAtTheSave_StillSaves()
    {
        await using var context = await Db.CreateDbContextAsync(Token);
        var facility = new Facility { Name = "Vindskydd" };
        context.Facilities.Add(facility);
        await context.SaveChangesAsync(Token);

        var result = await new FacilityRepository(HangingUp(), NullLogger<FacilityRepository>.Instance)
            .AddFacilityImagesAsync(facility.Id, [new FacilityImage { ImageUrl = "facilities/new.jpg" }], _caller.Token);

        _caller.IsCancellationRequested.Should().BeTrue();
        result.IsSuccess.Should().BeTrue();
    }

    [Fact]
    public async Task AddImportSession_WhenTheCallerHangsUpAtTheSave_StillSaves()
    {
        var session = new TrailImportSession { Source = "boras-stad", FileName = "a.geojson", FileHash = "hash", StoredPath = "a.geojson", UploadedBy = "admin" };

        await new TrailImportRepository(HangingUp(), NullLogger<TrailImportRepository>.Instance).AddSessionAsync(session, _caller.Token);

        _caller.IsCancellationRequested.Should().BeTrue();
        session.Id.Should().BePositive();
    }

    [Fact]
    public async Task ApplyDecision_WhenTheCallerHangsUpAtTheSave_StillHandsBackTheFiles()
    {
        // Arrange
        await using var context = await Db.CreateDbContextAsync(Token);
        context.ReviewImages.Add(new ReviewImage { ReviewId = FirstId, ImageUrl = "reviews/reported.jpg" });
        await context.SaveChangesAsync(Token);
        var repository = new ContentReportRepository(
            HangingUp(), _factory.Services.GetRequiredService<ReportableContentHandlers>(), NullLogger<ContentReportRepository>.Instance);

        // Act
        var outcome = await repository.ApplyDecisionAsync(
            ReportedContentType.Review, FirstId, ReportStatus.Upheld, "moderator", null, _caller.Token);

        // Assert
        _caller.IsCancellationRequested.Should().BeTrue();
        outcome.DeletedImageUrls.Should().Contain("reviews/reported.jpg");
    }
}
