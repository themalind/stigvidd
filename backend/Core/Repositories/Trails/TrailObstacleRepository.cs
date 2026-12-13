// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Infrastructure.Data;
using Infrastructure.Data.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;
using System.Linq.Expressions;

namespace Core.Repositories.Trails;

public class TrailObstacleRepository : ITrailObstacleRepository
{
    private const int DefaultRetentionDays = 30;
    private const int DefaultSolvedVotesToHide = 3;

    private readonly IDbContextFactory<StigViddDbContext> _context;
    private readonly ILogger<TrailObstacleRepository> _logger;
    private readonly int _retentionDays;
    private readonly int _solvedVotesToHide;

    public TrailObstacleRepository(IDbContextFactory<StigViddDbContext> context, ILogger<TrailObstacleRepository> logger, IConfiguration configuration)
    {
        _context = context;
        _logger = logger;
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

    public async Task<RepositoryResult<IReadOnlyCollection<T>>> GetTrailObstaclesByTrailIdentifierAsync<T>(string identifier, int[] hiddenUserIds, Expression<Func<TrailObstacle, T>> selector, CancellationToken ctoken)
    {
        try
        {
            using var context = await _context.CreateDbContextAsync(ctoken);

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
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "TrailObstacleRepository: GetTrailObstaclesByTrailIdentifierAsync -> Something went wrong when fetching obstacles for trail with identifier {identifier}.", identifier);
            return RepositoryResult<IReadOnlyCollection<T>>.Error();
        }
    }

    public async Task<RepositoryResult<TrailObstacle>> AddTrailObstacleAsync(TrailObstacle obstacle, CancellationToken ctoken)
    {
        try
        {
            if (await FindRetriedAsync(obstacle, ctoken) is TrailObstacle retried)
                return RepositoryResult<TrailObstacle>.Success(retried);

            using var context = await _context.CreateDbContextAsync(ctoken);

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
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "TrailObstacleRepository: AddTrailObstacleAsync -> Something went wrong when adding trail obstacle.");
            return RepositoryResult<TrailObstacle>.Error();
        }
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

