// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using AwesomeAssertions;
using StigviddAPI;
using System.Net;
using System.Net.Http.Headers;
using System.Text;

namespace IntegrationTests.Authorization;

public class UserWithoutAnAccountTests : IClassFixture<StigViddWebApplicationFactory<Program>>
{
    private const string Tiveden = "11a1b2c3-d4e5-4f6a-7b8c-9d0e1f2a3b4c";
    private const string Hike = "3f9c1b7e-8a42-4e6d-9c5f-2a7b1d8e4f90";

    private readonly StigViddWebApplicationFactory<Program> _factory;

    public UserWithoutAnAccountTests(StigViddWebApplicationFactory<Program> factory)
    {
        _factory = factory;
        _factory.SeedDatabase();
    }

    private async Task<HttpResponseMessage> SendAsync(string method, string path, HttpContent? content = null)
    {
        var client = _factory.CreateClient();
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", "no-such-subject");
        using var request = new HttpRequestMessage(new HttpMethod(method), $"/api/v1/{path}") { Content = content };

        return await client.SendAsync(request, TestContext.Current.CancellationToken);
    }

    private static async Task ShouldBeRefusedAsync(HttpResponseMessage response)
    {
        response.StatusCode.Should().Be(HttpStatusCode.Unauthorized);
        (await response.Content.ReadAsStringAsync(TestContext.Current.CancellationToken)).Should().Be("User not found");
    }

    [Theory]
    [InlineData("GET", "hikes")]
    [InlineData("GET", "hikes/some-hike")]
    [InlineData("DELETE", "hikes/some-hike")]
    [InlineData("DELETE", "hikes/some-hike/images/some-image")]
    [InlineData("GET", "hikeshares/outgoing")]
    [InlineData("GET", "hikeshares/some-hike")]
    [InlineData("GET", "hikesharerecipient")]
    [InlineData("GET", "hikesharerecipient/incoming")]
    [InlineData("GET", "hikesharerecipient/incoming/some-hike")]
    [InlineData("PUT", "hikesharerecipient/accept/some-hike")]
    [InlineData("DELETE", "hikesharerecipient/reject/some-hike")]
    [InlineData("DELETE", "hikesharerecipient/some-hike")]
    [InlineData("GET", "reviews/trail/some-trail/mine")]
    [InlineData("GET", "reviews/trail/some-trail/mine/review")]
    [InlineData("DELETE", "reviews/some-review")]
    [InlineData("GET", "friends")]
    [InlineData("GET", "friends/some-user/profile")]
    [InlineData("DELETE", "friends/some-user")]
    [InlineData("DELETE", "friends/reject/some-user")]
    [InlineData("GET", "friends/requests/incoming")]
    [InlineData("GET", "friends/requests/outgoing")]
    [InlineData("PUT", "friends/requests/accept/some-user")]
    [InlineData("GET", "friends/blocks")]
    [InlineData("POST", "friends/blocks/some-user")]
    [InlineData("DELETE", "friends/blocks/some-user")]
    [InlineData("GET", "users/favorites")]
    [InlineData("GET", "users/wishlist")]
    [InlineData("GET", "users/check-username?username=VandrarVennen")]
    [InlineData("GET", "users/search?username=VandrarVennen")]
    [InlineData("DELETE", $"users/favorites/{Tiveden}")]
    [InlineData("DELETE", $"users/wishlist/{Tiveden}")]
    [InlineData("DELETE", "users/delete")]
    public async Task RequestWithoutABody_IsRefusedWithAMessage(string method, string path)
    {
        // Act
        var response = await SendAsync(method, path);

        // Assert
        await ShouldBeRefusedAsync(response);
    }

    [Theory]
    [InlineData("POST", "hikes", """{"name":"Runt sjön","hikeLength":1000,"duration":60000,"coordinates":"[]"}""")]
    [InlineData("PUT", "hikes/some-hike", """{"name":"Runt sjön"}""")]
    [InlineData("POST", "hikeshares/share", $$"""{"hikeIdentifier":"{{Hike}}","sharedWithNames":["VandrarVennen"]}""")]
    [InlineData("POST", "hikesharerecipient/re-share", $$"""{"hikeIdentifier":"{{Hike}}","reShareToNames":["VandrarVennen"]}""")]
    [InlineData("POST", "friends/requests", """{"receiverNickName":"VandrarVennen"}""")]
    [InlineData("PUT", "friends/some-user/note", """{"note":"Från jobbet"}""")]
    [InlineData("POST", "users/favorites", $$"""{"trailIdentifier":"{{Tiveden}}"}""")]
    [InlineData("POST", "users/wishlist", $$"""{"trailIdentifier":"{{Tiveden}}"}""")]
    public async Task RequestWithJson_IsRefusedWithAMessage(string method, string path, string json)
    {
        // Act
        var response = await SendAsync(method, path, new StringContent(json, Encoding.UTF8, "application/json"));

        // Assert
        await ShouldBeRefusedAsync(response);
    }

    [Theory]
    [InlineData("POST", "hikes/some-hike/images")]
    [InlineData("POST", "reviews/create")]
    [InlineData("PUT", "reviews/some-review")]
    public async Task RequestWithAForm_IsRefusedWithAMessage(string method, string path)
    {
        // Arrange
        var form = new MultipartFormDataContent
        {
            { new StringContent(Tiveden), "TrailIdentifier" },
            { new StringContent("4"), "Rating" },
            { new ByteArrayContent(TestImages.Jpeg()), "image", "image.jpg" },
        };

        // Act
        var response = await SendAsync(method, path, form);

        // Assert
        await ShouldBeRefusedAsync(response);
    }

    [Fact]
    public async Task ReadingTheirOwnAccount_IsNotFound()
    {
        // Act
        var response = await SendAsync("GET", "users");

        // Assert
        response.StatusCode.Should().Be(HttpStatusCode.NotFound);
    }

    [Fact]
    public async Task ReadingReviews_IsAllowed()
    {
        // Act
        var response = await SendAsync("GET", $"reviews/trail/{Tiveden}?page=1&limit=10");

        // Assert
        response.StatusCode.Should().Be(HttpStatusCode.OK);
    }
}
