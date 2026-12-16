// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Infrastructure.Data;
using Infrastructure.Data.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;
using System.Linq.Expressions;

namespace Core.Repositories.Trails;

public class TrailObstacleRepository : RepositoryBase, ITrailObstacleRepository
{
    private const int DefaultRetentionDays = 30;
    private const int DefaultSolvedVotesToHide = 3;

    private readonly IDbContextFactory<StigViddDbContext> _context;
    private readonly int _retentionDays;
    private readonly int _solvedVotesToHide;

    public TrailObstacleRepository(IDbContextFactory<StigViddDbContext> context, ILogger<TrailObstacleRepository> logger, IConfiguration configuration)
        : base(context, logger)
    {
        _context = context;
        _retentionDays = int.TryParse(configuration["ObstacleRetention:Days"], out var days) ? days : DefaultRetentionDays;
        _solvedVotesToHide = int.TryParse(configuration["ObstacleRetention:SolvedVotesToHide"], out var votes) ? votes : DefaultSolvedVotesToHide;
    }

    // keep-comment: unlike ExpiredObstacles, this also drops what moderation hid; retention must still see hidden rows
    private IQueryable<TrailObstacle> ActiveObstacles(StigViddDbContext context)
    {
        return context.TrailObstacles.Where(to =>
            to.CreatedAt > DateTime.UtcNow.AddDays(-_retentionDays) &&
            to.SolvedVotes.Count < _solvedVotesToHide);
    }

    private IQueryable<TrailObstacle> ExpiredObstacles(StigViddDbContext context)
    {
        return context.TrailObstacles.IgnoreQueryFilters(["Moderation"]).Where(to =>
            to.CreatedAt <= DateTime.UtcNow.AddDays(-_retentionDays) ||
            to.SolvedVotes.Count >= _solvedVotesToHide);
    }

    public Task<RepositoryResult<IReadOnlyCollection<T>>> GetTrailObstaclesByTrailIdentifierAsync<T>(string identifier, int[] hiddenUserIds, Expression<Func<TrailObstacle, T>> selector, CancellationToken ctoken)
    {
        return QueryAsync(async context =>
        {
            // keep-comment: unfiltered on purpose; the factory hides blocked voters but must count them.
            var obstacles = await ActiveObstacles(context)
                .AsNoTracking()
                .Include(to => to.User)
                .Include(to => to.SolvedVotes)
                    .ThenInclude(sv => sv.User)
                .Include(to => to.Images)
                .Where(to => to.Trail != null && to.Trail.Identifier == identifier)
                .Where(to => to.UserId == null || !hiddenUserIds.Contains(to.UserId.Value))
                .Select(selector)
                .ToListAsync(ctoken);

            return RepositoryResult<IReadOnlyCollection<T>>.Success(obstacles);
        }, ctoken);
    }

    public Task<RepositoryResult<TrailObstacle>> AddTrailObstacleAsync(TrailObstacle obstacle, CancellationToken ctoken)
    {
        return QueryAsync(async context =>
        {
            if (await FindRetriedAsync(obstacle, ctoken) is TrailObstacle retried)
                return RepositoryResult<TrailObstacle>.Success(retried);

            context.TrailObstacles.Add(obstacle);

            try
            {
                await context.SaveChangesAsync(ctoken);
            }
            catch (DbUpdateException) when (obstacle.ClientRequestId is not null)
            {
                // keep-comment: the first attempt can still be in flight when the retry arrives
                if (await FindRetriedAsync(obstacle, ctoken) is TrailObstacle winner)
                    return RepositoryResult<TrailObstacle>.Success(winner);

                throw;
            }

            await context.Entry(obstacle).Reference(o => o.User).LoadAsync(ctoken);
            await context.Entry(obstacle).Collection(o => o.SolvedVotes).LoadAsync(ctoken);

            return RepositoryResult<TrailObstacle>.Success(obstacle);
        }, ctoken);
    }

