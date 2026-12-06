// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using AwesomeAssertions;
using Core.DomainEvents;
using Infrastructure.Data;
using Infrastructure.Data.Entities;
using Microsoft.Extensions.Logging.Abstractions;

namespace UnitTests.RepositoryTests;

public class HikeRepositoryTests : TestBase
{
    private const string UserIdentifier = "a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d";
    private const int UserIdNoHikes = 4;
    private const int UserIdWithHikes = 1;
    private const string UserIdentifierNoShares = "b2c3d4e5-f6a7-4b8c-9d0e-1f2a3b4c5a33";
    private const string HikeIdentifierSharedNoOwner = "b7a2d4c1-5e9f-4a63-8c1d-0f2e7b9a6c34"; // Hike 2, shared with user 3
    private const string HikeIdentifierOwned = "91e4c2d7-3b8f-4f6a-9d1c-7a2e5b0c8f13";         // Hike 3, still owned by user 2
    private const string HikeIdentifier = "3f9c1b7e-8a42-4e6d-9c5f-2a7b1d8e4f90";
    private const string HikeIdentifierNoShares = "a2f3b1c4-9e7d-4a21-bc5f-3d8e6f1a2b90";


    [Fact]
    public async Task GetHikeByIdentifier_WhenFound_ReturnsSuccess()
    {
        // Arrange
        var repo = new HikeRepository(CreateSeededFactory(), new DomainEventSignal(), NullLogger<HikeRepository>.Instance);

        // Act
        var result = await repo.GetHikeByIdentifierAsync(HikeIdentifier, TestContext.Current.CancellationToken);

        // Assert
        result.IsSuccess.Should().BeTrue();
        result.Value.Should().NotBeNull();
        result.Value.Identifier.Should().Be(HikeIdentifier);
        result.Value.Name.Should().Be("TestHike1");
    }

    [Fact]
    public async Task GetHikeByIdentifier_WhenNotFound_ReturnsNotFound()
    {
        // Arrange
        var repo = new HikeRepository(CreateSeededFactory(), new DomainEventSignal(), NullLogger<HikeRepository>.Instance);

        // Act
        var result = await repo.GetHikeByIdentifierAsync("no-such-hike", TestContext.Current.CancellationToken);

        // Assert
        result.IsSuccess.Should().BeFalse();
        result.Status.Should().Be(RepositoryResultStatus.NotFound);
    }

    [Fact]
    public async Task GetHikes_WithoutFilter_ReturnsAll()
    {
        // Arrange
        var repo = new HikeRepository(CreateSeededFactory(), new DomainEventSignal(), NullLogger<HikeRepository>.Instance);

        // Act
        var result = await repo.GetHikesAsync(null, h => h.CreatedBy, TestContext.Current.CancellationToken);

        // Assert
        result.IsSuccess.Should().BeTrue();
        result.Value.Should().HaveCount(6);
    }

    [Fact]
    public async Task GetHikes_FilteredByCreator_ReturnsOnlyThatUsersHikes()
    {
        // Arrange
        var repo = new HikeRepository(CreateSeededFactory(), new DomainEventSignal(), NullLogger<HikeRepository>.Instance);

        // Act
        var result = await repo.GetHikesAsync(UserIdWithHikes, h => h.CreatedBy, TestContext.Current.CancellationToken);

        // Assert
        result.IsSuccess.Should().BeTrue();
        result.Value.Should().HaveCount(2);
        result.Value.Should().AllSatisfy(createdBy => createdBy.Should().Be(UserIdentifier));
    }

    [Fact]
    public async Task GetHikes_WhenUserHasNoHikes_ReturnsEmpty()
    {
        // Arrange
        var repo = new HikeRepository(CreateSeededFactory(), new DomainEventSignal(), NullLogger<HikeRepository>.Instance);

        // Act
        // keep-comment: user 4 (Eremiten) owns no hikes in the seed data
        var result = await repo.GetHikesAsync(UserIdNoHikes, h => h.CreatedBy, TestContext.Current.CancellationToken);

        // Assert
        result.IsSuccess.Should().BeTrue();
        result.Value.Should().BeEmpty();
    }

