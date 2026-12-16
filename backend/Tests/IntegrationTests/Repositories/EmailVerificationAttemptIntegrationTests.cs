// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using AwesomeAssertions;
using Infrastructure.Data;
using Infrastructure.Data.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.Extensions.DependencyInjection;
using StigviddAPI;

namespace IntegrationTests.Repositories;

// The in-memory provider has no ExecuteUpdate. keep-comment: why these are not unit tests
public class EmailVerificationAttemptIntegrationTests : IClassFixture<StigViddWebApplicationFactory<Program>>
{
    private const int MaxAttempts = 5;
    private const int Guesses = 20;

    private readonly StigViddWebApplicationFactory<Program> _factory;

    public EmailVerificationAttemptIntegrationTests(StigViddWebApplicationFactory<Program> factory)
    {
        _factory = factory;
        _factory.SeedDatabase();
    }

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    private IDbContextFactory<StigViddDbContext> Db => _factory.Services.GetRequiredService<IDbContextFactory<StigViddDbContext>>();

    // Holds every save until all guesses have got that far, so a count read before saving is stale.
    private sealed class SaveTogether(int guesses) : SaveChangesInterceptor
    {
        private readonly TaskCompletionSource _everyoneIsHere = new(TaskCreationOptions.RunContinuationsAsynchronously);
        private int _waiting;

        public override async ValueTask<InterceptionResult<int>> SavingChangesAsync(
            DbContextEventData eventData, InterceptionResult<int> result, CancellationToken cancellationToken = default)
        {
            if (Interlocked.Increment(ref _waiting) == guesses)
                _everyoneIsHere.SetResult();

            await _everyoneIsHere.Task.WaitAsync(cancellationToken);
            return result;
        }
    }

    private async Task<int> AddTokenAsync()
    {
        await using var context = await Db.CreateDbContextAsync(Token);
        var row = new EmailVerificationToken
        {
            UserId = 1,
            TokenHash = Guid.NewGuid().ToString(),
            CodeHash = "code-hash",
            ExpiresAt = DateTime.UtcNow.AddHours(1),
        };
        context.EmailVerificationTokens.Add(row);
        await context.SaveChangesAsync(Token);

        return row.Id;
    }

    [Fact]
    public async Task TryUseAttempt_ForParallelGuesses_LetsThroughNoMoreThanTheLimit()
    {
        // Arrange
        var id = await AddTokenAsync();
        var repository = new EmailVerificationTokenRepository(new InterceptedContextFactory(
            _factory.Services.GetRequiredService<DbContextOptions<StigViddDbContext>>(), new SaveTogether(Guesses)));

        // Act
        var used = await Task.WhenAll(Enumerable.Range(0, Guesses).Select(_ => repository.TryUseAttemptAsync(id, MaxAttempts, Token)));

        // Assert
        used.Count(wasAllowed => wasAllowed).Should().Be(MaxAttempts);
        await using var context = await Db.CreateDbContextAsync(Token);
        (await context.EmailVerificationTokens.SingleAsync(t => t.Id == id, Token)).Attempts.Should().Be(MaxAttempts);
    }

    [Fact]
    public async Task TryUseAttempt_WhenTheTokenIsGone_ReturnsFalse()
    {
        (await new EmailVerificationTokenRepository(Db).TryUseAttemptAsync(404_404, MaxAttempts, Token)).Should().BeFalse();
    }
}
