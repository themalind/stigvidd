// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using AwesomeAssertions;
using Core.Interfaces.Services;
using Moq;

namespace UnitTests.ServiceTests;

public class NewTrailNoticeServiceTests
{
    private static readonly DateTime WinterAtFive = new(2026, 12, 5, 16, 0, 0, DateTimeKind.Utc);

    private readonly Mock<INewTrailNoticeRepository> _notices = new();
    private readonly Mock<IPushQueue> _pushQueue = new();
    private readonly Mock<IMaintenanceGate> _maintenance = new();
    private readonly RecordingLogger<NewTrailNoticeService> _logger = new();
    private readonly List<PushMessage> _sent = [];

    public NewTrailNoticeServiceTests()
    {
        _pushQueue.Setup(q => q.Enqueue(It.IsAny<PushMessage>())).Callback<PushMessage>(_sent.Add);
        _notices.Setup(r => r.AddAsync(It.IsAny<int>(), It.IsAny<IReadOnlyCollection<int>>(), It.IsAny<DateTime>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(true);
    }

    private void Untold(params NewAreaTrail[] trails)
    {
        _notices.Setup(r => r.GetUntoldAsync(It.IsAny<DateTime>(), It.IsAny<CancellationToken>())).ReturnsAsync(trails);
    }

    private async Task SendAsync(DateTime utcNow)
    {
        await new NewTrailNoticeService(_notices.Object, _pushQueue.Object, _maintenance.Object, new FixedClock(utcNow), _logger)
            .SendAsync(TestContext.Current.CancellationToken);
    }

    private static NewAreaTrail Trail(int userId, int trailId, string area = "Dalsjöfors")
    {
        return new NewAreaTrail(userId, area, trailId, $"trail-{trailId}", $"Led {trailId}");
    }

    [Theory]
    [InlineData("2026-12-05T15:59:59Z", false)]
    [InlineData("2026-12-05T16:00:00Z", true)]
    [InlineData("2026-12-05T17:00:00Z", false)]
    [InlineData("2026-07-05T15:00:00Z", true)]
    public async Task Pushes_AreSentOnlyBetweenFiveAndSixInSweden(string utcNow, bool isSent)
    {
        // Arrange
        Untold(Trail(1, 10));

        // Act
        await SendAsync(DateTimeOffset.Parse(utcNow, System.Globalization.CultureInfo.InvariantCulture).UtcDateTime);

        // Assert
        _sent.Should().HaveCount(isSent ? 1 : 0);
    }

    [Fact]
    public async Task OneNewTrail_IsNamed_AndOpensItsPage()
    {
        // Arrange
        Untold(Trail(1, 10));

        // Act
        await SendAsync(WinterAtFive);

        // Assert
        var push = _sent.Should().ContainSingle().Which;
        push.UserIds.Should().Equal(1);
        push.Title.Should().Be("Ny led i Dalsjöfors");
        push.Body.Should().Contain("Led 10");
        push.Data.Should().BeEquivalentTo(new Dictionary<string, object> { ["type"] = "new_trail", ["trailIdentifier"] = "trail-10" });
    }

    [Fact]
    public async Task OneNewTrailInTwoAreas_IsToldAsOneTrail()
    {
        // Arrange
        Untold(Trail(1, 10), Trail(1, 10, area: "Gånghester"));

        // Act
        await SendAsync(WinterAtFive);

        // Assert
        _sent.Should().ContainSingle().Which.Title.Should().Be("Ny led i Dalsjöfors, Gånghester");
        _notices.Verify(r => r.AddAsync(1, new[] { 10 }, WinterAtFive, It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task SeveralNewTrails_ComeInOnePushPerUser_WithoutATrailToOpen()
    {
        // Arrange
        Untold(Trail(1, 10), Trail(1, 11), Trail(2, 11));

        // Act
        await SendAsync(WinterAtFive);

        // Assert
        _sent.Should().HaveCount(2);
        _sent[0].Title.Should().Be("2 nya leder i Dalsjöfors");
        _sent[0].Data.Should().NotContainKey("trailIdentifier");
        _sent[1].UserIds.Should().Equal(2);
    }

    [Fact]
    public async Task OneUserThatFails_IsLogged_AndTheNextStillGetsTheirPush()
    {
        // Arrange
        Untold(Trail(1, 10), Trail(2, 10));
        _notices.Setup(r => r.AddAsync(1, It.IsAny<IReadOnlyCollection<int>>(), It.IsAny<DateTime>(), It.IsAny<CancellationToken>()))
            .ThrowsAsync(new InvalidOperationException("Broken."));

        // Act
        await SendAsync(WinterAtFive);

        // Assert
        _sent.Should().ContainSingle().Which.UserIds.Should().Equal(2);
        _logger.Entries.Should().ContainSingle().Which.Values["UserId"].Should().Be(1);
    }

    [Fact]
    public async Task MaintenanceThatStartsDuringTheRun_EndsIt()
    {
        // Arrange
        Untold(Trail(1, 10), Trail(2, 10));
        _maintenance.SetupSequence(m => m.IsPaused).Returns(false).Returns(true);

        // Act
        await SendAsync(WinterAtFive);

        // Assert
        _sent.Should().ContainSingle().Which.UserIds.Should().Equal(1);
        _notices.Verify(r => r.AddAsync(2, It.IsAny<IReadOnlyCollection<int>>(), It.IsAny<DateTime>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task OnlyUsersNotToldInTheLastTwelveHours_AreAskedFor()
    {
        // Arrange
        Untold();

        // Act
        await SendAsync(WinterAtFive);

        // Assert
        _notices.Verify(r => r.GetUntoldAsync(WinterAtFive.AddHours(-12), It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task AUserWhoJustTurnedAchievementsOff_GetsNoPush()
    {
        // Arrange
        Untold(Trail(1, 10));
        _notices.Setup(r => r.AddAsync(1, It.IsAny<IReadOnlyCollection<int>>(), It.IsAny<DateTime>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(false);

        // Act
        await SendAsync(WinterAtFive);

        // Assert
        _sent.Should().BeEmpty();
    }
}