    public async Task<RepositoryResult> AddSolvedVoteAsync(TrailObstacleSolvedVote solvedVote, CancellationToken ctoken)
    {
        try
        {
            using var context = await _context.CreateDbContextAsync(ctoken);

            context.TrailObstacleSolvedVotes.Add(solvedVote);
            await context.SaveChangesAsync(ctoken);

            return RepositoryResult.Success();
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "TrailObstacleRepository: AddSolvedVoteAsync -> Something went wrong when adding solved vote.");
            return RepositoryResult.Error();
        }
    }

    public async Task<RepositoryResult<TrailObstacle>> GetTrailObstacleByIdentifierAsync(string identifier, CancellationToken ctoken)
    {
        try
        {
            using var context = await _context.CreateDbContextAsync(ctoken);

            var obstacle = await context.TrailObstacles
                .Include(to => to.SolvedVotes)
                .FirstOrDefaultAsync(to => to.Identifier == identifier, ctoken);

            return obstacle is null
                ? RepositoryResult<TrailObstacle>.NotFound()
                : RepositoryResult<TrailObstacle>.Success(obstacle);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "TrailObstacleRepository: GetTrailObstacleByIdentifierAsync -> Something went wrong when fetching obstacle with identifier {identifier}.", identifier);
            return RepositoryResult<TrailObstacle>.Error();
        }
    }

    public async Task<RepositoryResult<TrailObstacle>> UpdateTrailObstacleAsync(TrailObstacle trailObstacle, CancellationToken ctoken)
    {
        try
        {
            using var context = await _context.CreateDbContextAsync(ctoken);

            trailObstacle.LastUpdatedAt = DateTime.UtcNow;

            // keep-comment: Attach leaves the loaded images Unchanged; Update would rewrite every image row
            context.TrailObstacles.Attach(trailObstacle).State = EntityState.Modified;
            await context.SaveChangesAsync(ctoken);

            return RepositoryResult<TrailObstacle>.Success(trailObstacle);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "TrailObstacleRepository: UpdateTrailObstacleAsync -> Something went wrong when updating obstacle with identifier {identifier}.", trailObstacle.Identifier);
            return RepositoryResult<TrailObstacle>.Error();
        }
    }

    public async Task<RepositoryResult<UpdatedTrailObstacle>> UpdateTrailObstacleWithImagesAsync(TrailObstacleUpdate update, CancellationToken ctoken)
    {
        try
        {
            using var context = await _context.CreateDbContextAsync(ctoken);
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
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "TrailObstacleRepository: UpdateTrailObstacleWithImagesAsync -> Something went wrong when updating obstacle {ObstacleId}.", update.ObstacleId);
            return RepositoryResult<UpdatedTrailObstacle>.Error();
        }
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

    public async Task<RepositoryResult<TrailObstacle>> GetTrailObstacleByIdentifierAndUserIdAsync(string obstacleIdentifier, int userId, CancellationToken ctoken)
    {
        try
        {
            using var context = await _context.CreateDbContextAsync(ctoken);

            var obstacle = await context.TrailObstacles
                .Include(to => to.Images)
                .FirstOrDefaultAsync(to => to.Identifier == obstacleIdentifier && to.UserId == userId, ctoken);

            return obstacle is null
                ? RepositoryResult<TrailObstacle>.NotFound()
                : RepositoryResult<TrailObstacle>.Success(obstacle);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "TrailObstacleRepository: GetTrailObstacleByIdentifierAndUserIdAsync -> Something went wrong when fetching obstacle with identifier {identifier} for user {userId}.", obstacleIdentifier, userId);
            return RepositoryResult<TrailObstacle>.Error();
        }
    }

    public async Task<RepositoryResult> DeleteSolvedVoteAsync(TrailObstacleSolvedVote solvedVote, CancellationToken ctoken)
    {
        try
        {
            using var context = await _context.CreateDbContextAsync(ctoken);

            context.TrailObstacleSolvedVotes.Remove(solvedVote);
            await context.SaveChangesAsync(ctoken);

            return RepositoryResult.Success();
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "TrailObstacleRepository: DeleteSolvedVoteAsync -> Something went wrong when deleting solved vote.");
            return RepositoryResult.Error();
        }
    }

    public async Task<RepositoryResult<TrailObstacleSolvedVote>> GetSolvedVoteByObstacleIdAndUserIdAsync(int trailObstacleId, int userId, CancellationToken ctoken)
    {
        try
        {
            using var context = await _context.CreateDbContextAsync(ctoken);

            var solvedVote = await context.TrailObstacleSolvedVotes
                .FirstOrDefaultAsync(sv => sv.TrailObstacleId == trailObstacleId && sv.UserId == userId, ctoken);

            return solvedVote is null
                ? RepositoryResult<TrailObstacleSolvedVote>.NotFound()
                : RepositoryResult<TrailObstacleSolvedVote>.Success(solvedVote);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "TrailObstacleRepository: GetSolvedVoteByObstacleIdAndUserIdAsync -> Something went wrong when fetching solved vote for obstacle {trailObstacleId} and user {userId}.", trailObstacleId, userId);
            return RepositoryResult<TrailObstacleSolvedVote>.Error();
        }
    }

    public async Task<RepositoryResult> DeleteTrailObstacleAsync(TrailObstacle trailObstacle, CancellationToken ctoken)
    {
        try
        {
            using var context = await _context.CreateDbContextAsync(ctoken);

            var votes = await context.TrailObstacleSolvedVotes
                .Where(sv => sv.TrailObstacleId == trailObstacle.Id)
                .ToListAsync(ctoken);
            context.TrailObstacleSolvedVotes.RemoveRange(votes);

            context.TrailObstacles.Remove(trailObstacle);
            await context.SaveChangesAsync(ctoken);

            return RepositoryResult.Success();
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "TrailObstacleRepository: DeleteTrailObstacleAsync -> Something went wrong when deleting trail obstacle with identifier {identifier}.", trailObstacle.Identifier);
            return RepositoryResult.Error();
        }
    }

    public async Task<RepositoryResult<ExpiredObstacles>> DeleteExpiredObstaclesAsync(CancellationToken ctoken)
    {
        try
        {
            using var context = await _context.CreateDbContextAsync(ctoken);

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
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "TrailObstacleRepository: DeleteExpiredObstaclesAsync -> Something went wrong when deleting expired obstacles.");
            return RepositoryResult<ExpiredObstacles>.Error();
        }
    }
}
