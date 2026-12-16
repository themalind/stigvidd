// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using AwesomeAssertions;
using Infrastructure.Data.Entities;
using Microsoft.Extensions.Caching.Memory;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;
using Moq;
using System.Linq.Expressions;
using WebDataContracts.RequestModels.Trail;
using WebDataContracts.ResponseModels.Trail;

namespace UnitTests.ServiceTests;

public class TrailServiceTests
{
    private TrailService Build(
        Mock<ITrailRepository>? trailRepo = null,
        Mock<IWebDavService>? webDav = null,
        Mock<IMediaUploadService>? mediaUpload = null,
        Mock<ICityAreaMembershipService>? cityAreas = null)
    {
        var cfg = new Mock<IConfiguration>();
        cfg.Setup(c => c["PresentableBaseUrl"]).Returns("http://stigvidd.se/testing/");

        return new TrailService(
            (trailRepo ?? new Mock<ITrailRepository>()).Object,
            (webDav ?? Utilities.MockFactory.WebDavService()).Object,
            (mediaUpload ?? Utilities.MockFactory.MediaUploadService()).Object,
            new Mock<ILogger<TrailService>>().Object,
            new TrailResponseFactory(cfg.Object),
            new TrailContributionRanking(new ConfigurationBuilder().Build()),
            new MemoryCache(new MemoryCacheOptions()),
            (cityAreas ?? new Mock<ICityAreaMembershipService>()).Object);
    }

    private static TrailResponse StubTrailResponse()
    {
        return TrailResponse.Create(Utilities.Identifiers.Trail4, "Vildmarksleden Årås", 8.5M, 2, true,
            "Info", "Symbol", "SymbolImg", "Desc", "FullDesc", "Tags",
            "user-id", true, "Arås", null, null, null);
    }

    private static UpdateTrailRequest ValidUpdateRequest()
    {
        return new()
        {
            Name = "Updated Trail",
            TrailLength = 12.0M,
            Classification = 3,
            Accessibility = false,
            Description = "Updated description",
        };
    }

    private static CreateTrailRequest ValidRequest()
    {
        return new()
        {
            Name = "Test Trail",
            TrailLength = 10.5M,
            Classification = 2,
            Accessibility = true,
            Description = "A test trail",
            FullDescription = "Full description",
            Coordinates = "[{\"latitude\":57.62,\"longitude\":12.80},{\"latitude\":57.63,\"longitude\":12.81}]",
            Tags = "[\"skog\"]",
            City = "Test City"
        };
    }

