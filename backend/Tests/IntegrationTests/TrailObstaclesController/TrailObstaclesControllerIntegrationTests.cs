// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using AwesomeAssertions;
using StigviddAPI;
using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using WebDataContracts.RequestModels.TrailObstacle;
using WebDataContracts.ResponseModels.TrailObstacle;

namespace IntegrationTests.TrailObstaclesController;

public class TrailObstaclesControllerIntegrationTests : IClassFixture<StigViddWebApplicationFactory<Program>>
{
    private readonly StigViddWebApplicationFactory<Program> _factory;

    #region Seed identifiers
    private const string AuthenticatedUser = "firebase-uid-12346"; // User 2: VandrarVennen

    // Trails
    private const string TivedenIdentifier = "11a1b2c3-d4e5-4f6a-7b8c-9d0e1f2a3b4c";          // Trail 1 — has obstacles
    private const string GesebolIdentifier = "55e5f6a7-b8c9-4d0e-1f2a-3b4c5d6e7f8a";           // Trail 5 — no obstacles
    private const string NonExistentTrailIdentifier = "00000000-0000-0000-0000-000000000000";    // does not exist in DB

    // Obstacles
    private const string Obstacle1Identifier = "ob1a1b2c3-d4e5-4f6a-7b8c-9d0e1f2a3b4c"; // Obstacle 1 — owned by NaturElskaren, VandrarVennen has NOT voted
    private const string Obstacle2Identifier = "ob2b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d"; // Obstacle 2 — owned by VandrarVennen
    private const string Obstacle3Identifier = "ob3c3d4e5-f6a7-4b8c-9d0e-1f2a3b4c5d6e"; // Obstacle 3 — VandrarVennen HAS voted
    #endregion

    public TrailObstaclesControllerIntegrationTests(StigViddWebApplicationFactory<Program> factory)
    {
        _factory = factory;
        _factory.SeedDatabase();
    }

    [Fact]
    public async Task GetTrailObstacles_WhenObstaclesExist_ShouldReturnOk()
    {
        // Arrange
        var client = _factory.CreateClient();

        // Act
        var response = await client.GetAsync($"/api/v1/trailobstacles/trail/{TivedenIdentifier}", TestContext.Current.CancellationToken);
        var obstacles = await response.Content.ReadFromJsonAsync<List<TrailObstacleResponse>>(TestContext.Current.CancellationToken);

        // Assert
        response.StatusCode.Should().Be(HttpStatusCode.OK);
        obstacles.Should().NotBeNull().And.NotBeEmpty();
    }

    [Fact]
    public async Task GetTrailObstacles_WhenNoObstaclesExist_ShouldReturnOkWithEmptyList()
    {
        // Arrange
        var client = _factory.CreateClient();

        // Act
        var response = await client.GetAsync($"/api/v1/trailobstacles/trail/{GesebolIdentifier}", TestContext.Current.CancellationToken);
        var obstacles = await response.Content.ReadFromJsonAsync<List<TrailObstacleResponse>>(TestContext.Current.CancellationToken);

        // Assert
        response.StatusCode.Should().Be(HttpStatusCode.OK);
        obstacles.Should().NotBeNull().And.BeEmpty();
    }

    [Fact]
    public async Task GetTrailObstacles_WithoutAuthentication_ShouldReturnOk()
    {
        // Arrange
        var client = _factory.CreateClient();

        // Act
        var response = await client.GetAsync($"/api/v1/trailobstacles/trail/{TivedenIdentifier}", TestContext.Current.CancellationToken);

        // Assert
        response.StatusCode.Should().Be(HttpStatusCode.OK);
    }

    [Fact]
    public async Task AddTrailObstacle_WithAuthenticatedUser_ShouldReturnCreated()
    {
        // Arrange
        var client = _factory.CreateClient();
        client.DefaultRequestHeaders.Authorization =
            new AuthenticationHeaderValue("Bearer", AuthenticatedUser);

        var obstacle = new TrailObstacleRequest
        {
            TrailIdentifier = TivedenIdentifier,
            Description = "Stort träd har fallit över stigen, svårt att passera.",
            IssueType = "FallenTree"
        };

        // Act
        var response = await client.PostAsJsonAsync("/api/v1/trailobstacles", obstacle, TestContext.Current.CancellationToken);

        // Assert
        response.StatusCode.Should().Be(HttpStatusCode.Created);
    }