    [Fact]
    public async Task CreateHike_ShouldPersistAndReturn()
    {
        // Arrange
        var factory = CreateSeededFactory();
        var repo = new HikeRepository(factory, new DomainEventSignal(), NullLogger<HikeRepository>.Instance);
        var hike = new Hike
        {
            Identifier = Guid.NewGuid().ToString(),
            Name = "NewHike",
            HikeLength = 7,
            Duration = 3600000,
            GeoPath = Utilities.GeoPath(),
            CreatedBy = UserIdentifier,
            CreatedByNickName = "TestUser",
        };

        // Act
        var result = await repo.CreateHikeAsync(hike, null, TestContext.Current.CancellationToken);

        // Assert
        result.IsSuccess.Should().BeTrue();
        result.Value.Should().NotBeNull();
        result.Value.Name.Should().Be("NewHike");

        var verify = await repo.GetHikeByIdentifierAsync(hike.Identifier, TestContext.Current.CancellationToken);
        verify.IsSuccess.Should().BeTrue();
    }

    private static Hike NewHike(int? userId, Guid? clientRequestId = null)
    {
        return new Hike
        {
            Name = "NewHike",
            HikeLength = 7,
            Duration = 3600000,
            GeoPath = Utilities.GeoPath(),
            CreatedBy = UserIdentifier,
            UserId = userId,
            ClientRequestId = clientRequestId,
        };
    }

    [Fact]
    public async Task CreateHike_SavesAHikeSavedEventWithIt_ThenPokesTheDispatcher()
    {
        // Arrange
        var factory = CreateSeededFactory();
        var signal = new UnitTests.DomainEvents.RecordingSignal();
        var repo = new HikeRepository(factory, signal, NullLogger<HikeRepository>.Instance);
        var hike = NewHike(userId: 1);

        // Act
        var result = await repo.CreateHikeAsync(hike, null, TestContext.Current.CancellationToken);

        // Assert
        result.IsSuccess.Should().BeTrue();
        signal.Pokes.Should().Be(1);
        using var db = await factory.CreateDbContextAsync(TestContext.Current.CancellationToken);
        var stored = db.DomainEvents.Should().ContainSingle().Which;
        stored.EventType.Should().Be("hike.saved");
        stored.EntityKey.Should().Be("user:1");
        stored.Payload.Should().Contain(hike.Identifier);
    }

    [Fact]
    public async Task CreateHike_RetriedWithTheSameKey_RaisesNoSecondEvent()
    {
        // Arrange
        var factory = CreateSeededFactory();
        var signal = new UnitTests.DomainEvents.RecordingSignal();
        var repo = new HikeRepository(factory, signal, NullLogger<HikeRepository>.Instance);
        var key = Guid.NewGuid();
        await repo.CreateHikeAsync(NewHike(userId: 1, key), null, TestContext.Current.CancellationToken);

        // Act
        var retried = await repo.CreateHikeAsync(NewHike(userId: 1, key), null, TestContext.Current.CancellationToken);

        // Assert
        retried.IsSuccess.Should().BeTrue();
        signal.Pokes.Should().Be(1);
        using var db = await factory.CreateDbContextAsync(TestContext.Current.CancellationToken);
        db.DomainEvents.Should().ContainSingle();
    }

    [Fact]
    public async Task CreateHike_WithoutAnOwner_RaisesNoEvent()
    {
        // Arrange
        var factory = CreateSeededFactory();
        var repo = new HikeRepository(factory, new DomainEventSignal(), NullLogger<HikeRepository>.Instance);

        // Act
        await repo.CreateHikeAsync(NewHike(userId: null), null, TestContext.Current.CancellationToken);

        // Assert
        using var db = await factory.CreateDbContextAsync(TestContext.Current.CancellationToken);
        db.DomainEvents.Should().BeEmpty();
    }

    [Fact]
    public async Task GetHikeIdByIdentifier_WhenFound_ReturnsId()
    {
        // Arrange
        var repo = new HikeRepository(CreateSeededFactory(), new DomainEventSignal(), NullLogger<HikeRepository>.Instance);

        // Act
        var result = await repo.GetHikeIdByIdentifierAsync(HikeIdentifier, TestContext.Current.CancellationToken);

        // Assert
        result.IsSuccess.Should().BeTrue();
        result.Value.Should().BeGreaterThan(0);
    }