    [Fact]
    public async Task GetTrailIdByIdentifier_WhenFound_ReturnsId()
    {
        // Arrange
        var repo = new Mock<ITrailRepository>();
        repo.Setup(r => r.GetTrailIdByIdentifierAsync(Utilities.Identifiers.Trail4, It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<int>.Success(4));

        // Act
        var result = await Build(repo).GetTrailIdByIdentifierAsync(Utilities.Identifiers.Trail4, TestContext.Current.CancellationToken);

        // Assert
        result.Success.Should().BeTrue();
        result.Value.Should().Be(4);
    }

    [Fact]
    public async Task GetTrailIdByIdentifier_WhenNotFound_ReturnsNotFound()
    {
        // Arrange
        var repo = new Mock<ITrailRepository>();
        repo.Setup(r => r.GetTrailIdByIdentifierAsync(It.IsAny<string>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<int>.NotFound());

        // Act
        var result = await Build(repo).GetTrailIdByIdentifierAsync("no-trail", TestContext.Current.CancellationToken);

        // Assert
        result.Success.Should().BeFalse();
        result.Message.Should().NotBeNull();
        result.Message.StatusCode.Should().Be(404);
    }

    [Fact]
    public async Task GetTrailByIdentifier_WhenFound_ReturnsTrail()
    {
        // Arrange
        var repo = new Mock<ITrailRepository>();
        repo.Setup(r => r.GetTrailByIdentifierAsync(Utilities.Identifiers.Trail4, It.IsAny<Expression<Func<Trail, TrailWithContributionProjection>>>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<TrailWithContributionProjection>.Success(new TrailWithContributionProjection(StubTrailResponse(), null)));

        // Act
        var result = await Build(repo).GetTrailByIdentifierWithoutCoordinatesAsync(Utilities.Identifiers.Trail4, TestContext.Current.CancellationToken);

        // Assert
        result.Success.Should().BeTrue();
        result.Value.Should().NotBeNull();
        result.Value.Identifier.Should().Be(Utilities.Identifiers.Trail4);
    }

    [Fact]
    public async Task GetTrailByIdentifier_WhenCreatorIsNull_SendsEmptyString()
    {
        // Arrange
        Expression<Func<Trail, TrailWithContributionProjection>>? selector = null;
        var repo = new Mock<ITrailRepository>();
        repo.Setup(r => r.GetTrailByIdentifierAsync(Utilities.Identifiers.Trail4, It.IsAny<Expression<Func<Trail, TrailWithContributionProjection>>>(), It.IsAny<CancellationToken>()))
            .Callback<string, Expression<Func<Trail, TrailWithContributionProjection>>, CancellationToken>((_, s, _) => selector = s)
            .ReturnsAsync(RepositoryResult<TrailWithContributionProjection>.NotFound());
        await Build(repo).GetTrailByIdentifierWithoutCoordinatesAsync(Utilities.Identifiers.Trail4, TestContext.Current.CancellationToken);
        selector.Should().NotBeNull();
        var trail = new Trail
        {
            Identifier = Utilities.Identifiers.Trail4,
            Name = "Sjöleden",
            TrailLength = 4.2M,
            CreatedBy = null,
            TrailImages = [],
            TrailLinks = [],
        };

        // Act
        var projected = selector.Compile()(trail);

        // Assert
        projected.Trail.CreatedBy.Should().Be(string.Empty);
    }

    [Fact]
    public async Task GetTrailByIdentifier_WhenNotFound_ReturnsNotFound()
    {
        // Arrange
        var repo = new Mock<ITrailRepository>();
        repo.Setup(r => r.GetTrailByIdentifierAsync(It.IsAny<string>(), It.IsAny<Expression<Func<Trail, TrailWithContributionProjection>>>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<TrailWithContributionProjection>.NotFound());

        // Act
        var result = await Build(repo).GetTrailByIdentifierWithoutCoordinatesAsync("no-trail", TestContext.Current.CancellationToken);

        // Assert
        result.Success.Should().BeFalse();
        result.Message.Should().NotBeNull();
        result.Message.StatusCode.Should().Be(404);
    }

    [Fact]
    public async Task GetTrailByIdentifier_WhenExceptionThrown_ReturnsInternalServerError()
    {
        // Arrange
        var repo = new Mock<ITrailRepository>();
        repo.Setup(r => r.GetTrailByIdentifierAsync(It.IsAny<string>(), It.IsAny<Expression<Func<Trail, TrailWithContributionProjection>>>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<TrailWithContributionProjection>.Error());

        // Act
        var result = await Build(repo).GetTrailByIdentifierWithoutCoordinatesAsync(Utilities.Identifiers.Trail4, TestContext.Current.CancellationToken);

        // Assert
        result.Success.Should().BeFalse();
        result.Message.Should().NotBeNull();
        result.Message.StatusCode.Should().Be(500);
    }

    [Fact]
    public async Task GetCoordinates_WhenFound_ReturnsCoordinates()
    {
        // Arrange
        var json = "[{\"latitude\":57.62,\"longitude\":12.80}]";
        var repo = new Mock<ITrailRepository>();
        repo.Setup(r => r.GetCoordinatesByTrailIdentifierAsync(Utilities.Identifiers.Trail4, It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<string>.Success(json));

        // Act
        var result = await Build(repo).GetCoordinatesByTrailIdentifierAsync(Utilities.Identifiers.Trail4, TestContext.Current.CancellationToken);

        // Assert
        result.Success.Should().BeTrue();
        result.Value.Should().NotBeNull();
    }

    [Fact]
    public async Task GetCoordinates_WhenNotFound_ReturnsNotFound()
    {
        // Arrange
        var repo = new Mock<ITrailRepository>();
        repo.Setup(r => r.GetCoordinatesByTrailIdentifierAsync(It.IsAny<string>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<string>.NotFound());

        // Act
        var result = await Build(repo).GetCoordinatesByTrailIdentifierAsync("no-trail", TestContext.Current.CancellationToken);

        // Assert
        result.Success.Should().BeFalse();
        result.Message.Should().NotBeNull();
        result.Message.StatusCode.Should().Be(404);
    }

    [Fact]
    public async Task AddTrail_WithValidRequest_ReturnsSuccess()
    {
        // Arrange
        var repo = new Mock<ITrailRepository>();
        repo.Setup(r => r.AddTrailAsync(It.IsAny<Trail>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync((Trail t, CancellationToken _) => RepositoryResult<Trail>.Success(t));

        // Act
        var result = await Build(repo).AddTrailAsync(ValidRequest(), Utilities.Stubs.FakeFile(), Utilities.Stubs.TwoImages(), "user-id", TestContext.Current.CancellationToken);

        // Assert
        result.Success.Should().BeTrue();
        result.Value.Should().NotBeNull();
        result.Value.Name.Should().Be("Test Trail");
    }

    [Fact]
    public async Task AddTrail_RecalculatesTheAreasOfTheNewTrail()
    {
        // Arrange
        var repo = new Mock<ITrailRepository>();
        repo.Setup(r => r.AddTrailAsync(It.IsAny<Trail>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync((Trail t, CancellationToken _) =>
            {
                t.Id = 42;
                return RepositoryResult<Trail>.Success(t);
            });
        var cityAreas = new Mock<ICityAreaMembershipService>();

        // Act
        await Build(repo, cityAreas: cityAreas).AddTrailAsync(ValidRequest(), Utilities.Stubs.FakeFile(), Utilities.Stubs.TwoImages(), "user-id", TestContext.Current.CancellationToken);

        // Assert
        cityAreas.Verify(c => c.TrailsMovedAsync(
            It.Is<IReadOnlyCollection<int>>(ids => ids.SequenceEqual(new[] { 42 })), It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task AddTrail_PutsTheExampleImagesAfterTheUploadedOnes()
    {
        // Arrange
        var repo = new Mock<ITrailRepository>();
        Trail? saved = null;
        repo.Setup(r => r.AddTrailAsync(It.IsAny<Trail>(), It.IsAny<CancellationToken>()))
            .Callback((Trail t, CancellationToken _) => saved = t)
            .ReturnsAsync((Trail t, CancellationToken _) => RepositoryResult<Trail>.Success(t));

        // Act
        await Build(repo).AddTrailAsync(ValidRequest(), Utilities.Stubs.FakeFile(), Utilities.Stubs.TwoImages(), "user-id", TestContext.Current.CancellationToken);

        // Assert
        saved.Should().NotBeNull();
        saved.TrailImages.Should().NotBeNull();
        var images = saved.TrailImages.OrderBy(i => i.SortOrder).ToList();
        images.Should().HaveCount(2 + ExampleTrailImages.Paths.Count);
        images.Take(2).Should().AllSatisfy(i => i.ImageUrl.Should().NotStartWith("mock/"));
        images.Skip(2).Select(i => i.ImageUrl).Should().Equal(ExampleTrailImages.Paths);
        images.Select(i => i.SortOrder).Should().OnlyHaveUniqueItems();
    }

    [Fact]
    public async Task AddTrail_UploadsThroughMediaUploadService_SoMetadataIsStripped()
    {
        // Arrange
        var repo = new Mock<ITrailRepository>();
        repo.Setup(r => r.AddTrailAsync(It.IsAny<Trail>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync((Trail t, CancellationToken _) => RepositoryResult<Trail>.Success(t));

        var webDav = Utilities.MockFactory.WebDavService();
        var mediaUpload = Utilities.MockFactory.MediaUploadService();

        // Act
        var result = await Build(repo, webDav, mediaUpload).AddTrailAsync(ValidRequest(), Utilities.Stubs.FakeFile(), Utilities.Stubs.TwoImages(), "user-id", TestContext.Current.CancellationToken);

        // Assert
        result.Success.Should().BeTrue();
        mediaUpload.Verify(m => m.ProcessAndUploadAsync(It.IsAny<Stream>(), "symbols", It.IsAny<ImageProcessingOptions>()), Times.Once);
        mediaUpload.Verify(m => m.ProcessAndUploadAsync(It.IsAny<Stream>(), "trails", It.IsAny<ImageProcessingOptions>()), Times.Exactly(2));
        webDav.Verify(w => w.UploadFileAsync(It.IsAny<Stream>(), It.IsAny<string>(), It.IsAny<string>()), Times.Never);
    }

    [Theory]
    [InlineData("""[{"latitude":57.62,"longitude":12.80}]""")]
    [InlineData("not json")]
    [InlineData("""[{"latitude":97.62,"longitude":12.80},{"latitude":57.63,"longitude":12.81}]""")]
    public async Task AddTrail_WithInvalidCoordinates_UploadsNothing(string coordinates)
    {
        // Arrange
        var request = ValidRequest();
        request.Coordinates = coordinates;

        var mediaUpload = Utilities.MockFactory.MediaUploadService();

        // Act
        var result = await Build(mediaUpload: mediaUpload).AddTrailAsync(request, Utilities.Stubs.FakeFile(), Utilities.Stubs.TwoImages(), "user-id", TestContext.Current.CancellationToken);

        // Assert
        result.Message.Should().NotBeNull();
        result.Message.StatusCode.Should().Be(400);
        mediaUpload.Verify(m => m.ProcessAndUploadAsync(It.IsAny<Stream>(), It.IsAny<string>(), It.IsAny<ImageProcessingOptions>()), Times.Never);
    }

    [Fact]
    public async Task AddTrail_WhenUploadFails_ReturnsInternalServerError()
    {
        // Arrange
        var mediaUpload = new Mock<IMediaUploadService>();
        mediaUpload.Setup(m => m.ProcessAndUploadAsync(It.IsAny<Stream>(), It.IsAny<string>(), It.IsAny<ImageProcessingOptions>()))
            .ReturnsAsync(Result.Fail<UploadedMedia>(new Message(500, "Upload failed")));

        // Act
        var result = await Build(mediaUpload: mediaUpload).AddTrailAsync(ValidRequest(), Utilities.Stubs.FakeFile(), Utilities.Stubs.TwoImages(), "user-id", TestContext.Current.CancellationToken);

        // Assert
        result.Success.Should().BeFalse();
        result.Message.Should().NotBeNull();
        result.Message.StatusCode.Should().Be(500);
    }

    [Fact]
    public async Task AddTrail_WhenUploadThrowsException_ReturnsInternalServerError()
    {
        // Arrange — throw on the very first upload, so uploadedUrls is empty and no cleanup is expected
        var webDav = Utilities.MockFactory.WebDavService();
        var mediaUpload = new Mock<IMediaUploadService>();
        mediaUpload.Setup(m => m.ProcessAndUploadAsync(It.IsAny<Stream>(), It.IsAny<string>(), It.IsAny<ImageProcessingOptions>()))
            .ThrowsAsync(new Exception("network error"));

        // Act
        var result = await Build(webDav: webDav, mediaUpload: mediaUpload).AddTrailAsync(ValidRequest(), Utilities.Stubs.FakeFile(), Utilities.Stubs.TwoImages(), "user-id", TestContext.Current.CancellationToken);

        // Assert
        result.Success.Should().BeFalse();
        result.Message.Should().NotBeNull();
        result.Message.StatusCode.Should().Be(500);
        webDav.Verify(w => w.DeleteFileAsync(It.IsAny<string>()), Times.Never);
    }

    [Fact]
    public async Task AddTrail_WhenImageUploadThrowsAfterSymbolUploaded_CleansUpSymbol()
    {
        // Arrange — symbol upload succeeds (adds URL), first image upload throws
        var repo = new Mock<ITrailRepository>();
        var webDav = Utilities.MockFactory.WebDavService();
        var mediaUpload = new Mock<IMediaUploadService>();
        mediaUpload.SetupSequence(m => m.ProcessAndUploadAsync(It.IsAny<Stream>(), It.IsAny<string>(), It.IsAny<ImageProcessingOptions>()))
            .ReturnsAsync(Result.Ok(new UploadedMedia("symbols/symbol.jpg", 100, 100, 1234)))
            .ThrowsAsync(new Exception("disk full"));

        // Act
        var result = await Build(repo, webDav, mediaUpload).AddTrailAsync(ValidRequest(), Utilities.Stubs.FakeFile(), Utilities.Stubs.TwoImages(), "user-id", TestContext.Current.CancellationToken);

        // Assert
        result.Success.Should().BeFalse();
        result.Message.Should().NotBeNull();
        result.Message.StatusCode.Should().Be(500);
        webDav.Verify(w => w.DeleteFileAsync("symbols/symbol.jpg"), Times.Once);
    }

    [Fact]
    public async Task AddTrail_WhenImageUploadFailsAfterSymbolUploaded_CleansUpSymbol()
    {
        // Arrange — symbol upload succeeds, first image upload returns a failed result
        var repo = new Mock<ITrailRepository>();
        var webDav = Utilities.MockFactory.WebDavService();
        var mediaUpload = new Mock<IMediaUploadService>();
        mediaUpload.SetupSequence(m => m.ProcessAndUploadAsync(It.IsAny<Stream>(), It.IsAny<string>(), It.IsAny<ImageProcessingOptions>()))
            .ReturnsAsync(Result.Ok(new UploadedMedia("symbols/symbol.jpg", 100, 100, 1234)))
            .ReturnsAsync(Result.Fail<UploadedMedia>(new Message(500, "Upload failed")));

        // Act
        var result = await Build(repo, webDav, mediaUpload).AddTrailAsync(ValidRequest(), Utilities.Stubs.FakeFile(), Utilities.Stubs.TwoImages(), "user-id", TestContext.Current.CancellationToken);

        // Assert
        result.Success.Should().BeFalse();
        result.Message.Should().NotBeNull();
        result.Message.StatusCode.Should().Be(500);
        webDav.Verify(w => w.DeleteFileAsync("symbols/symbol.jpg"), Times.Once);
    }

    [Fact]
    public async Task AddTrail_WhenRepositoryFails_ReturnsInternalServerError()
    {
        // Arrange
        var repo = new Mock<ITrailRepository>();
        repo.Setup(r => r.AddTrailAsync(It.IsAny<Trail>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<Trail>.Error());

        // Act
        var result = await Build(repo).AddTrailAsync(ValidRequest(), null, null, "user-id", TestContext.Current.CancellationToken);

        // Assert
        result.Success.Should().BeFalse();
        result.Message.Should().NotBeNull();
        result.Message.StatusCode.Should().Be(500);
    }

    [Fact]
    public async Task AddTrail_WhenRepositoryFails_CleansUpUploadedImages()
    {
        // Arrange
        var repo = new Mock<ITrailRepository>();
        repo.Setup(r => r.AddTrailAsync(It.IsAny<Trail>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<Trail>.Error());

        var webDav = Utilities.MockFactory.WebDavService();
        var mediaUpload = new Mock<IMediaUploadService>();
        mediaUpload.SetupSequence(m => m.ProcessAndUploadAsync(It.IsAny<Stream>(), It.IsAny<string>(), It.IsAny<ImageProcessingOptions>()))
            .ReturnsAsync(Result.Ok(new UploadedMedia("symbols/symbol.jpg", 100, 100, 1234)))
            .ReturnsAsync(Result.Ok(new UploadedMedia("trails/img1.jpg", 800, 600, 2345)))
            .ReturnsAsync(Result.Ok(new UploadedMedia("trails/img2.jpg", 800, 600, 3456)));

        // Act
        var result = await Build(repo, webDav, mediaUpload).AddTrailAsync(ValidRequest(), Utilities.Stubs.FakeFile(), Utilities.Stubs.TwoImages(), "user-id", TestContext.Current.CancellationToken);

        // Assert
        result.Message.Should().NotBeNull();
        result.Message.StatusCode.Should().Be(500);
        webDav.Verify(w => w.DeleteFileAsync("symbols/symbol.jpg"), Times.Once);
        webDav.Verify(w => w.DeleteFileAsync("trails/img1.jpg"), Times.Once);
        webDav.Verify(w => w.DeleteFileAsync("trails/img2.jpg"), Times.Once);
    }

    [Fact]
    public async Task AddTrail_WithSymbolAndImages_SymbolUrlNotStoredAsTrailImage()
    {
        // Arrange
        Trail? capturedTrail = null;
        var repo = new Mock<ITrailRepository>();
        repo.Setup(r => r.AddTrailAsync(It.IsAny<Trail>(), It.IsAny<CancellationToken>()))
            .Callback<Trail, CancellationToken>((t, _) => capturedTrail = t)
            .ReturnsAsync((Trail t, CancellationToken _) => RepositoryResult<Trail>.Success(t));

        var mediaUpload = new Mock<IMediaUploadService>();
        mediaUpload.SetupSequence(m => m.ProcessAndUploadAsync(It.IsAny<Stream>(), It.IsAny<string>(), It.IsAny<ImageProcessingOptions>()))
            .ReturnsAsync(Result.Ok(new UploadedMedia("symbols/symbol.jpg", 100, 100, 1234)))
            .ReturnsAsync(Result.Ok(new UploadedMedia("trails/img1.jpg", 800, 600, 2345)))
            .ReturnsAsync(Result.Ok(new UploadedMedia("trails/img2.jpg", 800, 600, 3456)));

        // Act
        var result = await Build(repo, mediaUpload: mediaUpload).AddTrailAsync(ValidRequest(), Utilities.Stubs.FakeFile(), Utilities.Stubs.TwoImages(), "user-id", TestContext.Current.CancellationToken);

        // Assert
        result.Success.Should().BeTrue();
        capturedTrail.Should().NotBeNull();
        capturedTrail.TrailSymbolImage.Should().Be("symbols/symbol.jpg");
        capturedTrail.TrailImages.Should().NotBeNull();
        capturedTrail.TrailImages.Select(i => i.ImageUrl).Except(ExampleTrailImages.Paths)
            .Should().Equal("trails/img1.jpg", "trails/img2.jpg");
        // The path is persisted, so it has to carry the schema's SRID, not the NTS default of 0.
        capturedTrail.GeoPath.Should().NotBeNull();
        capturedTrail.GeoPath.SRID.Should().Be(GeoPointFactory.Wgs84Srid);
    }

    [Fact]
    public async Task AddTrail_WithImages_ResponseImageUrlsHaveBaseUrlPrepended()
    {
        // Arrange
        var repo = new Mock<ITrailRepository>();
        repo.Setup(r => r.AddTrailAsync(It.IsAny<Trail>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync((Trail t, CancellationToken _) => RepositoryResult<Trail>.Success(t));

        var mediaUpload = new Mock<IMediaUploadService>();
        mediaUpload.Setup(m => m.ProcessAndUploadAsync(It.IsAny<Stream>(), It.IsAny<string>(), It.IsAny<ImageProcessingOptions>()))
            .ReturnsAsync(Result.Ok(new UploadedMedia("trails/img.jpg", 800, 600, 2345)));

        // Act
        var result = await Build(repo, mediaUpload: mediaUpload).AddTrailAsync(ValidRequest(), null, Utilities.Stubs.TwoImages(), "user-id", TestContext.Current.CancellationToken);

        // Assert
        result.Success.Should().BeTrue();
        result.Value.Should().NotBeNull();
        result.Value.TrailImagesResponse.Should().NotBeNull();
        result.Value.TrailImagesResponse.Should().NotBeEmpty();
        result.Value.TrailImagesResponse.Should().AllSatisfy(img =>
            img.ImageUrl.Should().StartWith("http://stigvidd.se/testing/"));
    }

    [Fact]
    public async Task GetPopularTrailOverviews_WhenSuccess_ReturnsTrails()
    {
        // Arrange
        IReadOnlyCollection<TrailOverviewProjection> overviews =
        [
            new TrailOverviewProjection(Utilities.Identifiers.Trail4, "Trail A", 5M, 4.2M, null)
        ];
        var repo = new Mock<ITrailRepository>();
        repo.Setup(r => r.GetPopularTrailOverviewsAsync(It.IsAny<double?>(), It.IsAny<double?>(), It.IsAny<Expression<Func<Trail, TrailOverviewProjection>>>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<IReadOnlyCollection<TrailOverviewProjection>>.Success(overviews));

        // Act
        var result = await Build(repo).GetPopularTrailOverviewsAsync(null, null, TestContext.Current.CancellationToken);

        // Assert
        result.Success.Should().BeTrue();
        result.Value.Should().HaveCount(1);
    }

    [Fact]
    public async Task GetPopularTrailOverviews_WhenExceptionThrown_ReturnsInternalServerError()
    {
        // Arrange
        var repo = new Mock<ITrailRepository>();
        repo.Setup(r => r.GetPopularTrailOverviewsAsync(It.IsAny<double?>(), It.IsAny<double?>(), It.IsAny<Expression<Func<Trail, TrailOverviewProjection>>>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<IReadOnlyCollection<TrailOverviewProjection>>.Error());

        // Act
        var result = await Build(repo).GetPopularTrailOverviewsAsync(57.0, 12.0, TestContext.Current.CancellationToken);

        // Assert
        result.Success.Should().BeFalse();
        result.Message.Should().NotBeNull();
        result.Message.StatusCode.Should().Be(500);
    }

    [Fact]
    public async Task GetAllTrailsWithBasicInfo_WhenSuccess_ReturnsTrails()
    {
        // Arrange
        IReadOnlyCollection<TrailShortInfoProjection> trails =
        [
            new TrailShortInfoProjection(Utilities.Identifiers.Trail4, "Trail A", 5M, true, 2, "Gothenburg", 4.5M, null, null, true)
        ];
        var repo = new Mock<ITrailRepository>();
        repo.Setup(r => r.GetAllTrailsWithBasicInfoAsync(It.IsAny<Expression<Func<Trail, TrailShortInfoProjection>>>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<IReadOnlyCollection<TrailShortInfoProjection>>.Success(trails));

        // Act
        var result = await Build(repo).GetAllTrailsWithBasicInfoAsync(TestContext.Current.CancellationToken);

        // Assert
        result.Success.Should().BeTrue();
        result.Value.Should().HaveCount(1);
        result.Value.First().AverageRating.Should().Be(4.5M);
        result.Value.First().IsContribution.Should().BeTrue();
    }

    [Fact]
    public async Task GetAllTrailsWithBasicInfo_WhenRepositoryFails_ReturnsInternalServerError()
    {
        // Arrange
        var repo = new Mock<ITrailRepository>();
        repo.Setup(r => r.GetAllTrailsWithBasicInfoAsync(It.IsAny<Expression<Func<Trail, TrailShortInfoProjection>>>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<IReadOnlyCollection<TrailShortInfoProjection>>.Error());

        // Act
        var result = await Build(repo).GetAllTrailsWithBasicInfoAsync(TestContext.Current.CancellationToken);

        // Assert
        result.Success.Should().BeFalse();
        result.Message.Should().NotBeNull();
        result.Message.StatusCode.Should().Be(500);
    }

    [Fact]
    public async Task GetAllTrailsWithBasicInfo_WhenExceptionThrown_PropagatesException()
    {
        // Arrange
        var repo = new Mock<ITrailRepository>();
        repo.Setup(r => r.GetAllTrailsWithBasicInfoAsync(It.IsAny<Expression<Func<Trail, TrailShortInfoProjection>>>(), It.IsAny<CancellationToken>()))
            .ThrowsAsync(new InvalidOperationException("database unavailable"));

        // Act & Assert
        await Build(repo)
            .Invoking(s => s.GetAllTrailsWithBasicInfoAsync(TestContext.Current.CancellationToken))
            .Should().ThrowAsync<InvalidOperationException>();
    }

    [Fact]
    public async Task GetAllTrailsForAdmin_WhenRepositoryFails_ReturnsInternalServerError()
    {
        // Arrange
        var repo = new Mock<ITrailRepository>();
        repo.Setup(r => r.GetAllTrailsForAdminAsync(It.IsAny<Expression<Func<AdminTrailSource, AdminTrailListItemResponse>>>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<IReadOnlyCollection<AdminTrailListItemResponse>>.Error());

        // Act
        var result = await Build(repo).GetAllTrailsForAdminAsync(TestContext.Current.CancellationToken);

        // Assert
        result.Success.Should().BeFalse();
        result.Message.Should().NotBeNull();
        result.Message.StatusCode.Should().Be(500);
    }

    [Fact]
    public async Task GetTrailForAdmin_ReadsThroughTheAdminQuery()
    {
        // Arrange
        var repo = new Mock<ITrailRepository>();
        repo.Setup(r => r.GetTrailByIdentifierForAdminAsync(It.IsAny<string>(), It.IsAny<Expression<Func<Trail, TrailWithContributionProjection>>>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<TrailWithContributionProjection>.Success(new TrailWithContributionProjection(StubTrailResponse(), null)));

        // Act
        var result = await Build(repo).GetTrailForAdminAsync(Utilities.Identifiers.Trail4, TestContext.Current.CancellationToken);

        // Assert
        result.Success.Should().BeTrue();
        repo.Verify(r => r.GetTrailByIdentifierAsync(It.IsAny<string>(), It.IsAny<Expression<Func<Trail, TrailWithContributionProjection>>>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task GetTrailForAdmin_WhenNotFound_ReturnsNotFound()
    {
        // Arrange
        var repo = new Mock<ITrailRepository>();
        repo.Setup(r => r.GetTrailByIdentifierForAdminAsync(It.IsAny<string>(), It.IsAny<Expression<Func<Trail, TrailWithContributionProjection>>>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<TrailWithContributionProjection>.NotFound());

        // Act
        var result = await Build(repo).GetTrailForAdminAsync("missing", TestContext.Current.CancellationToken);

        // Assert
        result.Success.Should().BeFalse();
        result.Message.Should().NotBeNull();
        result.Message.StatusCode.Should().Be(404);
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task SetTrailVerified_WhenFound_PassesTheFlagThrough(bool isVerified)
    {
        // Arrange
        var repo = new Mock<ITrailRepository>();
        repo.Setup(r => r.SetTrailVerifiedAsync(Utilities.Identifiers.Trail4, isVerified, It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult.Success());

        // Act
        var result = await Build(repo).SetTrailVerifiedAsync(Utilities.Identifiers.Trail4, isVerified, TestContext.Current.CancellationToken);

        // Assert
        result.Success.Should().BeTrue();
        repo.Verify(r => r.SetTrailVerifiedAsync(Utilities.Identifiers.Trail4, isVerified, It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task SetTrailVerified_WhenNotFound_ReturnsNotFound()
    {
        // Arrange
        var repo = new Mock<ITrailRepository>();
        repo.Setup(r => r.SetTrailVerifiedAsync(It.IsAny<string>(), It.IsAny<bool>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult.NotFound());

        // Act
        var result = await Build(repo).SetTrailVerifiedAsync("missing", true, TestContext.Current.CancellationToken);

        // Assert
        result.Success.Should().BeFalse();
        result.Message.Should().NotBeNull();
        result.Message.StatusCode.Should().Be(404);
    }

    [Fact]
    public async Task SetTrailVerified_WhenRepositoryFails_ReturnsInternalServerError()
    {
        // Arrange
        var repo = new Mock<ITrailRepository>();
        repo.Setup(r => r.SetTrailVerifiedAsync(It.IsAny<string>(), It.IsAny<bool>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult.Error());

        // Act
        var result = await Build(repo).SetTrailVerifiedAsync("any", true, TestContext.Current.CancellationToken);

        // Assert
        result.Success.Should().BeFalse();
        result.Message.Should().NotBeNull();
        result.Message.StatusCode.Should().Be(500);
    }

    [Fact]
    public async Task GetAllTrailMarkers_WhenSuccess_ReturnsMarkers()
    {
        // Arrange
        IReadOnlyCollection<TrailMarkerProjection> markers =
        [
            new TrailMarkerProjection(Utilities.Identifiers.Trail4, "Trail A", false, 57.6M, 12.8M)
        ];
        var repo = new Mock<ITrailRepository>();
        repo.Setup(r => r.GetAllTrailMarkersAsync(It.IsAny<Expression<Func<Trail, TrailMarkerProjection>>>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<IReadOnlyCollection<TrailMarkerProjection>>.Success(markers));

        // Act
        var result = await Build(repo).GetAllTrailMarkersAsync(TestContext.Current.CancellationToken);

        // Assert
        result.Success.Should().BeTrue();
        result.Value.Should().HaveCount(1);
    }

    [Fact]
    public async Task GetAllTrailMarkers_WhenRepositoryFails_ReturnsInternalServerError()
    {
        // Arrange
        var repo = new Mock<ITrailRepository>();
        repo.Setup(r => r.GetAllTrailMarkersAsync(It.IsAny<Expression<Func<Trail, TrailMarkerProjection>>>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<IReadOnlyCollection<TrailMarkerProjection>>.Error());

        // Act
        var result = await Build(repo).GetAllTrailMarkersAsync(TestContext.Current.CancellationToken);

        // Assert
        result.Success.Should().BeFalse();
        result.Message.Should().NotBeNull();
        result.Message.StatusCode.Should().Be(500);
    }

    [Fact]
    public async Task GetAllTrailMarkers_WhenExceptionThrown_PropagatesException()
    {
        // Arrange — no try/catch in the service method, so unexpected exceptions bubble up
        var repo = new Mock<ITrailRepository>();
        repo.Setup(r => r.GetAllTrailMarkersAsync(It.IsAny<Expression<Func<Trail, TrailMarkerProjection>>>(), It.IsAny<CancellationToken>()))
            .ThrowsAsync(new InvalidOperationException("database unavailable"));

        // Act & Assert
        await Build(repo)
            .Invoking(s => s.GetAllTrailMarkersAsync(TestContext.Current.CancellationToken))
            .Should().ThrowAsync<InvalidOperationException>();
    }

    [Fact]
    public async Task GetTrailCard_WhenNotFound_ReturnsNotFound()
    {
        // Arrange
        var repo = new Mock<ITrailRepository>();
        repo.Setup(r => r.GetTrailByIdentifierAsync(
                It.IsAny<string>(),
                It.IsAny<Expression<Func<Trail, TrailCardProjection>>>(),
                It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<TrailCardProjection>.NotFound());

        // Act
        var result = await Build(repo).GetTrailCardByIdentifierAsync("no-trail", TestContext.Current.CancellationToken);

        // Assert
        result.Success.Should().BeFalse();
        result.Message.Should().NotBeNull();
        result.Message.StatusCode.Should().Be(404);
    }

    [Fact]
    public async Task GetTrailCard_WhenRepositoryErrors_ReturnsInternalServerError()
    {
        // Arrange
        var repo = new Mock<ITrailRepository>();
        repo.Setup(r => r.GetTrailByIdentifierAsync(
                It.IsAny<string>(),
                It.IsAny<Expression<Func<Trail, TrailCardProjection>>>(),
                It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<TrailCardProjection>.Error());

        // Act
        var result = await Build(repo).GetTrailCardByIdentifierAsync("any-trail", TestContext.Current.CancellationToken);

        // Assert
        result.Success.Should().BeFalse();
        result.Message.Should().NotBeNull();
        result.Message.StatusCode.Should().Be(500);
    }

    [Fact]
    public async Task GetTrailCard_WhenFound_ReturnsCard()
    {
        // Arrange
        var projection = new TrailCardProjection(
            Utilities.Identifiers.Trail4, "Vildmarksleden Årås", 8.5M, 2, true, 4.0M,
            new TrailCardImageProjection("img-aras-1", "trails/img.jpg"));
        var repo = new Mock<ITrailRepository>();
        repo.Setup(r => r.GetTrailByIdentifierAsync(
                Utilities.Identifiers.Trail4,
                It.IsAny<Expression<Func<Trail, TrailCardProjection>>>(),
                It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<TrailCardProjection>.Success(projection));

        // Act
        var result = await Build(repo).GetTrailCardByIdentifierAsync(Utilities.Identifiers.Trail4, TestContext.Current.CancellationToken);

        // Assert
        result.Success.Should().BeTrue();
        result.Value.Should().NotBeNull();
        result.Value.Identifier.Should().Be(Utilities.Identifiers.Trail4);
        result.Value.Name.Should().Be("Vildmarksleden Årås");
        result.Value.AverageRating.Should().Be(4.0M);
        result.Value.Image.Should().NotBeNull();
    }

    [Fact]
    public async Task GetTrailCard_WhenFound_ImageUrlHasBaseUrlPrepended()
    {
        // Arrange
        var projection = new TrailCardProjection(
            Utilities.Identifiers.Trail4, "Trail", 5M, 1, false, 3.0M,
            new TrailCardImageProjection("img-1", "trails/img.jpg"));
        var repo = new Mock<ITrailRepository>();
        repo.Setup(r => r.GetTrailByIdentifierAsync(
                It.IsAny<string>(),
                It.IsAny<Expression<Func<Trail, TrailCardProjection>>>(),
                It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<TrailCardProjection>.Success(projection));

        // Act
        var result = await Build(repo).GetTrailCardByIdentifierAsync(Utilities.Identifiers.Trail4, TestContext.Current.CancellationToken);

        // Assert
        result.Value.Should().NotBeNull();
        result.Value.Image.Should().NotBeNull();
        result.Value.Image.ImageUrl.Should().Be("http://stigvidd.se/testing/trails/img.jpg");
    }

    [Fact]
    public async Task GetTrailCard_WhenFound_AndTrailHasNoImages_ImageIsNull()
    {
        // Arrange
        var projection = new TrailCardProjection(
            Utilities.Identifiers.Trail4, "Trail", 5M, 1, false, 3.0M, null);
        var repo = new Mock<ITrailRepository>();
        repo.Setup(r => r.GetTrailByIdentifierAsync(
                It.IsAny<string>(),
                It.IsAny<Expression<Func<Trail, TrailCardProjection>>>(),
                It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<TrailCardProjection>.Success(projection));

        // Act
        var result = await Build(repo).GetTrailCardByIdentifierAsync(Utilities.Identifiers.Trail4, TestContext.Current.CancellationToken);

        // Assert
        result.Success.Should().BeTrue();
        result.Value.Should().NotBeNull();
        result.Value.Image.Should().BeNull();
    }

    [Fact]
    public async Task GetPopularContributedTrails_PicksPerPositionFromOneCachedRanking()
    {
        // Arrange
        var repo = new Mock<ITrailRepository>();
        repo.Setup(r => r.GetContributionRankingInputsAsync(It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<IReadOnlyCollection<ContributionRankingInput>>.Success(
            [
                new ContributionRankingInput("kiruna", [new RankedReview(5m, DateTime.UtcNow)], [], 67.8558, 20.2253),
                new ContributionRankingInput("gothenburg", [], [], 57.7089, 11.9746),
            ]));
        repo.Setup(r => r.GetTrailsByIdentifiersAsync(
                It.IsAny<IReadOnlyCollection<string>>(),
                It.IsAny<Expression<Func<Trail, TrailCardProjection>>>(),
                It.IsAny<CancellationToken>()))
            .ReturnsAsync((IReadOnlyCollection<string> ids, Expression<Func<Trail, TrailCardProjection>> _, CancellationToken _) =>
                RepositoryResult<IReadOnlyCollection<TrailCardProjection>>.Success(
                    ids.Select(id => new TrailCardProjection(id, id, 3M, 1, false, 0M, null)).ToList()));
        var service = Build(repo);
        var ct = TestContext.Current.CancellationToken;

        // Act
        var anywhere = await service.GetPopularContributedTrailsAsync(null, null, ct);
        var nearGothenburg = await service.GetPopularContributedTrailsAsync(57.70, 11.97, ct);

        // Assert
        anywhere.Success.Should().BeTrue();
        anywhere.Value.Should().NotBeNull();
        anywhere.Value.Select(c => c.Identifier).Should().Equal("kiruna", "gothenburg");
        nearGothenburg.Success.Should().BeTrue();
        nearGothenburg.Value.Should().NotBeNull();
        nearGothenburg.Value.Select(c => c.Identifier).Should().Equal("gothenburg");
        repo.Verify(r => r.GetContributionRankingInputsAsync(It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task GetTrailCards_WhenSuccess_ReturnsCards()
    {
        // Arrange
        IReadOnlyCollection<TrailCardProjection> projections =
        [
            new TrailCardProjection(Utilities.Identifiers.Trail4, "Trail A", 5M, 1, true, 4.0M, null),
            new TrailCardProjection("trail-b", "Trail B", 8M, 2, false, 3.0M, null)
        ];
        var repo = new Mock<ITrailRepository>();
        repo.Setup(r => r.GetTrailsByIdentifiersAsync(
                It.IsAny<IReadOnlyCollection<string>>(),
                It.IsAny<Expression<Func<Trail, TrailCardProjection>>>(),
                It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<IReadOnlyCollection<TrailCardProjection>>.Success(projections));

        // Act
        var result = await Build(repo).GetTrailCardsByIdentifiersAsync(
            [Utilities.Identifiers.Trail4, "trail-b"], TestContext.Current.CancellationToken);

        // Assert
        result.Success.Should().BeTrue();
        result.Value.Should().HaveCount(2);
        result.Value.Should().Contain(c => c.Identifier == Utilities.Identifiers.Trail4);
    }

    [Fact]
    public async Task GetTrailCards_WhenRepositoryErrors_ReturnsInternalServerError()
    {
        // Arrange
        var repo = new Mock<ITrailRepository>();
        repo.Setup(r => r.GetTrailsByIdentifiersAsync(
                It.IsAny<IReadOnlyCollection<string>>(),
                It.IsAny<Expression<Func<Trail, TrailCardProjection>>>(),
                It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<IReadOnlyCollection<TrailCardProjection>>.Error());

        // Act
        var result = await Build(repo).GetTrailCardsByIdentifiersAsync(["any-trail"], TestContext.Current.CancellationToken);

        // Assert
        result.Success.Should().BeFalse();
        result.Message.Should().NotBeNull();
        result.Message.StatusCode.Should().Be(500);
    }

    [Fact]
    public async Task GetTrailCards_WhenNoneFound_ReturnsEmptyCollection()
    {
        // Arrange
        var repo = new Mock<ITrailRepository>();
        repo.Setup(r => r.GetTrailsByIdentifiersAsync(
                It.IsAny<IReadOnlyCollection<string>>(),
                It.IsAny<Expression<Func<Trail, TrailCardProjection>>>(),
                It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<IReadOnlyCollection<TrailCardProjection>>.Success([]));

        // Act
        var result = await Build(repo).GetTrailCardsByIdentifiersAsync(["no-trail"], TestContext.Current.CancellationToken);

        // Assert
        result.Success.Should().BeTrue();
        result.Value.Should().BeEmpty();
    }

    [Fact]
    public async Task GetTrailCards_WhenFound_ImageUrlHasBaseUrlPrepended()
    {
        // Arrange
        IReadOnlyCollection<TrailCardProjection> projections =
        [
            new TrailCardProjection(
                Utilities.Identifiers.Trail4, "Trail", 5M, 1, false, 3.0M,
                new TrailCardImageProjection("img-1", "trails/img.jpg"))
        ];
        var repo = new Mock<ITrailRepository>();
        repo.Setup(r => r.GetTrailsByIdentifiersAsync(
                It.IsAny<IReadOnlyCollection<string>>(),
                It.IsAny<Expression<Func<Trail, TrailCardProjection>>>(),
                It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<IReadOnlyCollection<TrailCardProjection>>.Success(projections));

        // Act
        var result = await Build(repo).GetTrailCardsByIdentifiersAsync(
            [Utilities.Identifiers.Trail4], TestContext.Current.CancellationToken);

        // Assert
        result.Success.Should().BeTrue();
        result.Value.Should().ContainSingle();
        var image = result.Value.First().Image;
        image.Should().NotBeNull();
        image.ImageUrl.Should().Be("http://stigvidd.se/testing/trails/img.jpg");
    }

    [Fact]
    public async Task GetCoordinates_WhenError_ReturnsInternalServerError()
    {
        // Arrange
        var repo = new Mock<ITrailRepository>();
        repo.Setup(r => r.GetCoordinatesByTrailIdentifierAsync(It.IsAny<string>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<string>.Error());

        // Act
        var result = await Build(repo).GetCoordinatesByTrailIdentifierAsync(Utilities.Identifiers.Trail4, TestContext.Current.CancellationToken);

        // Assert
        result.Success.Should().BeFalse();
        result.Message.Should().NotBeNull();
        result.Message.StatusCode.Should().Be(500);
    }

    [Fact]
    public async Task UpdateTrail_WhenFound_ReturnsSuccess()
    {
        // Arrange
        var updatedTrail = new Trail
        {
            Identifier = Utilities.Identifiers.Trail4,
            Name = "Updated Trail",
            TrailLength = 12.0M,
        };
        var repo = new Mock<ITrailRepository>();
        repo.Setup(r => r.UpdateTrailAsync(It.IsAny<Trail>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<Trail>.Success(updatedTrail));

        // Act
        var result = await Build(repo).UpdateTrailAsync(ValidUpdateRequest(), Utilities.Identifiers.Trail4, TestContext.Current.CancellationToken);

        // Assert
        result.Success.Should().BeTrue();
        result.Value.Should().NotBeNull();
        result.Value.Name.Should().Be("Updated Trail");
    }

    [Fact]
    public async Task UpdateTrail_WhenNotFound_ReturnsNotFound()
    {
        // Arrange
        var repo = new Mock<ITrailRepository>();
        repo.Setup(r => r.UpdateTrailAsync(It.IsAny<Trail>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<Trail>.NotFound());

        // Act
        var result = await Build(repo).UpdateTrailAsync(ValidUpdateRequest(), "no-trail", TestContext.Current.CancellationToken);

        // Assert
        result.Success.Should().BeFalse();
        result.Message.Should().NotBeNull();
        result.Message.StatusCode.Should().Be(404);
    }

    [Fact]
    public async Task UpdateTrail_WhenError_ReturnsInternalServerError()
    {
        // Arrange
        var repo = new Mock<ITrailRepository>();
        repo.Setup(r => r.UpdateTrailAsync(It.IsAny<Trail>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<Trail>.Error());

        // Act
        var result = await Build(repo).UpdateTrailAsync(ValidUpdateRequest(), Utilities.Identifiers.Trail4, TestContext.Current.CancellationToken);

        // Assert
        result.Success.Should().BeFalse();
        result.Message.Should().NotBeNull();
        result.Message.StatusCode.Should().Be(500);
    }

    [Fact]
    public async Task AddTrailImages_WhenSuccess_ReturnsImagesWithBaseUrlPrepended()
    {
        // Arrange
        IReadOnlyCollection<TrailImage> savedImages =
        [
            new TrailImage { Identifier = "img-new-1", ImageUrl = "trails/img1.jpg" },
            new TrailImage { Identifier = "img-new-2", ImageUrl = "trails/img2.jpg" },
        ];
        var repo = new Mock<ITrailRepository>();
        repo.Setup(r => r.GetTrailIdByIdentifierAsync(It.IsAny<string>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<int>.Success(4));
        repo.Setup(r => r.AddTrailImagesAsync(It.IsAny<int>(), It.IsAny<IReadOnlyCollection<TrailImage>>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<IReadOnlyCollection<TrailImage>>.Success(savedImages));

        // Act
        var result = await Build(repo).AddTrailImagesAsync(Utilities.Identifiers.Trail4, Utilities.Stubs.TwoImages(), new ImageProcessingOptions(), TestContext.Current.CancellationToken);

        // Assert
        result.Success.Should().BeTrue();
        result.Value.Should().NotBeNull();
        result.Value.Should().HaveCount(2);
        result.Value.Should().AllSatisfy(img => img.ImageUrl.Should().StartWith("http://stigvidd.se/testing/"));
    }

    [Fact]
    public async Task AddTrailImages_WhenTrailNotFound_ReturnsNotFound()
    {
        // Arrange
        var repo = new Mock<ITrailRepository>();
        repo.Setup(r => r.GetTrailIdByIdentifierAsync(It.IsAny<string>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<int>.NotFound());

        // Act
        var result = await Build(repo).AddTrailImagesAsync("no-trail", Utilities.Stubs.TwoImages(), new ImageProcessingOptions(), TestContext.Current.CancellationToken);

        // Assert
        result.Success.Should().BeFalse();
        result.Message.Should().NotBeNull();
        result.Message.StatusCode.Should().Be(404);
    }

    [Fact]
    public async Task AddTrailImages_WhenUploadFails_ReturnsInternalServerError()
    {
        // Arrange
        var repo = new Mock<ITrailRepository>();
        repo.Setup(r => r.GetTrailIdByIdentifierAsync(It.IsAny<string>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<int>.Success(4));
        var mediaUpload = new Mock<IMediaUploadService>();
        mediaUpload.Setup(m => m.ProcessAndUploadAsync(It.IsAny<Stream>(), It.IsAny<string>(), It.IsAny<ImageProcessingOptions>()))
            .ReturnsAsync(Result.Fail<UploadedMedia>(new Message(500, "Upload failed")));

        // Act
        var result = await Build(repo, mediaUpload: mediaUpload).AddTrailImagesAsync(Utilities.Identifiers.Trail4, Utilities.Stubs.TwoImages(), new ImageProcessingOptions(), TestContext.Current.CancellationToken);

        // Assert
        result.Success.Should().BeFalse();
        result.Message.Should().NotBeNull();
        result.Message.StatusCode.Should().Be(500);
    }

    [Fact]
    public async Task AddTrailImages_WhenRepositoryFails_ReturnsInternalServerError()
    {
        // Arrange
        var repo = new Mock<ITrailRepository>();
        repo.Setup(r => r.GetTrailIdByIdentifierAsync(It.IsAny<string>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<int>.Success(4));
        repo.Setup(r => r.AddTrailImagesAsync(It.IsAny<int>(), It.IsAny<IReadOnlyCollection<TrailImage>>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<IReadOnlyCollection<TrailImage>>.Error());

        // Act
        var result = await Build(repo).AddTrailImagesAsync(Utilities.Identifiers.Trail4, Utilities.Stubs.TwoImages(), new ImageProcessingOptions(), TestContext.Current.CancellationToken);

        // Assert
        result.Success.Should().BeFalse();
        result.Message.Should().NotBeNull();
        result.Message.StatusCode.Should().Be(500);
    }

    [Fact]
    public async Task DeleteTrailImage_WhenFound_ReturnsSuccess()
    {
        // Arrange
        var repo = new Mock<ITrailRepository>();
        repo.Setup(r => r.DeleteTrailImageAsync(It.IsAny<string>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult.Success());

        // Act
        var result = await Build(repo).DeleteTrailImageAsync("img-aras-1", TestContext.Current.CancellationToken);

        // Assert
        result.Success.Should().BeTrue();
    }

    [Fact]
    public async Task DeleteTrailImage_WhenNotFound_ReturnsNotFound()
    {
        // Arrange
        var repo = new Mock<ITrailRepository>();
        repo.Setup(r => r.DeleteTrailImageAsync(It.IsAny<string>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult.NotFound());

        // Act
        var result = await Build(repo).DeleteTrailImageAsync("no-image", TestContext.Current.CancellationToken);

        // Assert
        result.Success.Should().BeFalse();
        result.Message.Should().NotBeNull();
        result.Message.StatusCode.Should().Be(404);
    }

    [Fact]
    public async Task DeleteTrailImage_WhenError_ReturnsInternalServerError()
    {
        // Arrange
        var repo = new Mock<ITrailRepository>();
        repo.Setup(r => r.DeleteTrailImageAsync(It.IsAny<string>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult.Error());

        // Act
        var result = await Build(repo).DeleteTrailImageAsync("img-aras-1", TestContext.Current.CancellationToken);

        // Assert
        result.Success.Should().BeFalse();
        result.Message.Should().NotBeNull();
        result.Message.StatusCode.Should().Be(500);
    }
}