    [Fact]
    public async Task AddTrailObstacle_WithoutAuthentication_ShouldReturnUnauthorized()
    {
        // Arrange
        var client = _factory.CreateClient();

        var obstacle = new TrailObstacleRequest
        {
            TrailIdentifier = TivedenIdentifier,
            Description = "Stort träd har fallit över stigen, svårt att passera.",
            IssueType = "FallenTree"
        };

        // Act
        var response = await client.PostAsJsonAsync("/api/v1/trailobstacles", obstacle, TestContext.Current.CancellationToken);

        // Assert
        response.StatusCode.Should().Be(HttpStatusCode.Unauthorized);
    }

    [Fact]
    public async Task AddTrailObstacle_WithDescriptionTooShort_ShouldReturnBadRequest()
    {
        // Arrange
        var client = _factory.CreateClient();
        client.DefaultRequestHeaders.Authorization =
            new AuthenticationHeaderValue("Bearer", AuthenticatedUser);

        var obstacle = new TrailObstacleRequest
        {
            TrailIdentifier = TivedenIdentifier,
            Description = "För kort", // under 15 chars
            IssueType = "FallenTree"
        };

        // Act
        var response = await client.PostAsJsonAsync("/api/v1/trailobstacles", obstacle, TestContext.Current.CancellationToken);

        // Assert
        response.StatusCode.Should().Be(HttpStatusCode.BadRequest);
    }

    [Fact]
    public async Task AddTrailObstacle_WithDescriptionTooLong_ShouldReturnBadRequest()
    {
        // Arrange
        var client = _factory.CreateClient();
        client.DefaultRequestHeaders.Authorization =
            new AuthenticationHeaderValue("Bearer", AuthenticatedUser);

        var obstacle = new TrailObstacleRequest
        {
            TrailIdentifier = TivedenIdentifier,
            Description = new string('a', 501), // over 500 chars
            IssueType = "FallenTree"
        };

        // Act
        var response = await client.PostAsJsonAsync("/api/v1/trailobstacles", obstacle, TestContext.Current.CancellationToken);

        // Assert
        response.StatusCode.Should().Be(HttpStatusCode.BadRequest);
    }

    [Fact]
    public async Task AddTrailObstacle_WithNonExistentTrailIdentifier_ShouldReturnNotFound()
    {
        // Arrange
        var client = _factory.CreateClient();
        client.DefaultRequestHeaders.Authorization =
            new AuthenticationHeaderValue("Bearer", AuthenticatedUser);

        var obstacle = new TrailObstacleRequest
        {
            TrailIdentifier = NonExistentTrailIdentifier,
            Description = "Stort träd blockerar stigen helt och hållet.",
            IssueType = "FallenTree"
        };

        // Act
        var response = await client.PostAsJsonAsync("/api/v1/trailobstacles", obstacle, TestContext.Current.CancellationToken);

        // Assert
        response.StatusCode.Should().Be(HttpStatusCode.NotFound);
    }

    [Fact]
    public async Task AddTrailObstacle_WithValidCoordinates_ShouldReturnCreated()
    {
        // Arrange
        var client = _factory.CreateClient();
        client.DefaultRequestHeaders.Authorization =
            new AuthenticationHeaderValue("Bearer", AuthenticatedUser);

        var obstacle = new TrailObstacleRequest
        {
            TrailIdentifier = TivedenIdentifier,
            Description = "Stort träd blockerar stigen helt och hållet.",
            IssueType = "FallenTree",
            IncidentLongitude = 12.8382551042m,
            IncidentLatitude = 57.7291353665m
        };

        // Act
        var response = await client.PostAsJsonAsync("/api/v1/trailobstacles", obstacle, TestContext.Current.CancellationToken);

        // Assert
        response.StatusCode.Should().Be(HttpStatusCode.Created);

        // The POST has no body, so read the obstacle back: this is the only assertion that
        // covers request -> Point (X = lon, Y = lat) -> SpatiaLite -> read -> response by value.
        var obstacles = await client.GetFromJsonAsync<List<TrailObstacleResponse>>(
            $"/api/v1/trailobstacles/trail/{TivedenIdentifier}", TestContext.Current.CancellationToken);

        obstacles.Should().NotBeNull();
        var created = obstacles.Single(o => o.Description == obstacle.Description);
        created.IncidentLatitude.Should().Be(57.7291353665m);
        created.IncidentLongitude.Should().Be(12.8382551042m);
    }