    private async Task<TrailObstacle?> FindRetriedAsync(TrailObstacle obstacle, CancellationToken ctoken)
    {
        if (obstacle.ClientRequestId is null)
            return null;

        using var context = await _context.CreateDbContextAsync(ctoken);

        return await context.TrailObstacles
            .IgnoreQueryFilters(["Moderation"])
            .Include(o => o.User)
            .Include(o => o.SolvedVotes)
            .Include(o => o.Images)
            .FirstOrDefaultAsync(o => o.ClientRequestId == obstacle.ClientRequestId && o.UserId == obstacle.UserId, ctoken);
    }

    public Task<RepositoryResult> AddSolvedVoteAsync(TrailObstacleSolvedVote solvedVote, CancellationToken ctoken)
    {
        return QueryAsync(async context =>
        {
            context.TrailObstacleSolvedVotes.Add(solvedVote);
            await context.SaveChangesAsync(ctoken);

            return RepositoryResult.Success();
        }, ctoken);
    }

    public Task<RepositoryResult<TrailObstacle>> GetTrailObstacleByIdentifierAsync(string identifier, CancellationToken ctoken)
    {
        return QueryAsync(async context =>
        {
            var obstacle = await context.TrailObstacles
                .Include(to => to.SolvedVotes)
                .FirstOrDefaultAsync(to => to.Identifier == identifier, ctoken);

            return obstacle is null
                ? RepositoryResult<TrailObstacle>.NotFound()
                : RepositoryResult<TrailObstacle>.Success(obstacle);
        }, ctoken);
    }

    public Task<RepositoryResult<TrailObstacle>> UpdateTrailObstacleAsync(TrailObstacle trailObstacle, CancellationToken ctoken)
    {
        return QueryAsync(async context =>
        {
            trailObstacle.LastUpdatedAt = DateTime.UtcNow;

            // keep-comment: Attach leaves the loaded images Unchanged; Update would rewrite every image row
            context.TrailObstacles.Attach(trailObstacle).State = EntityState.Modified;
            await context.SaveChangesAsync(ctoken);

            return RepositoryResult<TrailObstacle>.Success(trailObstacle);
        }, ctoken);
    }

    public Task<RepositoryResult<UpdatedTrailObstacle>> UpdateTrailObstacleWithImagesAsync(TrailObstacleUpdate update, CancellationToken ctoken)
    {
        return QueryAsync(async context =>
        {
            await using var transaction = await context.Database.BeginTransactionAsync(ctoken);

            await LockObstacleAsync(context, update.ObstacleId, ctoken);

            var obstacle = await context.TrailObstacles
                .Include(o => o.User)
                .Include(o => o.SolvedVotes).ThenInclude(vote => vote.User)
                .Include(o => o.Images)
                .FirstOrDefaultAsync(o => o.Id == update.ObstacleId, ctoken);

            if (obstacle is null)
                return RepositoryResult<UpdatedTrailObstacle>.NotFound();

            var currentImages = obstacle.Images;
            var removedImages = currentImages
                .Where(image => update.RemovedImageIdentifiers.Contains(image.Identifier))
                .ToList();
            var imageCountAfterEdit = currentImages.Count - removedImages.Count + update.AddedImageUrls.Count;

            if (imageCountAfterEdit > update.MaxImages || (imageCountAfterEdit == 0 && update.Description.Length == 0))
                return RepositoryResult<UpdatedTrailObstacle>.Conflict();

            context.TrailObstacleImages.RemoveRange(removedImages);

            foreach (var url in update.AddedImageUrls)
            {
                context.TrailObstacleImages.Add(new TrailObstacleImage { ImageUrl = url, TrailObstacle = obstacle });
            }

            obstacle.Description = update.Description;
            obstacle.IssueType = update.IssueType;
            obstacle.LastUpdatedAt = update.UpdatedAt;

            await context.SaveChangesAsync(ctoken);
            await transaction.CommitAsync(ctoken);

            return RepositoryResult<UpdatedTrailObstacle>.Success(
                new UpdatedTrailObstacle(obstacle, removedImages.Select(image => image.ImageUrl).ToList()));
        }, ctoken);
    }

