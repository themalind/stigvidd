// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using AwesomeAssertions;
using Moq;

namespace UnitTests.ServiceTests;

public class AchievementHandlerTests
{
    private readonly Mock<IAchievementService> _service = new();
    private readonly Mock<ITrailProgressService> _trailProgress = new();

    public AchievementHandlerTests()
    {
        _service.Setup(s => s.EvaluateAsync(It.IsAny<int>(), It.IsAny<bool>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(Result.Ok());
        _trailProgress.Setup(s => s.RecordAsync(It.IsAny<HikeSaved>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(Result.Ok());
    }

    private HikeSavedAchievementHandler HikeSavedHandler()
    {
        return new HikeSavedAchievementHandler(_trailProgress.Object, _service.Object);
    }

    [Fact]
    public async Task HikeSaved_EvaluatesTheWalker_AsJustWalked()
    {
        var result = await HikeSavedHandler().HandleAsync(new HikeSaved("hike-1", 7), TestContext.Current.CancellationToken);

        result.Success.Should().BeTrue();
        _service.Verify(s => s.EvaluateAsync(7, false, It.IsAny<CancellationToken>()), Times.Once);
    }

    // A lap the hike completed must exist before the trail badges are evaluated.
    [Fact]
    public async Task HikeSaved_RecordsTheTrailProgress_BeforeEvaluating()
    {
        // Arrange
        var order = new List<string>();
        _trailProgress.Setup(s => s.RecordAsync(It.IsAny<HikeSaved>(), It.IsAny<CancellationToken>()))
            .Callback(() => order.Add("progress"))
            .ReturnsAsync(Result.Ok());
        _service.Setup(s => s.EvaluateAsync(7, false, It.IsAny<CancellationToken>()))
            .Callback(() => order.Add("evaluate"))
            .ReturnsAsync(Result.Ok());
        var saved = new HikeSaved("hike-1", 7, "trail-1");

        // Act
        await HikeSavedHandler().HandleAsync(saved, TestContext.Current.CancellationToken);

        // Assert
        order.Should().Equal("progress", "evaluate");
        _trailProgress.Verify(s => s.RecordAsync(saved, It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task AFailedTrailProgress_IsHandedBack_WithoutEvaluating()
    {
        // Arrange
        _trailProgress.Setup(s => s.RecordAsync(It.IsAny<HikeSaved>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(Result.Fail(new Message(500, "boom")));

        // Act
        var result = await HikeSavedHandler().HandleAsync(new HikeSaved("hike-1", 7, "trail-1"), TestContext.Current.CancellationToken);

        // Assert
        result.Success.Should().BeFalse();
        _service.Verify(s => s.EvaluateAsync(It.IsAny<int>(), It.IsAny<bool>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task AchievementsEnabled_EvaluatesTheUser_AsBackdated()
    {
        var result = await new AchievementsEnabledHandler(_service.Object)
            .HandleAsync(new AchievementsEnabled(7), TestContext.Current.CancellationToken);

        result.Success.Should().BeTrue();
        _service.Verify(s => s.EvaluateAsync(7, true, It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task AFailedEvaluation_IsHandedBack_SoTheEventRetries()
    {
        _service.Setup(s => s.EvaluateAsync(7, false, It.IsAny<CancellationToken>()))
            .ReturnsAsync(Result.Fail(new Message(500, "boom")));

        var result = await HikeSavedHandler().HandleAsync(new HikeSaved("hike-1", 7), TestContext.Current.CancellationToken);

        result.Success.Should().BeFalse();
    }
}