    [Fact]
    public async Task AddTrailObstacle_WithLongitudeOutOfRange_ShouldReturnBadRequest()
    {
        // Arrange
        var client = _factory.CreateClient();
        client.DefaultRequestHeaders.Authorization =
            new AuthenticationHeaderValue("Bearer", AuthenticatedUser);

        var obstacle = new TrailObstacleRequest
        {
            TrailIdentifier = TivedenIdentifier,
            Description = "Stort träd blockerar stigen helt och hållet.",
            IssueType = "FallenTree",
            IncidentLongitude = 181.0000000001m, // max is 180
            IncidentLatitude = 57.7291353665m
        };

        // Act
        var response = await client.PostAsJsonAsync("/api/v1/trailobstacles", obstacle, TestContext.Current.CancellationToken);

        // Assert
        response.StatusCode.Should().Be(HttpStatusCode.BadRequest);
    }

    [Fact]
    public async Task AddTrailObstacle_WithLatitudeOutOfRange_ShouldReturnBadRequest()
    {
        // Arrange
        var client = _factory.CreateClient();
        client.DefaultRequestHeaders.Authorization =
            new AuthenticationHeaderValue("Bearer", AuthenticatedUser);

        var obstacle = new TrailObstacleRequest
        {
            TrailIdentifier = TivedenIdentifier,
            Description = "Stort träd blockerar stigen helt och hållet.",
            IssueType = "FallenTree",
            IncidentLongitude = 12.8382551042m,
            IncidentLatitude = 90.0000000001m // max is 90
        };

        // Act
        var response = await client.PostAsJsonAsync("/api/v1/trailobstacles", obstacle, TestContext.Current.CancellationToken);

        // Assert
        response.StatusCode.Should().Be(HttpStatusCode.BadRequest);
    }

    [Fact]
    public async Task AddSolvedVote_WithAuthenticatedUser_ShouldReturnOk()
    {
        // Arrange
        var client = _factory.CreateClient();
        client.DefaultRequestHeaders.Authorization =
            new AuthenticationHeaderValue("Bearer", AuthenticatedUser);

        // Act
        var response = await client.PostAsync($"/api/v1/trailobstacles/solve/{Obstacle1Identifier}", null, TestContext.Current.CancellationToken);

        // Assert
        response.StatusCode.Should().Be(HttpStatusCode.OK);
    }

    [Fact]
    public async Task AddSolvedVote_WithoutAuthentication_ShouldReturnUnauthorized()
    {
        // Arrange
        var client = _factory.CreateClient();

        // Act
        var response = await client.PostAsync($"/api/v1/trailobstacles/solve/{Obstacle1Identifier}", null, TestContext.Current.CancellationToken);

        // Assert
        response.StatusCode.Should().Be(HttpStatusCode.Unauthorized);
    }

    [Fact]
    public async Task AddSolvedVote_WhenUserAlreadyVoted_ShouldReturnConflict()
    {
        // Arrange
        var client = _factory.CreateClient();
        client.DefaultRequestHeaders.Authorization =
            new AuthenticationHeaderValue("Bearer", AuthenticatedUser);

        // Act
        var response = await client.PostAsync($"/api/v1/trailobstacles/solve/{Obstacle3Identifier}", null, TestContext.Current.CancellationToken);

        // Assert
        response.StatusCode.Should().Be(HttpStatusCode.Conflict);
    }

    [Fact]
    public async Task AddSolvedVote_WithNonExistentObstacleIdentifier_ShouldReturnNotFound()
    {
        // Arrange
        var client = _factory.CreateClient();
        client.DefaultRequestHeaders.Authorization =
            new AuthenticationHeaderValue("Bearer", AuthenticatedUser);

        // Act
        var response = await client.PostAsync("/api/v1/trailobstacles/solve/non-existent-obstacle", null, TestContext.Current.CancellationToken);

        // Assert
        response.StatusCode.Should().Be(HttpStatusCode.NotFound);
    }

