// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using AwesomeAssertions;
using Core.Repositories;
using Infrastructure.Data;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Moq;

namespace UnitTests.RepositoryTests;

public class RepositoryBaseTests : TestBase
{
    private sealed class Probe(IDbContextFactory<StigViddDbContext> contextFactory, ILogger<Probe> logger) : RepositoryBase(contextFactory, logger)
    {
        public async Task<RepositoryResult<int>> ReadAsync(CancellationToken ctoken)
        {
            return await QueryAsync(async context => RepositoryResult<int>.Success(await context.Users.CountAsync(ctoken)), ctoken);
        }

        public async Task<RepositoryResult> WriteAsync(CancellationToken ctoken)
        {
            return await QueryAsync(_ => Task.FromResult(RepositoryResult.Success()), ctoken);
        }
    }

    private readonly RecordingLogger<Probe> _logger = new();

    [Fact]
    public async Task AFailure_IsLoggedWithItsExceptionAndReturnedAsAnError()
    {
        // Arrange
        var broken = new InvalidOperationException("the database is gone");
        var factory = new Mock<IDbContextFactory<StigViddDbContext>>();
        factory.Setup(f => f.CreateDbContextAsync(It.IsAny<CancellationToken>())).ThrowsAsync(broken);
        var repo = new Probe(factory.Object, _logger);

        // Act
        var read = await repo.ReadAsync(TestContext.Current.CancellationToken);
        var written = await repo.WriteAsync(TestContext.Current.CancellationToken);

        // Assert
        read.Status.Should().Be(RepositoryResultStatus.Error);
        written.Status.Should().Be(RepositoryResultStatus.Error);
        _logger.Entries.Should().HaveCount(2).And.OnlyContain(e => e.Level == LogLevel.Error && e.Exception == broken);
        _logger.Entries.Select(e => e.Values["Operation"]).Should().Equal(
            nameof(Probe.ReadAsync), nameof(Probe.WriteAsync));
        _logger.Entries.Should().OnlyContain(e => Equals(e.Values["Repository"], nameof(Probe)));
    }

    [Fact]
    public async Task ACancelledCall_ReturnsAnErrorWithoutLoggingOne()
    {
        // Arrange
        var repo = new Probe(CreateSeededFactory(), _logger);

        // Act
        var result = await repo.ReadAsync(new CancellationToken(canceled: true));

        // Assert
        result.Status.Should().Be(RepositoryResultStatus.Error);
        _logger.Entries.Should().ContainSingle().Which.Level.Should().Be(LogLevel.Debug);
    }
}
