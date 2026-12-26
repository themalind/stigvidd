// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using AwesomeAssertions;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using StigviddAPI;

namespace IntegrationTests;

public class WebApplicationFactoryTests : IClassFixture<StigViddWebApplicationFactory<Program>>
{
    private readonly StigViddWebApplicationFactory<Program> _factory;

    public WebApplicationFactoryTests(StigViddWebApplicationFactory<Program> factory)
    {
        _factory = factory;
    }

    [Fact]
    public void TestHost_RunsNoneOfTheApisOwnHostedServices()
    {
        var running = _factory.Services.GetServices<IHostedService>().Select(service => service.GetType());

        running.Should().NotContain(type => type.Assembly == typeof(Program).Assembly);
    }
}
