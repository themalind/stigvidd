// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using AwesomeAssertions;
using Core.Validators.Hikes;
using StigviddAPI;
using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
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

    private async Task<HttpResponseMessage> SendAsync(string method, string path, HttpContent? content = null, string role = "")
    {
        var client = _factory.CreateClient();
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", "no-such-subject");
        client.DefaultRequestHeaders.Add(TestAuthHandler.RolesHeader, role);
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
    [InlineData("DELETE", "notifications/tokens/some-token")]
    [InlineData("GET", "hikesubmissions")]
    [InlineData("DELETE", "hikesubmissions/some-submission")]
    [InlineData("GET", "trails/some-trail/like")]
    [InlineData("PUT", "trails/some-trail/like")]
    [InlineData("DELETE", "trails/some-trail/like")]
    [InlineData("POST", "trailobstacles/solve/some-obstacle")]
    [InlineData("DELETE", "trailobstacles/solve/some-obstacle")]
    [InlineData("DELETE", "trailobstacles/some-obstacle")]
    [InlineData("GET", "events/mine")]
    [InlineData("POST", "events/some-event/cancel")]
    [InlineData("DELETE", "events/some-event")]
    [InlineData("DELETE", "events/some-event/image")]
    [InlineData("GET", "events/invitations")]
    [InlineData("POST", "events/invitations/some-event/accept")]
    [InlineData("DELETE", "events/invitations/some-event")]
    [InlineData("DELETE", "events/some-event/invitations/some-user")]
    [InlineData("POST", "events/some-event/join")]
    [InlineData("POST", "events/some-event/interested")]
    [InlineData("DELETE", "events/some-event/interested")]
    [InlineData("DELETE", "events/some-event/leave")]
    [InlineData("GET", "events/some-event/participants")]
    [InlineData("DELETE", "events/some-event/participants/some-user")]
    [InlineData("GET", "events/some-event/posts")]
    [InlineData("DELETE", "events/posts/some-post")]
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
    [InlineData("PUT", "achievements/title", """{"titleKey":"distance.total.1"}""")]
    [InlineData("PUT", "achievements/title/visibility", """{"showTitleToFriends":true}""")]
    [InlineData("POST", "notifications/tokens", """{"expoToken":"some-token","platform":"ios"}""")]
    [InlineData("POST", "contentreports", $$"""{"contentType":"Review","contentIdentifier":"{{Hike}}","reason":"Spam"}""")]
    [InlineData("POST", "trailobstacles", $$"""{"trailIdentifier":"{{Tiveden}}","description":"Stort träd blockerar stigen.","issueType":"FallenTree"}""")]
    [InlineData("PUT", "trailobstacles/some-obstacle", """{"description":"Stort träd blockerar stigen.","issueType":"FallenTree"}""")]
    [InlineData("POST", "events/some-event/invite", """{"nickNames":["VandrarVennen"]}""")]
    [InlineData("PUT", "events/some-event/participants/some-user/role", """{"role":"CoHost"}""")]
    [InlineData("PUT", "events/some-event/mute", """{"muted":true}""")]
    [InlineData("POST", "events/some-event/posts", """{"body":"Vi ses vid parkeringen"}""")]
    [InlineData("PUT", "events/some-event/posts/read", """{"readUpTo":"2026-12-01T10:00:00Z"}""")]
    [InlineData("PUT", "events/posts/some-post", """{"body":"Vi ses vid parkeringen"}""")]
    [InlineData("PUT", "events/posts/some-post/pin", """{"pinned":true}""")]
    [InlineData("POST", "hikesubmissions", $$"""
        {"hikeIdentifier":"{{Hike}}","name":"Runt sjön","description":"En fin tur","classification":1,
        "gettingThere":"Buss","city":"Borås","acceptTransfer":true,
        "consentVersion":"{{HikeSubmissionConsent.CurrentVersion}}","consentLocale":"sv"}
        """)]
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
    [InlineData("POST", "trailobstacles/with-images")]
    [InlineData("PUT", "trailobstacles/some-obstacle/with-images")]
    [InlineData("POST", "events/some-event/image")]
    public async Task RequestWithAForm_IsRefusedWithAMessage(string method, string path)
    {
        // Arrange
        var form = new MultipartFormDataContent
        {
            { new StringContent(Tiveden), "TrailIdentifier" },
            { new StringContent("4"), "Rating" },
            { new StringContent("FallenTree"), "IssueType" },
            { new ByteArrayContent(TestImages.Jpeg()), "image", "image.jpg" },
        };

        // Act
        var response = await SendAsync(method, path, form);

        // Assert
        await ShouldBeRefusedAsync(response);
    }

    [Theory]
    [InlineData("POST", "events")]
    [InlineData("PUT", "events/some-event")]
    public async Task SavingAnEvent_IsRefusedWithAMessage(string method, string path)
    {
        // Arrange
        var startsAt = DateTime.UtcNow.AddDays(7);
        var content = JsonContent.Create(new
        {
            title = "Runt sjön",
            description = "En fin tur",
            startsAt,
            endsAt = startsAt.AddHours(2),
            visibility = "Open",
            trailIdentifier = Tiveden,
        });

        // Act
        var response = await SendAsync(method, path, content);

        // Assert
        await ShouldBeRefusedAsync(response);
    }

    [Fact]
    public async Task AddingATrailAsAdmin_IsRefusedWithAMessage()
    {
        // Arrange
        var form = new MultipartFormDataContent
        {
            { new StringContent("Runt sjön"), "Name" },
            { new StringContent("3"), "TrailLength" },
            { new StringContent("1"), "Classification" },
            { new StringContent("En fin tur"), "Description" },
            { new StringContent("[]"), "Coordinates" },
            { new StringContent("Borås"), "City" },
            { new ByteArrayContent(TestImages.Jpeg()), "trailSymbolImage", "symbol.jpg" },
        };

        // Act
        var response = await SendAsync("POST", "trails/create", form, TestAuthHandler.AdminRole);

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

    [Theory]
    [InlineData($"reviews/trail/{Tiveden}?page=1&limit=10")]
    [InlineData($"trailobstacles/trail/{Tiveden}")]
    [InlineData("events")]
    public async Task ReadingWhatOthersWrote_IsAllowed(string path)
    {
        // Act
        var response = await SendAsync("GET", path);

        // Assert
        response.StatusCode.Should().Be(HttpStatusCode.OK);
    }
}