    [Fact]
    public async Task GetHikeIdByIdentifier_WhenNotFound_ReturnsNotFound()
    {
        // Arrange
        var repo = new HikeRepository(CreateSeededFactory(), new DomainEventSignal(), NullLogger<HikeRepository>.Instance);

        // Act
        var result = await repo.GetHikeIdByIdentifierAsync("no-such-hike", TestContext.Current.CancellationToken);

        // Assert
        result.IsSuccess.Should().BeFalse();
        result.Status.Should().Be(RepositoryResultStatus.NotFound);
    }

    [Fact]
    public async Task DeleteHike_WhenHasShares_SetsUserIdNull()
    {
        // Arrange — seed already contains HikeShare { HikeId=1, SharedWithId=2 } for Hike 1
        var repo = new HikeRepository(CreateSeededFactory(), new DomainEventSignal(), NullLogger<HikeRepository>.Instance);
        var found = await repo.GetHikeByIdentifierAsync(HikeIdentifier, TestContext.Current.CancellationToken);
        found.IsSuccess.Should().BeTrue();

        // Act
        found.Value.Should().NotBeNull();
        var deleteResult = await repo.DeleteHikeAsync(found.Value, TestContext.Current.CancellationToken);

        // Assert — the hike stays for the recipients, but the owner is cleared
        deleteResult.IsSuccess.Should().BeTrue();
        var verify = await repo.GetHikeByIdentifierAsync(HikeIdentifier, TestContext.Current.CancellationToken);
        verify.IsSuccess.Should().BeTrue();
        verify.Value.Should().NotBeNull();
        verify.Value.UserId.Should().BeNull();
    }

    [Fact]
    public async Task DeleteAccount_SkipsImagesOnSharedHikes()
    {
        // keep-comment: user 1 owns hikes 1 and 2, both shared in the seed, so their images must survive
        var factory = CreateSeededFactory(SeedHikeImages);

        // Act
        var result = await DeleteAccountAsync(factory, UserIdentifier);

        // Assert
        result.Value.Should().NotBeNull();
        result.Value.FileUrls.Should().BeEmpty();
    }

    [Fact]
    public async Task DeleteAccount_ReturnsImagesOnUnsharedHikes()
    {
        // Arrange — user 5 owns hike 6, which has no HikeShares, so its images go with it
        var factory = CreateSeededFactory(SeedHikeImages);

        // Act
        var result = await DeleteAccountAsync(factory, UserIdentifierNoShares);

        // Assert
        result.Value.Should().NotBeNull();
        result.Value.FileUrls.Should().BeEquivalentTo(["hikes/hike6-a.jpeg", "hikes/hike6-b.jpeg"]);
    }

    [Fact]
    public async Task DeleteAccount_RemovesOnlyHikesWithoutShares()
    {
        // Arrange — user 1 owns hike 1 (shared) and hike 2 (shared); user 5 owns hike 6 (not shared)
        var factory = CreateSeededFactory();
        var repo = new HikeRepository(factory, new DomainEventSignal(), NullLogger<HikeRepository>.Instance);

        // Act
        await DeleteAccountAsync(factory, UserIdentifierNoShares);

        // Assert
        var deleted = await repo.GetHikeByIdentifierAsync(HikeIdentifierNoShares, TestContext.Current.CancellationToken);
        deleted.IsSuccess.Should().BeFalse();
        var kept = await repo.GetHikeByIdentifierAsync(HikeIdentifier, TestContext.Current.CancellationToken);
        kept.IsSuccess.Should().BeTrue();
    }

    [Fact]
    public async Task HikeHasShares_WhenHikeIsShared_ReturnsTrue()
    {
        // Arrange — hike 1 has a HikeShare in the seed
        var repo = new HikeRepository(CreateSeededFactory(), new DomainEventSignal(), NullLogger<HikeRepository>.Instance);

        // Act
        var result = await repo.HikeHasSharesAsync(1, TestContext.Current.CancellationToken);

        // Assert
        result.IsSuccess.Should().BeTrue();
        result.Value.Should().BeTrue();
    }

    [Fact]
    public async Task HikeHasShares_WhenHikeIsNotShared_ReturnsFalse()
    {
        // Arrange — hike 6 has no HikeShares
        var repo = new HikeRepository(CreateSeededFactory(), new DomainEventSignal(), NullLogger<HikeRepository>.Instance);

        // Act
        var result = await repo.HikeHasSharesAsync(6, TestContext.Current.CancellationToken);

        // Assert
        result.IsSuccess.Should().BeTrue();
        result.Value.Should().BeFalse();
    }