    [Fact]
    public async Task DeleteSolvedVote_WithAuthenticatedUser_ShouldReturnNoContent()
    {
        // Arrange
        var client = _factory.CreateClient();
        client.DefaultRequestHeaders.Authorization =
            new AuthenticationHeaderValue("Bearer", AuthenticatedUser);

        // Act
        var response = await client.DeleteAsync($"/api/v1/trailobstacles/solve/{Obstacle3Identifier}", TestContext.Current.CancellationToken);

        // Assert
        response.StatusCode.Should().Be(HttpStatusCode.NoContent);
    }

    [Fact]
    public async Task DeleteSolvedVote_WithoutAuthentication_ShouldReturnUnauthorized()
    {
        // Arrange
        var client = _factory.CreateClient();

        // Act
        var response = await client.DeleteAsync($"/api/v1/trailobstacles/solve/{Obstacle3Identifier}", TestContext.Current.CancellationToken);

        // Assert
        response.StatusCode.Should().Be(HttpStatusCode.Unauthorized);
    }

    [Fact]
    public async Task GetIssueTypes_ShouldReturnOk()
    {
        // Arrange
        var client = _factory.CreateClient();

        // Act
        var response = await client.GetAsync("/api/v1/trailobstacles/issue-types", TestContext.Current.CancellationToken);

        // Assert
        response.StatusCode.Should().Be(HttpStatusCode.OK);
    }

    [Fact]
    public async Task GetIssueTypes_ShouldReturnAllEnumValues()
    {
        // Arrange
        var client = _factory.CreateClient();

        // Act
        var response = await client.GetAsync("/api/v1/trailobstacles/issue-types", TestContext.Current.CancellationToken);
        var issueTypes = await response.Content.ReadFromJsonAsync<List<string>>(TestContext.Current.CancellationToken);

        // Assert
        issueTypes.Should().NotBeNullOrEmpty();
        issueTypes.Should().Contain(["Other", "FallenTree", "Mud", "Flooding", "Shelter", "FirePit", "Walkway", "Signage"]);
    }

    [Fact]
    public async Task GetTrailObstacles_ShouldIncludeUserIdentifierInResponse()
    {
        // Arrange
        var client = _factory.CreateClient();

        // Act
        var response = await client.GetAsync($"/api/v1/trailobstacles/trail/{TivedenIdentifier}", TestContext.Current.CancellationToken);
        var obstacles = await response.Content.ReadFromJsonAsync<List<TrailObstacleResponse>>(TestContext.Current.CancellationToken);

        // Assert
        response.StatusCode.Should().Be(HttpStatusCode.OK);
        obstacles.Should().NotBeEmpty();
        obstacles.First().UserIdentifier.Should().NotBeNullOrEmpty();
    }

    [Fact]
    public async Task UpdateTrailObstacle_WithAuthenticatedOwner_ShouldReturnNoContent()
    {
        // Arrange
        var client = _factory.CreateClient();
        client.DefaultRequestHeaders.Authorization =
            new AuthenticationHeaderValue("Bearer", AuthenticatedUser);

        var updateRequest = new TrailObstacleUpdateRequest
        {
            Description = "Uppdaterad beskrivning av hindret vid bron.",
            IssueType = "Mud"
        };

        // Act
        var response = await client.PutAsJsonAsync($"/api/v1/trailobstacles/{Obstacle2Identifier}", updateRequest, TestContext.Current.CancellationToken);

        // Assert
        response.StatusCode.Should().Be(HttpStatusCode.NoContent);
    }

    [Fact]
    public async Task UpdateTrailObstacle_WithoutAuthentication_ShouldReturnUnauthorized()
    {
        // Arrange
        var client = _factory.CreateClient();
        client.DefaultRequestHeaders.Authorization = null;

        var updateRequest = new TrailObstacleUpdateRequest
        {
            Description = "Uppdaterad beskrivning av hindret.",
            IssueType = "Mud"
        };

        // Act
        var response = await client.PutAsJsonAsync($"/api/v1/trailobstacles/{Obstacle2Identifier}", updateRequest, TestContext.Current.CancellationToken);

        // Assert
        response.StatusCode.Should().Be(HttpStatusCode.Unauthorized);
    }

