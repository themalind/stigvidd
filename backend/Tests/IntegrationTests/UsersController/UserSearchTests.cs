// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using AwesomeAssertions;
using Infrastructure.Data;
using Infrastructure.Data.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using StigviddAPI;
using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using WebDataContracts.ResponseModels.Friend;

namespace IntegrationTests.UsersController;

public class UserSearchTests : IClassFixture<StigViddWebApplicationFactory<Program>>
{
    private const string NaturElskaren = "firebase-uid-12345";

    private readonly StigViddWebApplicationFactory<Program> _factory;

    public UserSearchTests(StigViddWebApplicationFactory<Program> factory)
    {
        _factory = factory;
        _factory.SeedDatabase();
    }

    private async Task<List<string>> SearchAsync(string text)
    {
        var client = _factory.CreateClient();
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", NaturElskaren);

        var response = await client.GetAsync(
            $"/api/v1/users/search?username={Uri.EscapeDataString(text)}", TestContext.Current.CancellationToken);

        if (response.StatusCode == HttpStatusCode.NotFound)
        {
            return [];
        }

        response.StatusCode.Should().Be(HttpStatusCode.OK);
        var found = await response.Content.ReadFromJsonAsync<List<SearchFriendResultResponse>>(TestContext.Current.CancellationToken);
        found.Should().NotBeNull();

        return found.Select(u => u.NickName).ToList();
    }

    private async Task AddUsersAsync(IEnumerable<string> nickNames)
    {
        await using var context = await _factory.Services
            .GetRequiredService<IDbContextFactory<StigViddDbContext>>()
            .CreateDbContextAsync(TestContext.Current.CancellationToken);

        context.Users.AddRange(nickNames.Select(name => new User
        {
            SubjectId = $"subject-{name}",
            NickName = name,
            Email = $"{name}@test.local",
        }));

        await context.SaveChangesAsync(TestContext.Current.CancellationToken);
    }

    [Fact]
    public async Task Search_FindsPartOfANicknameWhateverTheCase()
    {
        // Act
        var found = await SearchAsync("DRARV");

        // Assert
        found.Should().Equal("VandrarVennen");
    }

    [Theory]
    [InlineData("%")]
    [InlineData("_")]
    [InlineData("Vandrar_ennen")]
    public async Task Search_ReadsWildcardsAsPlainText(string text)
    {
        // Act
        var found = await SearchAsync(text);

        // Assert
        found.Should().BeEmpty();
    }

    [Fact]
    public async Task Search_ReturnsAtMostFiftyWithTheShortestNicknameFirst()
    {
        // Arrange
        await AddUsersAsync(Enumerable.Range(10, 55).Select(n => $"Fjällräv{n}").Append("Fjällräv"));

        // Act
        var found = await SearchAsync("Fjällräv");

        // Assert
        found.Should().HaveCount(50);
        found.Should().StartWith("Fjällräv");
    }
}