    [Fact]
    public async Task GetHikeImageUrlsByHikeId_ReturnsTheHikesImages()
    {
        // Arrange
        var repo = new HikeRepository(CreateSeededFactory(SeedHikeImages), new DomainEventSignal(), NullLogger<HikeRepository>.Instance);

        // Act
        var result = await repo.GetHikeImageUrlsByHikeIdAsync(6, TestContext.Current.CancellationToken);

        // Assert
        result.IsSuccess.Should().BeTrue();
        result.Value.Should().BeEquivalentTo(["hikes/hike6-a.jpeg", "hikes/hike6-b.jpeg"]);
    }

    [Fact]
    public async Task DeleteOrphanedHikes_RemovesOnlyHikesWithNeitherOwnerNorShares()
    {
        // keep-comment: hike 2 loses its owner but keeps a share, hike 6 has neither, hike 3 keeps its owner
        var repo = new HikeRepository(CreateSeededFactory(OrphanHikes), new DomainEventSignal(), NullLogger<HikeRepository>.Instance);

        // Act
        var result = await repo.DeleteOrphanedHikesAsync(TestContext.Current.CancellationToken);

        // Assert
        result.IsSuccess.Should().BeTrue();
        var orphan = await repo.GetHikeByIdentifierAsync(HikeIdentifierNoShares, TestContext.Current.CancellationToken);
        orphan.IsSuccess.Should().BeFalse();
        var stillShared = await repo.GetHikeByIdentifierAsync(HikeIdentifierSharedNoOwner, TestContext.Current.CancellationToken);
        stillShared.IsSuccess.Should().BeTrue();
        var stillOwned = await repo.GetHikeByIdentifierAsync(HikeIdentifierOwned, TestContext.Current.CancellationToken);
        stillOwned.IsSuccess.Should().BeTrue();
    }

    [Fact]
    public async Task GetOrphanedHikeImageUrls_ReturnsOnlyTheOrphansImages()
    {
        // Arrange
        var repo = new HikeRepository(CreateSeededFactory(db => { OrphanHikes(db); SeedHikeImages(db); }), new DomainEventSignal(), NullLogger<HikeRepository>.Instance);

        // Act
        var result = await repo.GetOrphanedHikeImageUrlsAsync(TestContext.Current.CancellationToken);

        // Assert — hike 2 has an image too, but it still has a share and stays
        result.IsSuccess.Should().BeTrue();
        result.Value.Should().BeEquivalentTo(["hikes/hike6-a.jpeg", "hikes/hike6-b.jpeg"]);
    }

    // keep-comment: strips the owner from hike 2 (shared) and hike 6 (not shared), so only hike 6 is orphaned
    private static void OrphanHikes(StigViddDbContext db)
    {
        foreach (var hike in db.Hikes.Where(h => h.Id == 2 || h.Id == 6))
            hike.UserId = null;
    }

    private static void SeedHikeImages(StigViddDbContext db)
    {
        db.HikeImages.AddRange(
            new HikeImage { HikeId = 1, ImageUrl = "hikes/hike1-a.jpeg" },
            new HikeImage { HikeId = 2, ImageUrl = "hikes/hike2-a.jpeg" },
            new HikeImage { HikeId = 6, ImageUrl = "hikes/hike6-a.jpeg" },
            new HikeImage { HikeId = 6, ImageUrl = "hikes/hike6-b.jpeg" });
    }

    [Fact]
    public async Task DeleteHike_ShouldRemoveFromDatabase()
    {
        // Arrange — Hike 6 has no HikeShares
        var repo = new HikeRepository(CreateSeededFactory(), new DomainEventSignal(), NullLogger<HikeRepository>.Instance);
        var found = await repo.GetHikeByIdentifierAsync(HikeIdentifierNoShares, TestContext.Current.CancellationToken);
        found.IsSuccess.Should().BeTrue();

        // Act
        found.Value.Should().NotBeNull();
        var deleteResult = await repo.DeleteHikeAsync(found.Value, TestContext.Current.CancellationToken);

        // Assert — the row is gone, not hidden
        deleteResult.IsSuccess.Should().BeTrue();
        var verify = await repo.GetHikeByIdentifierAsync(HikeIdentifierNoShares, TestContext.Current.CancellationToken);
        verify.IsSuccess.Should().BeFalse();
    }