    [Fact]
    public async Task UpdateTrailObstacle_WhenUserDoesNotOwnObstacle_ShouldReturnNotFound()
    {
        // Arrange
        var client = _factory.CreateClient();
        client.DefaultRequestHeaders.Authorization =
            new AuthenticationHeaderValue("Bearer", AuthenticatedUser);

        var updateRequest = new TrailObstacleUpdateRequest
        {
            Description = "Uppdaterad beskrivning av hindret.",
            IssueType = "Mud"
        };

        // Act
        var response = await client.PutAsJsonAsync($"/api/v1/trailobstacles/{Obstacle1Identifier}", updateRequest, TestContext.Current.CancellationToken);

        // Assert
        response.StatusCode.Should().Be(HttpStatusCode.NotFound);
    }

    [Fact]
    public async Task DeleteTrailObstacle_WithAuthenticatedOwner_ShouldReturnNoContent()
    {
        // Arrange
        var client = _factory.CreateClient();
        client.DefaultRequestHeaders.Authorization =
            new AuthenticationHeaderValue("Bearer", AuthenticatedUser);

        // Act
        var response = await client.DeleteAsync($"/api/v1/trailobstacles/{Obstacle2Identifier}", TestContext.Current.CancellationToken);

        // Assert
        response.StatusCode.Should().Be(HttpStatusCode.NoContent);
    }

    [Fact]
    public async Task DeleteTrailObstacle_WithoutAuthentication_ShouldReturnUnauthorized()
    {
        // Arrange
        var client = _factory.CreateClient();
        client.DefaultRequestHeaders.Authorization = null;

        // Act
        var response = await client.DeleteAsync($"/api/v1/trailobstacles/{Obstacle2Identifier}", TestContext.Current.CancellationToken);

        // Assert
        response.StatusCode.Should().Be(HttpStatusCode.Unauthorized);
    }

    [Fact]
    public async Task DeleteTrailObstacle_WhenUserDoesNotOwnObstacle_ShouldReturnNotFound()
    {
        // Arrange
        var client = _factory.CreateClient();
        client.DefaultRequestHeaders.Authorization =
            new AuthenticationHeaderValue("Bearer", AuthenticatedUser);

        // Act
        var response = await client.DeleteAsync($"/api/v1/trailobstacles/{Obstacle1Identifier}", TestContext.Current.CancellationToken);

        // Assert
        response.StatusCode.Should().Be(HttpStatusCode.NotFound);
    }

    [Fact]
    public async Task DeleteTrailObstacle_WithNonExistentObstacleIdentifier_ShouldReturnNotFound()
    {
        // Arrange
        var client = _factory.CreateClient();
        client.DefaultRequestHeaders.Authorization =
            new AuthenticationHeaderValue("Bearer", AuthenticatedUser);

        // Act
        var response = await client.DeleteAsync("/api/v1/trailobstacles/non-existent-obstacle", TestContext.Current.CancellationToken);

        // Assert
        response.StatusCode.Should().Be(HttpStatusCode.NotFound);
    }

    [Fact]
    public async Task DeleteSolvedVote_WhenVoteDoesNotExist_ShouldReturnNotFound()
    {
        // Arrange
        var client = _factory.CreateClient();
        client.DefaultRequestHeaders.Authorization =
            new AuthenticationHeaderValue("Bearer", AuthenticatedUser);

        // Act
        var response = await client.DeleteAsync($"/api/v1/trailobstacles/solve/{Obstacle1Identifier}", TestContext.Current.CancellationToken);

        // Assert
        response.StatusCode.Should().Be(HttpStatusCode.NotFound);
    }

