// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using AwesomeAssertions;
using Core.DomainEvents;
using Infrastructure.Data;
using Infrastructure.Data.Entities;
using Infrastructure.Enums;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using StigviddAPI;

namespace IntegrationTests.Repositories;

// The service deletes files depending on whether these methods throw, so a hang-up at the save must not make one lie.
public class HikeSubmissionCommitIntegrationTests : IClassFixture<StigViddWebApplicationFactory<Program>>, IDisposable
{
    private const int SubmitterId = 1;
    private const string ImageUrl = "trails/commit-copy.jpg";

    private readonly StigViddWebApplicationFactory<Program> _factory;
    private readonly CancellationTokenSource _caller = CancellationTokenSource.CreateLinkedTokenSource(Token);

    public HikeSubmissionCommitIntegrationTests(StigViddWebApplicationFactory<Program> factory)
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

    private HikeSubmissionRepository Repository()
    {
        return new HikeSubmissionRepository(new InterceptedContextFactory(
            _factory.Services.GetRequiredService<DbContextOptions<StigViddDbContext>>(), new HangUpBeforeTheSave(_caller)), new DomainEventSignal());
    }

    private static HikeSubmission NewSubmission()
    {
        return new HikeSubmission
        {
            UserId = SubmitterId,
            Name = "Kvällsrunda",
            Description = "Runt sjön",
            GeoPath = Utilities.GeoPath((12.94, 57.72), (12.95, 57.73)),
            OriginalGeoPath = Utilities.GeoPath((12.94, 57.72), (12.95, 57.73)),
            TrailLength = 1.3m,
            Classification = 2,
            GettingThere = "Buss 3",
            TransferAcceptedAt = DateTime.UtcNow,
            ConsentTextId = 2,
            Images = [new HikeSubmissionImage { Identifier = Guid.NewGuid().ToString(), ImageUrl = ImageUrl }],
        };
    }

    private async Task<HikeSubmission> SaveSubmissionAsync()
    {
        var submission = NewSubmission();

        await using var context = await Db.CreateDbContextAsync(Token);
        context.HikeSubmissions.Add(submission);
        await context.SaveChangesAsync(Token);

        return submission;
    }

    private async Task<HikeSubmission?> StoredAsync(string identifier)
    {
        await using var context = await Db.CreateDbContextAsync(Token);
        return await context.HikeSubmissions.Include(s => s.Images).FirstOrDefaultAsync(s => s.Identifier == identifier, Token);
    }

    [Fact]
    public async Task Add_WhenTheCallerHangsUpAtTheSave_StillSavesAndSaysSo()
    {
        // Arrange
        var submission = NewSubmission();

        // Act
        var result = await Repository().AddAsync(submission, _caller.Token);

        // Assert
        _caller.IsCancellationRequested.Should().BeTrue();
        result.IsSuccess.Should().BeTrue();
        (await StoredAsync(submission.Identifier)).Should().NotBeNull();
    }

    [Fact]
    public async Task DeleteImage_WhenTheCallerHangsUpAtTheSave_StillDeletesAndReturnsTheFile()
    {
        // Arrange
        var submission = await SaveSubmissionAsync();

        // Act
        var result = await Repository().DeleteImageAsync(submission.Identifier, submission.Images.Single().Identifier, _caller.Token);

        // Assert
        _caller.IsCancellationRequested.Should().BeTrue();
        result.Value.Should().Be(ImageUrl);
        var stored = await StoredAsync(submission.Identifier);
        stored.Should().NotBeNull();
        stored.Images.Should().BeEmpty();
    }

    [Fact]
    public async Task Reject_WhenTheCallerHangsUpAtTheSave_StillRejectsAndReturnsTheFiles()
    {
        // Arrange
        var submission = await SaveSubmissionAsync();

        // Act
        var result = await Repository().RejectAsync(submission.Identifier, "Mest gata", "admin", _caller.Token);

        // Assert
        _caller.IsCancellationRequested.Should().BeTrue();
        result.Value.Should().Equal(ImageUrl);
        ((await StoredAsync(submission.Identifier))?.Status).Should().Be(HikeSubmissionStatus.Rejected);
    }

    [Fact]
    public async Task Approve_WhenTheCallerHangsUpAtTheSave_StillPublishesAndSaysSo()
    {
        // Arrange
        var submission = await SaveSubmissionAsync();

        // Act
        var result = await Repository().ApproveAsync(submission.Identifier, "admin", [], _caller.Token);

        // Assert
        _caller.IsCancellationRequested.Should().BeTrue();
        result.IsSuccess.Should().BeTrue();
        ((await StoredAsync(submission.Identifier))?.Status).Should().Be(HikeSubmissionStatus.Approved);
    }

    [Fact]
    public async Task Withdraw_WhenTheCallerHangsUpAtTheSave_StillDeletesAndReturnsTheFiles()
    {
        // Arrange
        var submission = await SaveSubmissionAsync();

        // Act
        var result = await Repository().WithdrawAsync(submission.Identifier, SubmitterId, _caller.Token);

        // Assert
        _caller.IsCancellationRequested.Should().BeTrue();
        result.Value.Should().Equal(ImageUrl);
        (await StoredAsync(submission.Identifier)).Should().BeNull();
    }
}