    [Fact]
    public async Task GetHikeByIdentifier_IncludesItsImages()
    {
        // Arrange — hike 1 has one seeded image
        var repo = new HikeRepository(CreateSeededFactory(SeedHikeImages), new DomainEventSignal(), NullLogger<HikeRepository>.Instance);

        // Act
        var result = await repo.GetHikeByIdentifierAsync(HikeIdentifier, TestContext.Current.CancellationToken);

        // Assert
        result.IsSuccess.Should().BeTrue();
        result.Value.Should().NotBeNull();
        result.Value.Images.Should().NotBeNull();
        result.Value.Images.Select(i => i.ImageUrl).Should().BeEquivalentTo(["hikes/hike1-a.jpeg"]);
    }

    [Fact]
    public async Task AddHikeImage_PersistsTheRow()
    {
        // Arrange
        var repo = new HikeRepository(CreateSeededFactory(), new DomainEventSignal(), NullLogger<HikeRepository>.Instance);

        // Act
        var result = await repo.AddHikeImageAsync(new HikeImage { HikeId = 1, ImageUrl = "hikes/new.jpeg" }, TestContext.Current.CancellationToken);

        // Assert
        result.IsSuccess.Should().BeTrue();
        var urls = await repo.GetHikeImageUrlsByHikeIdAsync(1, TestContext.Current.CancellationToken);
        urls.Value.Should().BeEquivalentTo(["hikes/new.jpeg"]);
    }

    [Fact]
    public async Task DeleteHikeImage_RemovesOnlyThatRow()
    {
        // Arrange
        var repo = new HikeRepository(CreateSeededFactory(SeedHikeImages), new DomainEventSignal(), NullLogger<HikeRepository>.Instance);
        var hike = await repo.GetHikeByIdentifierAsync(HikeIdentifierNoShares, TestContext.Current.CancellationToken);
        hike.Value.Should().NotBeNull();
        hike.Value.Images.Should().NotBeNull();
        var image = hike.Value.Images.Single(i => i.ImageUrl == "hikes/hike6-a.jpeg");

        // Act
        var result = await repo.DeleteHikeImageAsync(image, TestContext.Current.CancellationToken);

        // Assert
        result.IsSuccess.Should().BeTrue();
        var urls = await repo.GetHikeImageUrlsByHikeIdAsync(6, TestContext.Current.CancellationToken);
        urls.Value.Should().BeEquivalentTo(["hikes/hike6-b.jpeg"]);
    }

    [Theory]
    [InlineData("hikes/hike1-a.jpeg")]
    [InlineData("/hikes/hike1-a.jpeg")]
    public async Task ImageReferences_WhenAHikeImageUsesEitherSpelling_ReturnsTrue(string url)
    {
        // Arrange
        await using var context = await CreateSeededFactory(SeedHikeImages).CreateDbContextAsync(TestContext.Current.CancellationToken);

        // Act
        var referenced = await ImageReferences.IsReferencedAsync(context, url, TestContext.Current.CancellationToken);

        // Assert
        referenced.Should().BeTrue();
    }

    [Fact]
    public async Task ImageReferences_WhenATrailImageUsesIt_ReturnsTrue()
    {
        // Arrange
        await using var context = await CreateSeededFactory().CreateDbContextAsync(TestContext.Current.CancellationToken);

        // Act
        var referenced = await ImageReferences.IsReferencedAsync(context, "https://inkaben.se/stigvidd/mock/tiveden-forest.jpg", TestContext.Current.CancellationToken);

        // Assert
        referenced.Should().BeTrue();
    }

    [Fact]
    public async Task ImageReferences_WhenNoRowUsesIt_ReturnsFalse()
    {
        // Arrange
        await using var context = await CreateSeededFactory(SeedHikeImages).CreateDbContextAsync(TestContext.Current.CancellationToken);

        // Act
        var referenced = await ImageReferences.IsReferencedAsync(context, "hikes/nobody.jpeg", TestContext.Current.CancellationToken);

        // Assert
        referenced.Should().BeFalse();
    }
}