    // keep-comment: takes the row lock, so two edits of one obstacle count its images one after the other
    private static async Task LockObstacleAsync(StigViddDbContext context, int obstacleId, CancellationToken ctoken)
    {
        if (!context.Database.IsRelational())
            return;

        await context.TrailObstacles
            .Where(o => o.Id == obstacleId)
            .ExecuteUpdateAsync(s => s.SetProperty(o => o.IssueType, o => o.IssueType), ctoken);
    }

    public Task<RepositoryResult<TrailObstacle>> GetTrailObstacleByIdentifierAndUserIdAsync(string obstacleIdentifier, int userId, CancellationToken ctoken)
    {
        return QueryAsync(async context =>
        {
            var obstacle = await context.TrailObstacles
                .Include(to => to.Images)
                .FirstOrDefaultAsync(to => to.Identifier == obstacleIdentifier && to.UserId == userId, ctoken);

            return obstacle is null
                ? RepositoryResult<TrailObstacle>.NotFound()
                : RepositoryResult<TrailObstacle>.Success(obstacle);
        }, ctoken);
    }

    public Task<RepositoryResult> DeleteSolvedVoteAsync(TrailObstacleSolvedVote solvedVote, CancellationToken ctoken)
    {
        return QueryAsync(async context =>
        {
            context.TrailObstacleSolvedVotes.Remove(solvedVote);
            await context.SaveChangesAsync(ctoken);

            return RepositoryResult.Success();
        }, ctoken);
    }

    public Task<RepositoryResult<TrailObstacleSolvedVote>> GetSolvedVoteByObstacleIdAndUserIdAsync(int trailObstacleId, int userId, CancellationToken ctoken)
    {
        return QueryAsync(async context =>
        {
            var solvedVote = await context.TrailObstacleSolvedVotes
                .FirstOrDefaultAsync(sv => sv.TrailObstacleId == trailObstacleId && sv.UserId == userId, ctoken);

            return solvedVote is null
                ? RepositoryResult<TrailObstacleSolvedVote>.NotFound()
                : RepositoryResult<TrailObstacleSolvedVote>.Success(solvedVote);
        }, ctoken);
    }

    public Task<RepositoryResult> DeleteTrailObstacleAsync(TrailObstacle trailObstacle, CancellationToken ctoken)
    {
        return QueryAsync(async context =>
        {
            var votes = await context.TrailObstacleSolvedVotes
                .Where(sv => sv.TrailObstacleId == trailObstacle.Id)
                .ToListAsync(ctoken);
            context.TrailObstacleSolvedVotes.RemoveRange(votes);

            context.TrailObstacles.Remove(trailObstacle);
            await context.SaveChangesAsync(ctoken);

            return RepositoryResult.Success();
        }, ctoken);
    }

    public Task<RepositoryResult<ExpiredObstacles>> DeleteExpiredObstaclesAsync(CancellationToken ctoken)
    {
        return QueryAsync(async context =>
        {
            var expired = await ExpiredObstacles(context)
                .Include(to => to.SolvedVotes)
                .Include(to => to.Images)
                .ToListAsync(ctoken);

            if (expired.Count == 0)
                return RepositoryResult<ExpiredObstacles>.Success(new ExpiredObstacles(0, []));

            // keep-comment: the obstacle FK is NoAction, so votes go first
            context.TrailObstacleSolvedVotes.RemoveRange(expired.SelectMany(to => to.SolvedVotes));
            context.TrailObstacleImages.RemoveRange(expired.SelectMany(to => to.Images));
            context.TrailObstacles.RemoveRange(expired);

            await context.SaveChangesAsync(ctoken);

            var imageUrls = expired.SelectMany(to => to.Images).Select(image => image.ImageUrl).ToList();

            return RepositoryResult<ExpiredObstacles>.Success(new ExpiredObstacles(expired.Count, imageUrls));
        }, ctoken);
    }
}
