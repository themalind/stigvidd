// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using AwesomeAssertions;
using Infrastructure.Data;
using Infrastructure.Data.Entities;
using Infrastructure.Enums;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using StigviddAPI;

namespace IntegrationTests.Repositories;

// The service deletes files depending on whether these methods throw, so a hang-up at the commit must not make one lie.
public class EventCommitIntegrationTests : IClassFixture<StigViddWebApplicationFactory<Program>>, IDisposable
{
    private const int OrganizerId = 1;
    private const string OldImage = "events/old-commit.jpg";
    private const string NewImage = "events/new-commit.jpg";

    private readonly StigViddWebApplicationFactory<Program> _factory;
    private readonly CancellationTokenSource _caller = CancellationTokenSource.CreateLinkedTokenSource(Token);

    public EventCommitIntegrationTests(StigViddWebApplicationFactory<Program> factory)
    {
        _factory = factory;
        _factory.SeedDatabase();
    }

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    private IDbContextFactory<StigViddDbContext> Db => _factory.Services.GetRequiredService<IDbContextFactory<StigViddDbContext>>();

    private InterceptedContextFactory HangingUp => new(
        _factory.Services.GetRequiredService<DbContextOptions<StigViddDbContext>>(), new HangUpAtTheCommit(_caller));

    public void Dispose()
    {
        _caller.Dispose();
        GC.SuppressFinalize(this);
    }

    private async Task<Event> SaveEventAsync()
    {
        var startsAt = DateTime.UtcNow.AddDays(3);
        var stored = new Event
        {
            Title = "Kvällsvandring",
            Description = "Runt sjön",
            Location = GeoPointFactory.FromLonLat(12.94, 57.72),
            StartsAt = startsAt,
            PastAfter = startsAt.AddDays(1),
            Status = EventStatus.Published,
            ParticipantCount = 1,
            Participants = [new EventParticipant { UserId = OrganizerId, Role = EventParticipantRole.Organizer, Status = EventParticipantStatus.Joined }],
            Image = new EventImage { ImageUrl = OldImage },
        };

        await using var context = await Db.CreateDbContextAsync(Token);
        context.Events.Add(stored);
        await context.SaveChangesAsync(Token);

        return stored;
    }

    private async Task<List<string>> ImageUrlsAsync(int eventId)
    {
        await using var context = await Db.CreateDbContextAsync(Token);
        return await context.EventImages.Where(i => i.EventId == eventId).Select(i => i.ImageUrl).ToListAsync(Token);
    }

    [Fact]
    public async Task ReplaceImage_WhenTheCallerHangsUpAtTheCommit_StillSavesAndReturnsTheOldFile()
    {
        // Arrange
        var stored = await SaveEventAsync();

        // Act
        var replaced = await new EventImageRepository(HangingUp).ReplaceAsync(stored.Id, NewImage, _caller.Token);

        // Assert
        _caller.IsCancellationRequested.Should().BeTrue();
        replaced.Value.Should().NotBeNull();
        replaced.Value.RemovedImageUrl.Should().Be(OldImage);
        (await ImageUrlsAsync(stored.Id)).Should().Equal(NewImage);
    }

    [Fact]
    public async Task DeleteImage_WhenTheCallerHangsUpAtTheCommit_StillDeletesAndReturnsTheFile()
    {
        // Arrange
        var stored = await SaveEventAsync();

        // Act
        var removed = await new EventImageRepository(HangingUp).DeleteAsync(stored.Id, _caller.Token);

        // Assert
        _caller.IsCancellationRequested.Should().BeTrue();
        removed.Should().Be(OldImage);
        (await ImageUrlsAsync(stored.Id)).Should().BeEmpty();
    }

    [Fact]
    public async Task DeleteEvent_WhenTheCallerHangsUpAtTheCommit_StillDeletesAndReturnsTheFile()
    {
        // Arrange
        var stored = await SaveEventAsync();

        // Act
        var deleted = await new EventRepository(HangingUp).DeleteAsync(stored.Identifier, OrganizerId, DateTime.UtcNow, _caller.Token);

        // Assert
        _caller.IsCancellationRequested.Should().BeTrue();
        deleted.Value.Should().NotBeNull();
        deleted.Value.ImageUrl.Should().Be(OldImage);

        await using var context = await Db.CreateDbContextAsync(Token);
        (await context.Events.AnyAsync(e => e.Id == stored.Id, Token)).Should().BeFalse();
    }
}
