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
using System.Globalization;
using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using WebDataContracts.RequestModels.Achievement;
using WebDataContracts.RequestModels.Hike;
using WebDataContracts.ResponseModels.Hike;
using static IntegrationTests.AchievementsController.StraightTrail;

namespace IntegrationTests.AchievementsController;

// keep-comment: what the achievements tests share: users, walking a hike, turning on and running the domain events
public sealed class AchievementsTestHost
{
    public const string NaturElskaren = "firebase-uid-12345";
    public const string VandrarVennen = "firebase-uid-12346";
    public const string NaturElskarenIdentifier = "a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d";
    public const int NaturElskarenId = 1;
    public const int VandrarVennenId = 2;

    public const string AchievementsUrl = "/api/v1/achievements";
    public const string SettingsUrl = "/api/v1/achievements/settings";
    public const string HikesUrl = "/api/v1/hikes/";

    // keep-comment: 2026-12-05 10:00:00 UTC
    public const long Start = 1_796_464_800_000;

    // keep-comment: shared by every test class, so no two walks overlap and the duplicate check never drops one
    private static int _walks;

    // keep-comment: half a degree apart, more of them would pass the pole
    private const int WalksNorthward = 60;

    private readonly StigViddWebApplicationFactory<Program> _factory;

    public AchievementsTestHost(StigViddWebApplicationFactory<Program> factory)
    {
        _factory = factory;
    }

    public StigViddDbContext Db()
    {
        return _factory.Services.GetRequiredService<IDbContextFactory<StigViddDbContext>>().CreateDbContext();
    }

    public HttpClient Client(string subject = NaturElskaren)
    {
        var client = _factory.CreateClient();
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", subject);
        return client;
    }

    public HttpClient AdminClient()
    {
        var client = Client(VandrarVennen);
        client.DefaultRequestHeaders.Add(TestAuthHandler.RolesHeader, TestAuthHandler.AdminRole);
        return client;
    }

    // keep-comment: a walk north at 6 km/h, one point per km (0.009 degrees of latitude); each call a day earlier and somewhere else
    public async Task<string> WalkAsync(int km, string subject = NaturElskaren, int startHourUtc = 10)
    {
        var walk = Interlocked.Increment(ref _walks);
        var start = Start - walk * 86_400_000L + (startHourUtc - 10) * 3_600_000L;
        var points = Enumerable.Range(0, km + 1).Select(i => string.Create(CultureInfo.InvariantCulture,
            $"{{\"longitude\":{12.9 + walk / WalksNorthward},\"latitude\":{57.0 + walk % WalksNorthward * 0.5 + i * 0.009},\"time\":{start + i * 600_000L},\"segment\":0}}"));

        var request = new CreateHikeRequest
        {
            Name = $"Tur {Guid.NewGuid():N}"[..20],
            HikeLength = km * 1000,
            Duration = km * 600_000,
            Coordinates = $"[{string.Join(',', points)}]",
            UtcOffsetMinutes = 60,
        };

        return await SaveHikeAsync(request, subject);
    }

    // keep-comment: a walk through the given points at 5 km/h on the chosen trail or shared hike; each call a day earlier, like WalkAsync
    public async Task<string> WalkAlongAsync(IReadOnlyList<(double Longitude, double Latitude)> points, string? trailIdentifier, string subject = NaturElskaren, string? sharedHikeIdentifier = null)
    {
        return await SaveHikeAsync(WalkAlong(points, NextWalkStart(), trailIdentifier, sharedHikeIdentifier), subject);
    }

    public static long NextWalkStart()
    {
        return Start - Interlocked.Increment(ref _walks) * 86_400_000L;
    }

    public static CreateHikeRequest WalkAlong(IReadOnlyList<(double Longitude, double Latitude)> points, long start, string? trailIdentifier, string? sharedHikeIdentifier = null, Guid? clientRequestId = null)
    {
        var coordinates = points.Select((p, i) => string.Create(CultureInfo.InvariantCulture,
            $"{{\"longitude\":{p.Longitude},\"latitude\":{p.Latitude},\"time\":{start + i * 14_400L},\"segment\":0}}"));

        return new CreateHikeRequest
        {
            Name = $"Led {Guid.NewGuid():N}"[..20],
            HikeLength = points.Count * 20,
            Duration = points.Count * 14_400,
            Coordinates = $"[{string.Join(',', coordinates)}]",
            UtcOffsetMinutes = 60,
            TrailIdentifier = trailIdentifier,
            SharedHikeIdentifier = sharedHikeIdentifier,
            ClientRequestId = clientRequestId,
        };
    }

    // keep-comment: a 2 km hike north by VandrarVennen, shared with NaturElskaren, whose achievements are on
    public async Task<string> SharedHikeAsync(HikeShareStatus status = HikeShareStatus.Accepted)
    {
        await TurnOnAsync();
        var identifier = await WalkAlongAsync(Stretch(0, 1), null, VandrarVennen);
        using var db = Db();
        var hike = await db.Hikes.SingleAsync(h => h.Identifier == identifier, TestContext.Current.CancellationToken);
        db.HikeShares.Add(new HikeShare { HikeId = hike.Id, SharedWithId = NaturElskarenId, SharedById = VandrarVennenId, Status = status });
        await db.SaveChangesAsync(TestContext.Current.CancellationToken);
        return identifier;
    }

    public async Task<string> SaveHikeAsync(CreateHikeRequest request, string subject)
    {
        var response = await Client(subject).PostAsJsonAsync(HikesUrl, request, TestContext.Current.CancellationToken);
        response.StatusCode.Should().Be(HttpStatusCode.Created);

        var hike = await response.Content.ReadFromJsonAsync<HikeResponse>(TestContext.Current.CancellationToken);
        hike.Should().NotBeNull();
        return hike.Identifier;
    }

    public async Task DeleteHikeAsync(string identifier)
    {
        var response = await Client().DeleteAsync(HikesUrl + identifier, TestContext.Current.CancellationToken);
        response.IsSuccessStatusCode.Should().BeTrue();
    }

    public async Task TurnOnAsync(string subject = NaturElskaren)
    {
        var response = await Client(subject).PutAsJsonAsync(
            SettingsUrl,
            new UpdateAchievementSettingsRequest { Enabled = true },
            TestContext.Current.CancellationToken);
        response.StatusCode.Should().Be(HttpStatusCode.OK);
    }

    public async Task ProcessEventsAsync()
    {
        using var scope = _factory.Services.CreateScope();
        await scope.ServiceProvider.GetRequiredService<IDomainEventProcessor>().ProcessDueAsync(50, TestContext.Current.CancellationToken);
    }

    public async Task<List<UserAchievement>> AchievementsOf(int userId)
    {
        using var db = Db();
        return await db.UserAchievements.Where(a => a.UserId == userId).OrderBy(a => a.Key).ToListAsync(TestContext.Current.CancellationToken);
    }
}
