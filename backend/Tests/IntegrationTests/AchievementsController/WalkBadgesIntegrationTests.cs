// SPDX-FileCopyrightText: 2027 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using AwesomeAssertions;
using Infrastructure.Data.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Core.Interfaces.Repositories.Achievements;
using Core.Interfaces.Repositories.Achievements.Models;
using StigviddAPI;
using static IntegrationTests.AchievementsController.AchievementsTestHost;
using static IntegrationTests.AchievementsController.StraightTrail;

namespace IntegrationTests.AchievementsController;

// keep-comment: the trail walked here is a walk that VandrarVennen has published
public class WalkBadgesIntegrationTests : IClassFixture<StigViddWebApplicationFactory<Program>>
{
    private const int SkogsGrevenId = 3;

    private readonly StigViddWebApplicationFactory<Program> _factory;
    private readonly AchievementsTestHost _host;

    public WalkBadgesIntegrationTests(StigViddWebApplicationFactory<Program> factory)
    {
        _factory = factory;
        _factory.SeedDatabase();
        _host = new AchievementsTestHost(factory);
        using var db = _host.Db();
        Draw(db);
        db.Trails.Single(t => t.Id == TrailId).Contribution = new TrailContribution { ConsentTextId = 1, SubmittedByUserId = VandrarVennenId };
        db.SaveChanges();
    }

    private async Task CompleteAsync(int userId)
    {
        using var db = _host.Db();
        db.CompletedTrails.Add(new CompletedTrail { UserId = userId, TrailId = TrailId, Coverage = 95m, TrailLengthKm = 2m, Classification = 1 });
        await db.SaveChangesAsync(TestContext.Current.CancellationToken);
    }

    private async Task PublishAsAsync(int authorId)
    {
        using var db = _host.Db();
        await db.TrailContributions.Where(c => c.TrailId == TrailId)
            .ExecuteUpdateAsync(s => s.SetProperty(c => c.SubmittedByUserId, authorId), TestContext.Current.CancellationToken);
    }

    private async Task<PublishedWalkFact> WalkOf(int userId)
    {
        using var scope = _factory.Services.CreateScope();
        var facts = await scope.ServiceProvider.GetRequiredService<IUserAchievementRepository>()
            .GetFactsAsync(userId, [], TestContext.Current.CancellationToken);
        return facts.PublishedWalks.Should().ContainSingle(w => w.TrailId == TrailId).Which;
    }

    [Fact]
    public async Task TheFirstToWalkSomeoneElsesWalk_GetsTheWalkBadgeAndTheHiddenPath()
    {
        // Arrange
        await CompleteAsync(VandrarVennenId);
        await _host.TurnOnAsync();

        // Act
        await _host.WalkAlongAsync(Stretch(0, 1), TrailIdentifier);
        await _host.ProcessEventsAsync();

        // Assert
        (await _host.AchievementsOf(NaturElskarenId)).Select(a => a.Key).Should().Contain(["walks.done.1", "walks.firstwalker"]);
    }

    [Fact]
    public async Task TheAuthor_GetsTheBadges_ForPublishingAndForBeingWalked()
    {
        // Arrange
        await CompleteAsync(NaturElskarenId);

        // Act
        await _host.TurnOnAsync(VandrarVennen);
        await _host.ProcessEventsAsync();

        // Assert
        (await _host.AchievementsOf(VandrarVennenId)).Select(a => a.Key).Should().Contain(["walks.published.1", "walks.walkedbyothers.1"]);
    }

    [Fact]
    public async Task AWalkCompletedByAnother_GivesItsAuthorTheBadge_AtOnce()
    {
        // Arrange
        await _host.TurnOnAsync(VandrarVennen);
        await _host.TurnOnAsync();
        await _host.ProcessEventsAsync();

        // Act
        await _host.WalkAlongAsync(Stretch(0, 1), TrailIdentifier);
        await _host.ProcessEventsAsync();

        // Assert
        (await _host.AchievementsOf(VandrarVennenId)).Should().ContainSingle(a => a.Key == "walks.walkedbyothers.1").Which.Backdated.Should().BeFalse();
    }

    [Fact]
    public async Task EachPerson_IsCountedOnce_AndTheAuthorNever()
    {
        // Arrange
        foreach (var walker in (int[])[VandrarVennenId, SkogsGrevenId, NaturElskarenId, SkogsGrevenId])
        {
            await CompleteAsync(walker);
        }

        // Act
        var walk = await WalkOf(NaturElskarenId);

        // Assert
        walk.WalkedByOthers.Should().Be(2);
        walk.AuthorId.Should().Be(VandrarVennenId);
        walk.Start.Y.Should().BeApproximately(58.0, 0.0001);
    }

    [Fact]
    public async Task TheSecondToWalkIt_IsNeverTheFirst_EvenWhenTheFirstDeletesTheirAchievements()
    {
        // Arrange
        await _host.TurnOnAsync(VandrarVennen);
        await _host.TurnOnAsync();
        await PublishAsAsync(SkogsGrevenId);
        await _host.WalkAlongAsync(Stretch(0, 1), TrailIdentifier, VandrarVennen);
        await _host.ProcessEventsAsync();
        (await WalkOf(NaturElskarenId)).FirstWalkerId.Should().Be(VandrarVennenId);

        // Act
        (await _host.Client(VandrarVennen).DeleteAsync(AchievementsUrl, TestContext.Current.CancellationToken)).IsSuccessStatusCode.Should().BeTrue();
        await _host.WalkAlongAsync(Stretch(0, 1), TrailIdentifier);
        await _host.ProcessEventsAsync();

        // Assert
        (await WalkOf(NaturElskarenId)).FirstWalkerId.Should().BeNull();
        (await _host.AchievementsOf(NaturElskarenId)).Select(a => a.Key).Should().Contain("walks.done.1").And.NotContain("walks.firstwalker");
    }

    [Fact]
    public async Task AWalkNobodyHasWalked_HasNoFirstWalker()
    {
        (await WalkOf(NaturElskarenId)).Should().BeEquivalentTo(new { WalkedByOthers = 0, FirstWalkerId = (int?)null });
    }
}
