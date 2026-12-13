// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Infrastructure.Data;
using Infrastructure.Data.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;

namespace Core.Repositories.Achievements;

public class TrailProgressRepository : ITrailProgressRepository
{
    private readonly IDbContextFactory<StigViddDbContext> _context;
    private readonly ILogger<TrailProgressRepository> _logger;

    public TrailProgressRepository(IDbContextFactory<StigViddDbContext> context, ILogger<TrailProgressRepository> logger)
    {
        _context = context;
        _logger = logger;
    }

    public async Task<RepositoryResult<ProgressHike>> GetHikeAsync(string hikeIdentifier, CancellationToken ctoken)
    {
        try
        {
            using var context = await _context.CreateDbContextAsync(ctoken);

            var hike = await context.Hikes
                .AsNoTracking()
                .Where(h => h.Identifier == hikeIdentifier)
                .Select(h => new ProgressHike(
                    h.Id,
                    h.UserId,
                    h.GeoPath,
                    h.TrackTimes,
                    h.Metrics == null ? null : h.Metrics.CountedKm))
                .FirstOrDefaultAsync(ctoken);

            return hike is null ? RepositoryResult<ProgressHike>.NotFound() : RepositoryResult<ProgressHike>.Success(hike);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "TrailProgressRepository: GetHikeAsync -> Something went wrong when reading hike {hikeIdentifier}.", hikeIdentifier);
            return RepositoryResult<ProgressHike>.Error();
        }
    }

    public async Task<RepositoryResult<ProgressTrail>> GetTrailAsync(string trailIdentifier, CancellationToken ctoken)
    {
        try
        {
            using var context = await _context.CreateDbContextAsync(ctoken);

            var trail = await context.Trails
                .AsNoTracking()
                .Where(t => t.Identifier == trailIdentifier)
                .Select(t => new ProgressTrail(t.Id, t.GeoPath, t.TrailLength, t.Classification))
                .FirstOrDefaultAsync(ctoken);

            return trail is null ? RepositoryResult<ProgressTrail>.NotFound() : RepositoryResult<ProgressTrail>.Success(trail);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "TrailProgressRepository: GetTrailAsync -> Something went wrong when reading trail {trailIdentifier}.", trailIdentifier);
            return RepositoryResult<ProgressTrail>.Error();
        }
    }

    public async Task<RepositoryResult<TrailLap>> GetLapAsync(int userId, int trailId, int? hikeId, CancellationToken ctoken)
    {
        try
        {
            using var context = await _context.CreateDbContextAsync(ctoken);

            var progress = await context.TrailProgress
                .AsNoTracking()
                .Where(p => p.UserId == userId && p.TrailId == trailId)
                .Select(p => new { p.Covered, p.CoveragePercent, p.TrailFingerprint, p.Version })
                .FirstOrDefaultAsync(ctoken);

            var hikeCounted = hikeId is int counted
                && await context.TrailProgressHikes.AnyAsync(h => h.TrailId == trailId && h.HikeId == counted, ctoken);

            var timesCompleted = await context.CompletedTrails
                .CountAsync(c => c.UserId == userId && c.TrailId == trailId, ctoken);

            return RepositoryResult<TrailLap>.Success(new TrailLap(
                progress?.Covered,
                progress?.CoveragePercent ?? 0m,
                progress?.TrailFingerprint,
                progress?.Version,
                hikeCounted,
                timesCompleted));
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "TrailProgressRepository: GetLapAsync -> Something went wrong when reading the progress of user {userId} on trail {trailId}.", userId, trailId);
            return RepositoryResult<TrailLap>.Error();
        }
    }

    public async Task<RepositoryResult> SaveLapAsync(TrailLapUpdate update, CancellationToken ctoken)
    {
        try
        {
            using var context = await _context.CreateDbContextAsync(ctoken);
            await using var transaction = await context.Database.BeginTransactionAsync(ctoken);

            if (!await AchievementData.LockEnabledAsync(context, update.UserId, ctoken))
            {
                return RepositoryResult.Success();
            }

            if (update.ExpectedVersion is int expected)
            {
                // keep-comment: attached at the version read, then written whole, so the update carries WHERE Version = expected
                var progress = new TrailProgress { UserId = update.UserId, TrailId = update.TrailId, Version = expected };
                context.TrailProgress.Attach(progress);
                Apply(progress, update);
                progress.Version = expected + 1;
                context.Entry(progress).State = EntityState.Modified;
            }
            else
            {
                var progress = new TrailProgress { UserId = update.UserId, TrailId = update.TrailId };
                Apply(progress, update);
                context.TrailProgress.Add(progress);
            }

            context.TrailProgressHikes.Add(new TrailProgressHike { TrailId = update.TrailId, HikeId = update.HikeId, UserId = update.UserId });

            if (update.Completed is not null)
            {
                context.CompletedTrails.Add(update.Completed);
            }

            await context.SaveChangesAsync(ctoken);
            await transaction.CommitAsync(ctoken);
            return RepositoryResult.Success();
        }
        catch (DbUpdateConcurrencyException)
        {
            return RepositoryResult.Conflict();
        }
        catch (DbUpdateException ex) when (UniqueViolation.Is(ex))
        {
            return RepositoryResult.Conflict();
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "TrailProgressRepository: SaveLapAsync -> Something went wrong when saving the progress of user {userId} on trail {trailId}.", update.UserId, update.TrailId);
            return RepositoryResult.Error();
        }
    }

    private static void Apply(TrailProgress progress, TrailLapUpdate update)
    {
        progress.Covered = update.Covered;
        progress.CoveragePercent = update.CoveragePercent;
        progress.TrailFingerprint = update.TrailFingerprint;
        progress.UpdatedAt = update.UpdatedAt;
    }
}
