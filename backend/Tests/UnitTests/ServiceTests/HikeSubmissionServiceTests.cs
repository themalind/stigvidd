// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using AwesomeAssertions;
using Core.DomainEvents;
using Core.Validators.Hikes;
using Infrastructure.Data;
using Infrastructure.Data.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging.Abstractions;
using Moq;
using UnitTests.RepositoryTests;
using WebDataContracts.RequestModels.HikeSubmission;

namespace UnitTests.ServiceTests;

public class HikeSubmissionServiceTests : TestBase
{
    private const string OwnHike = "3f9c1b7e-8a42-4e6d-9c5f-2a7b1d8e4f90";
    private const string PhotoIdentifier = "hike-photo";
    private const string CopiedFile = "trails/test-image.jpg";

    private readonly Mock<IWebDavService> _webDav = Utilities.MockFactory.WebDavService();

    public HikeSubmissionServiceTests()
    {
        _webDav.Setup(w => w.DownloadAsync(It.IsAny<string>())).ReturnsAsync(() => Result.Ok<Stream>(new MemoryStream([1])));
    }

    private static IDbContextFactory<StigViddDbContext> WithPhoto(Exception? saveFailure = null)
    {
        return CreateSeededFactory(
            db =>
            {
                db.Hikes.Single(h => h.Identifier == OwnHike).GeoPath = Utilities.GeoPath((12.94, 57.72), (12.95, 57.73));
                db.HikeImages.Add(new HikeImage { Identifier = PhotoIdentifier, HikeId = 1, ImageUrl = "hikes/photo.jpg" });
            },
            saveFailure is null ? null : new FailingSave(saveFailure));
    }

    private HikeSubmissionService Service(IDbContextFactory<StigViddDbContext> factory)
    {
        var configuration = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?> { ["PresentableBaseUrl"] = Utilities.Stubs.PresentableBaseUrl })
            .Build();

        return new HikeSubmissionService(
            new HikeSubmissionRepository(factory),
            new HikeRepository(factory, new DomainEventSignal()),
            new UserRepository(factory),
            new Mock<ITrailService>().Object,
            _webDav.Object,
            Utilities.MockFactory.MediaUploadService().Object,
            new TrailResponseFactory(configuration),
            configuration,
            NullLogger<HikeSubmissionService>.Instance);
    }

    private static CreateHikeSubmissionRequest Request()
    {
        return new CreateHikeSubmissionRequest
        {
            HikeIdentifier = OwnHike,
            Name = "Kvällsrunda",
            Description = "Runt sjön",
            GettingThere = "Buss 3",
            City = "Borås",
            AcceptTransfer = true,
            ConsentVersion = HikeSubmissionConsent.CurrentVersion,
            ConsentLocale = "sv",
            ImageIdentifiers = [PhotoIdentifier],
        };
    }

    [Theory]
    [InlineData("Nonsense")]
    [InlineData("99")]
    public async Task ListForAdmin_ForAStatusThatDoesNotExist_ListsTheOnesThatDo(string status)
    {
        var result = await Service(CreateSeededFactory()).ListForAdminAsync(status, TestContext.Current.CancellationToken);

        result.Message.Should().NotBeNull();
        result.Message.StatusCode.Should().Be(400);
        result.Message.ResultMessage.Should().Contain("Pending");
    }

    [Fact]
    public async Task Create_CopiesTheChosenPhotoAndKeepsIt()
    {
        var factory = WithPhoto();

        var result = await Service(factory).CreateAsync(Request(), Utilities.Identifiers.User, TestContext.Current.CancellationToken);

        result.Success.Should().BeTrue();
        await using var db = await factory.CreateDbContextAsync(TestContext.Current.CancellationToken);
        (await db.HikeSubmissionImages.SingleAsync(TestContext.Current.CancellationToken)).ImageUrl.Should().Be(CopiedFile);
        _webDav.Verify(w => w.DeleteFileAsync(It.IsAny<string>()), Times.Never);
    }

    [Fact]
    public async Task Create_WhenTheSaveFails_DeletesTheCopiesAndPassesTheErrorOn()
    {
        var broken = new DbUpdateException("the database is gone");
        var factory = WithPhoto(saveFailure: broken);

        var create = () => Service(factory).CreateAsync(Request(), Utilities.Identifiers.User, TestContext.Current.CancellationToken);

        (await create.Should().ThrowAsync<DbUpdateException>()).Which.Should().BeSameAs(broken);
        _webDav.Verify(w => w.DeleteFileAsync(CopiedFile), Times.Once);
        _webDav.Verify(w => w.DeleteFileAsync("hikes/photo.jpg"), Times.Never);
    }

    [Fact]
    public async Task Create_TwiceForOneHike_Is409()
    {
        var factory = WithPhoto();
        await Service(factory).CreateAsync(Request(), Utilities.Identifiers.User, TestContext.Current.CancellationToken);

        var second = await Service(factory).CreateAsync(Request(), Utilities.Identifiers.User, TestContext.Current.CancellationToken);

        second.Message.Should().NotBeNull();
        second.Message.StatusCode.Should().Be(409);
    }
}
