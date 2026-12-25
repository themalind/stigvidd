// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using System.Linq.Expressions;
using AwesomeAssertions;
using Infrastructure.Data.Entities;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Moq;
using StigviddAPI;
using WebDataContracts.ResponseModels.Review;

namespace IntegrationTests.ReviewsController;

public class ReviewCancelledRequestTests : IClassFixture<StigViddWebApplicationFactory<Program>>
{
    private readonly StigViddWebApplicationFactory<Program> _factory;

    public ReviewCancelledRequestTests(StigViddWebApplicationFactory<Program> factory)
    {
        _factory = factory;
    }

    // Reports the status the whole pipeline ended with, which a client that hung up never sees.
    private sealed class FinalStatus : IStartupFilter
    {
        private readonly TaskCompletionSource<int> _status = new(TaskCreationOptions.RunContinuationsAsynchronously);

        public Task<int> Status => _status.Task;

        public Action<IApplicationBuilder> Configure(Action<IApplicationBuilder> next)
        {
            return app =>
            {
                app.Use(async (HttpContext context, RequestDelegate rest) =>
                {
                    try
                    {
                        await rest(context);
                        _status.TrySetResult(context.Response.StatusCode);
                    }
                    catch (Exception ex)
                    {
                        _status.TrySetException(ex);
                        throw;
                    }
                });
                next(app);
            };
        }
    }

    [Fact]
    public async Task GetReviews_WhenTheClientHangsUp_EndsAs499WithoutAnErrorLog()
    {
        // Arrange
        using var client = CancellationTokenSource.CreateLinkedTokenSource(TestContext.Current.CancellationToken);
        var repository = new Mock<IReviewRepository>();
        repository
            .Setup(r => r.GetReviewsByTrailIdentifierAsync(It.IsAny<string>(), It.IsAny<int>(), It.IsAny<int>(), It.IsAny<int[]>(), It.IsAny<Expression<Func<Review, ReviewResponse>>>(), It.IsAny<CancellationToken>()))
            .Returns(async (string _, int _, int _, int[] _, Expression<Func<Review, ReviewResponse>> _, CancellationToken ctoken) =>
            {
                await client.CancelAsync();
                await Task.Delay(Timeout.Infinite, ctoken);
                throw new InvalidOperationException("the query was never cancelled");
            });
        var logger = new Mock<ILogger<Program>>();
        var finalStatus = new FinalStatus();

        // keep-comment: in Development ASP.NET's own error page also answers 499, which would hide a missing handler
        using var factory = _factory.WithWebHostBuilder(builder => builder
            .UseEnvironment("Testing")
            .ConfigureTestServices(services =>
            {
                services.AddSingleton(repository.Object);
                services.AddSingleton(logger.Object);
                services.AddSingleton<IStartupFilter>(finalStatus);
            }));
        using var http = factory.CreateClient();
        http.DefaultRequestHeaders.Authorization = null;

        // Act
        var get = () => http.GetAsync("/api/v1/reviews/trail/any-trail?page=0&limit=10", client.Token);

        // Assert
        await get.Should().ThrowAsync<OperationCanceledException>();
        var status = await finalStatus.Status.WaitAsync(TimeSpan.FromSeconds(30), TestContext.Current.CancellationToken);
        status.Should().Be(StatusCodes.Status499ClientClosedRequest);
        logger.Verify(
            l => l.Log(LogLevel.Error, It.IsAny<EventId>(), It.IsAny<It.IsAnyType>(), It.IsAny<Exception?>(), It.IsAny<Func<It.IsAnyType, Exception?, string>>()),
            Times.Never);
    }
}
