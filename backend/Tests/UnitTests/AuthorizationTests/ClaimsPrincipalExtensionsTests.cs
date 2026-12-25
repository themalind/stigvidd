// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using AwesomeAssertions;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;
using StigviddAPI.Authorization;
using StigviddAPI.Extensions;
using System.Security.Claims;

namespace UnitTests.AuthorizationTests;

public class ClaimsPrincipalExtensionsTests
{
    private static string ConfiguredNameClaimType()
    {
        var configuration = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["Keycloak:realm"] = "stigvidd",
                ["Keycloak:auth-server-url"] = "https://auth.example.test/",
                ["Keycloak:resource"] = "stigvidd-api",
            })
            .Build();

        using var provider = new ServiceCollection()
            .AddLogging()
            .AddStigviddAuth(configuration)
            .BuildServiceProvider();

        return provider.GetRequiredService<IOptionsMonitor<JwtBearerOptions>>()
            .Get(JwtBearerDefaults.AuthenticationScheme)
            .TokenValidationParameters.NameClaimType;
    }

    private static ClaimsPrincipal SignedInWith(params Claim[] claims)
    {
        return new ClaimsPrincipal(new ClaimsIdentity(claims, "Bearer", ConfiguredNameClaimType(), ClaimTypes.Role));
    }

    [Fact]
    public void AdminName_WithAKeycloakUsername_IsTheUsername()
    {
        // Arrange
        var user = SignedInWith(
            new Claim("preferred_username", "granskare"),
            new Claim(ClaimTypes.NameIdentifier, "subject-1"));

        // Act
        var name = user.AdminName();

        // Assert
        name.Should().Be("granskare");
    }

    [Fact]
    public void AdminName_WithoutAUsername_IsTheSubjectId()
    {
        // Arrange
        var user = SignedInWith(new Claim(ClaimTypes.NameIdentifier, "subject-1"));

        // Act
        var name = user.AdminName();

        // Assert
        name.Should().Be("subject-1");
    }

    [Fact]
    public void AdminName_WithNeither_IsUnknown()
    {
        // Act
        var name = SignedInWith().AdminName();

        // Assert
        name.Should().Be("unknown");
    }
}
