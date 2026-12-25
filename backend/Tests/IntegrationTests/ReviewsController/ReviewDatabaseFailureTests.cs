// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using System.Linq.Expressions;
using System.Net;
using AwesomeAssertions;
using Infrastructure.Data.Entities;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Moq;
using StigviddAPI;
using WebDataContracts.ResponseModels.Review;

namespace IntegrationTests.ReviewsController;

public class ReviewDatabaseFailureTests : IClassFixture<StigViddWebApplicationFactory<Program>>
{
    private readonly StigViddWebApplicationFactory<Program> _factory;

    public ReviewDatabaseFailureTests(StigViddWebApplicationFactory<Program> factory)
    {
        _factory = factory;
    }

    [Fact]
    public async Task GetReviews_WhenTheDatabaseFails_AnswersAnEmpty500AndLogsTheOriginalException()
    {
        // Arrange
        var broken = new InvalidOperationException("the database is gone");
        var repository = new Mock<IReviewRepository>();
        repository
            .Setup(r => r.GetReviewsByTrailIdentifierAsync(It.IsAny<string>(), It.IsAny<int>(), It.IsAny<int>(), It.IsAny<int[]>(), It.IsAny<Expression<Func<Review, ReviewResponse>>>(), It.IsAny<CancellationToken>()))
            .ThrowsAsync(broken);
        var logger = new Mock<ILogger<Program>>();

        using var factory = _factory.WithWebHostBuilder(builder => builder.ConfigureTestServices(services =>
        {
            services.AddSingleton(repository.Object);
            services.AddSingleton(logger.Object);
        }));
        using var client = factory.CreateClient();
        client.DefaultRequestHeaders.Authorization = null;

        // Act
        var response = await client.GetAsync("/api/v1/reviews/trail/any-trail?page=0&limit=10", TestContext.Current.CancellationToken);

        // Assert
        response.StatusCode.Should().Be(HttpStatusCode.InternalServerError);
        (await response.Content.ReadAsStringAsync(TestContext.Current.CancellationToken)).Should().BeEmpty();
        logger.Verify(
            l => l.Log(LogLevel.Error, It.IsAny<EventId>(), It.IsAny<It.IsAnyType>(), broken, It.IsAny<Func<It.IsAnyType, Exception?, string>>()),
            Times.Once);
    }
}
