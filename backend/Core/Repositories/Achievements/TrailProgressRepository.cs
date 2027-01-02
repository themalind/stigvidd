// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Infrastructure.Data;
using Infrastructure.Data.Entities;
using Microsoft.EntityFrameworkCore;
using NetTopologySuite.Geometries;

namespace Core.Repositories.Achievements;

public class TrailProgressRepository : ITrailProgressRepository
{
    private readonly IDbContextFactory<StigViddDbContext> _contextFactory;

    public TrailProgressRepository(IDbContextFactory<StigViddDbContext> contextFactory)
    {
        _contextFactory = contextFactory;
    }

    public async Task<RepositoryResult<ProgressHike>> GetHikeAsync(string hikeIdentifier, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        var hike = await context.Hikes
            .AsNoTracking()
            .Where(h => h.Identifier == hikeIdentifier)
            .Select(h => new ProgressHike(
                h.Id,
                h.UserId,
                h.GeoPath,
                h.TrackTimes,
                h.Metrics == null ? null : h.Metrics.CountedKm,
                h.Metrics == null ? null : h.Metrics.LocalDate))
            .FirstOrDefaultAsync(ctoken);

        return hike is null ? RepositoryResult<ProgressHike>.NotFound() : RepositoryResult<ProgressHike>.Success(hike);
    }

    public async Task<RepositoryResult<ProgressTrail>> GetTrailAsync(string trailIdentifier, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        var trail = await context.Trails
            .AsNoTracking()
            .Where(t => t.Identifier == trailIdentifier)
            .Select(t => new ProgressTrail(t.Id, t.GeoPath, t.TrailLength, t.Classification))
            .FirstOrDefaultAsync(ctoken);

        return trail is null ? RepositoryResult<ProgressTrail>.NotFound() : RepositoryResult<ProgressTrail>.Success(trail);
    }

    public async Task<IReadOnlyList<ProgressTrail>> GetTrailsNearAsync(LineString path, double metres, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        // keep-comment: a degree of longitude is the shorter one this far north, so no direction comes out too short
        var degrees = metres / LocalMetricProjection.CentredOn(path.EnvelopeInternal).MetresPerDegreeLongitude;

        return await context.Trails
            .AsNoTracking()
            .Where(t => t.IsVerified && t.GeoPath != null && t.GeoPath.IsWithinDistance(path, degrees))
            .OrderBy(t => t.Id)
            .Select(t => new ProgressTrail(t.Id, t.GeoPath, t.TrailLength, t.Classification))
            .ToListAsync(ctoken);
    }

    public async Task<TrailLap> GetLapAsync(int userId, int trailId, int? hikeId, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        var progress = await context.TrailProgress
            .AsNoTracking()
            .Where(p => p.UserId == userId && p.TrailId == trailId)
            .Select(p => new { p.Covered, p.CoveragePercent, p.TrailFingerprint, p.Version })
            .FirstOrDefaultAsync(ctoken);

        var hikeCounted = hikeId is int counted
            && await context.TrailProgressHikes.AnyAsync(h => h.TrailId == trailId && h.HikeId == counted, ctoken);

        var timesCompleted = await context.CompletedTrails
            .CountAsync(c => c.UserId == userId && c.TrailId == trailId, ctoken);

        return new TrailLap(
            progress?.Covered,
            progress?.CoveragePercent ?? 0m,
            progress?.TrailFingerprint,
            progress?.Version,
            hikeCounted,
            timesCompleted);
    }

    public async Task<IReadOnlyList<int>> GetAuthorsOfCompletedAsync(HikeSaved saved, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        var authors = await context.CompletedTrails
            .Where(c => c.Hike!.Identifier == saved.HikeIdentifier)
            .Select(c => c.Trail!.Contribution!.SubmittedByUserId)
            .Where(authorId => authorId != null && authorId != saved.UserId)
            .Distinct()
            .ToListAsync(ctoken);

        return [.. authors.OfType<int>()];
    }

    public async Task<RepositoryResult> SaveLapAsync(TrailLapUpdate update, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);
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
            // keep-comment: the row is set only once, so of two walkers at the same time one is first
            update.Completed.FirstOfWalk = await context.TrailContributions
                .Where(c => c.TrailId == update.TrailId && c.SubmittedByUserId != update.UserId && !c.WalkedByOther)
                .ExecuteUpdateAsync(s => s.SetProperty(c => c.WalkedByOther, true), ctoken) == 1;
            context.CompletedTrails.Add(update.Completed);
        }

        try
        {
            await context.SaveChangesAsync(ctoken);
        }
        catch (DbUpdateConcurrencyException)
        {
            return RepositoryResult.Conflict();
        }
        catch (DbUpdateException ex) when (UniqueViolation.Is(ex))
        {
            return RepositoryResult.Conflict();
        }

        await transaction.CommitAsync(ctoken);
        return RepositoryResult.Success();
    }

    private static void Apply(TrailProgress progress, TrailLapUpdate update)
    {
        progress.Covered = update.Covered;
        progress.CoveragePercent = update.CoveragePercent;
        progress.TrailFingerprint = update.TrailFingerprint;
        progress.UpdatedAt = update.UpdatedAt;
    }
}