    private static MultipartFormDataContent ObstacleForm(string? description, int imageCount)
    {
        var form = new MultipartFormDataContent
        {
            { new StringContent(GesebolIdentifier), "TrailIdentifier" },
            { new StringContent("FallenTree"), "IssueType" },
            { new StringContent("57.7"), "IncidentLatitude" },
            { new StringContent("12.9"), "IncidentLongitude" },
        };

        if (description is not null)
            form.Add(new StringContent(description), "Description");

        for (var i = 0; i < imageCount; i++)
        {
            var image = new ByteArrayContent(TestImages.JpegWithGps());
            image.Headers.ContentType = new MediaTypeHeaderValue("image/jpeg");
            form.Add(image, "images", $"obstacle-{i}.jpg");
        }

        return form;
    }

    [Fact]
    public async Task CreateWithImages_WithOnlyAnImage_ShouldReturnCreatedWithTheImage()
    {
        // Arrange
        var client = _factory.CreateClient();
        client.DefaultRequestHeaders.Authorization =
            new AuthenticationHeaderValue("Bearer", AuthenticatedUser);

        // Act
        var response = await client.PostAsync("/api/v1/trailobstacles/with-images", ObstacleForm(null, 1), TestContext.Current.CancellationToken);
        var created = await response.Content.ReadFromJsonAsync<TrailObstacleResponse>(TestContext.Current.CancellationToken);

        // Assert
        response.StatusCode.Should().Be(HttpStatusCode.Created);
        created.Should().NotBeNull();
        created.Description.Should().BeEmpty();
        created.Images.Should().ContainSingle().Which.ImageUrl.Should().StartWith("https://");
        created.IncidentLatitude.Should().Be(57.7m);

        var listed = await client.GetFromJsonAsync<List<TrailObstacleResponse>>($"/api/v1/trailobstacles/trail/{GesebolIdentifier}", TestContext.Current.CancellationToken);
        listed.Should().NotBeNull();
        listed.Should().ContainSingle(o => o.Identifier == created.Identifier).Which.Images.Should().HaveCount(1);
    }

    [Fact]
    public async Task CreateWithImages_WithTextAndImages_ShouldReturnCreated()
    {
        // Arrange
        var client = _factory.CreateClient();
        client.DefaultRequestHeaders.Authorization =
            new AuthenticationHeaderValue("Bearer", AuthenticatedUser);

        // Act
        var response = await client.PostAsync("/api/v1/trailobstacles/with-images", ObstacleForm("Stor gran över stigen efter bron.", 2), TestContext.Current.CancellationToken);
        var created = await response.Content.ReadFromJsonAsync<TrailObstacleResponse>(TestContext.Current.CancellationToken);

        // Assert
        response.StatusCode.Should().Be(HttpStatusCode.Created);
        created.Should().NotBeNull();
        created.Images.Should().HaveCount(2);
    }

    [Fact]
    public async Task CreateWithImages_WithNeitherTextNorImage_ShouldReturnBadRequest()
    {
        // Arrange
        var client = _factory.CreateClient();
        client.DefaultRequestHeaders.Authorization =
            new AuthenticationHeaderValue("Bearer", AuthenticatedUser);

        // Act
        var response = await client.PostAsync("/api/v1/trailobstacles/with-images", ObstacleForm(null, 0), TestContext.Current.CancellationToken);

        // Assert
        response.StatusCode.Should().Be(HttpStatusCode.BadRequest);
    }

    [Fact]
    public async Task CreateWithImages_WithShortTextAndAnImage_ShouldReturnBadRequest()
    {
        // Arrange
        var client = _factory.CreateClient();
        client.DefaultRequestHeaders.Authorization =
            new AuthenticationHeaderValue("Bearer", AuthenticatedUser);

        // Act
        var response = await client.PostAsync("/api/v1/trailobstacles/with-images", ObstacleForm("Träd", 1), TestContext.Current.CancellationToken);

        // Assert
        response.StatusCode.Should().Be(HttpStatusCode.BadRequest);
    }

    [Fact]
    public async Task CreateWithImages_WithoutSigningIn_ShouldReturnUnauthorized()
    {
        // Arrange
        var client = _factory.CreateClient();

        // Act
        var response = await client.PostAsync("/api/v1/trailobstacles/with-images", ObstacleForm(null, 1), TestContext.Current.CancellationToken);

        // Assert
        response.StatusCode.Should().Be(HttpStatusCode.Unauthorized);
    }
}
