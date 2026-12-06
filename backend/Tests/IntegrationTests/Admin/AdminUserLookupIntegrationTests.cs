// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using AwesomeAssertions;
using StigviddAPI;
using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using WebDataContracts.RequestModels.User;
using WebDataContracts.ResponseModels.Admin;

namespace IntegrationTests.Admin;

public class AdminUserLookupIntegrationTests : IClassFixture<StigViddWebApplicationFactory<Program>>
{
    private const string LookupUrl = "/api/v1/admin/users/lookup";
    private const string NaturElskarenIdentifier = "a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d";

    private readonly StigViddWebApplicationFactory<Program> _factory;

    public AdminUserLookupIntegrationTests(StigViddWebApplicationFactory<Program> factory)
    {
        _factory = factory;
        _factory.SeedDatabase();
    }

    private HttpClient Client(bool admin)
    {
        var client = _factory.CreateClient();
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", "firebase-uid-12346");
        if (admin)
        {
            client.DefaultRequestHeaders.Add(TestAuthHandler.RolesHeader, TestAuthHandler.AdminRole);
        }

        return client;
    }

    private async Task<List<AdminUserMatchResponse>> FindAsync(string query)
    {
        var response = await Client(admin: true).PostAsJsonAsync(LookupUrl, new FindUserRequest { Query = query }, TestContext.Current.CancellationToken);
        response.StatusCode.Should().Be(HttpStatusCode.OK);
        var body = await response.Content.ReadFromJsonAsync<List<AdminUserMatchResponse>>(TestContext.Current.CancellationToken);
        body.Should().NotBeNull();
        return body;
    }

    [Theory]
    [InlineData("NaturElskaren")]
    [InlineData("naturelskaren")]
    [InlineData("natur@example.local")]
    [InlineData("  NATUR@example.local ")]
    public async Task Lookup_FindsTheUser_ByExactNicknameOrEmail_IgnoringCase(string query)
    {
        // Act
        var matches = await FindAsync(query);

        // Assert
        var match = matches.Should().ContainSingle().Which;
        match.Identifier.Should().Be(NaturElskarenIdentifier);
        match.NickName.Should().Be("NaturElskaren");
    }

    [Theory]
    [InlineData("Natur")]
    [InlineData("natur@")]
    [InlineData("nobody@example.local")]
    public async Task Lookup_OfAPartOrAnUnknown_FindsNoOne(string query)
    {
        (await FindAsync(query)).Should().BeEmpty();
    }

    [Fact]
    public async Task Lookup_WithoutAQuery_IsABadRequest()
    {
        // Act
        var response = await Client(admin: true).PostAsJsonAsync(LookupUrl, new FindUserRequest { Query = "" }, TestContext.Current.CancellationToken);

        // Assert
        response.StatusCode.Should().Be(HttpStatusCode.BadRequest);
    }

    [Fact]
    public async Task Lookup_ForANonAdmin_IsForbidden()
    {
        // Act
        var response = await Client(admin: false).PostAsJsonAsync(LookupUrl, new FindUserRequest { Query = "NaturElskaren" }, TestContext.Current.CancellationToken);

        // Assert
        response.StatusCode.Should().Be(HttpStatusCode.Forbidden);
    }
}
