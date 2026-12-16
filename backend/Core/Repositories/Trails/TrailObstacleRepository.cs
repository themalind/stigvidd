// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Infrastructure.Data;
using Infrastructure.Data.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using System.Linq.Expressions;

namespace Core.Repositories.Trails;

// Returns the outcomes a caller can act on; any other exception goes on to the caller.
public class TrailObstacleRepository : ITrailObstacleRepository
{
    private const int DefaultRetentionDays = 30;
    private const int DefaultSolvedVotesToHide = 3;

    private readonly IDbContextFactory<StigViddDbContext> _contextFactory;
    private readonly int _retentionDays;
    private readonly int _solvedVotesToHide;

    public TrailObstacleRepository(IDbContextFactory<StigViddDbContext> contextFactory, IConfiguration configuration)
    {
        _contextFactory = contextFactory;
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

    public async Task<IReadOnlyCollection<T>> GetTrailObstaclesByTrailIdentifierAsync<T>(string identifier, int[] hiddenUserIds, Expression<Func<TrailObstacle, T>> selector, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        // keep-comment: unfiltered on purpose; the factory hides blocked voters but must count them.
        return await ActiveObstacles(context)
            .AsNoTracking()
            .Include(to => to.User)
            .Include(to => to.SolvedVotes)
                .ThenInclude(sv => sv.User)
            .Include(to => to.Images)
            .Where(to => to.Trail != null && to.Trail.Identifier == identifier)
            .Where(to => to.UserId == null || !hiddenUserIds.Contains(to.UserId.Value))
            .Select(selector)
            .ToListAsync(ctoken);
    }

    public async Task<TrailObstacle> AddTrailObstacleAsync(TrailObstacle obstacle, CancellationToken ctoken)
    {
        if (await FindRetriedAsync(obstacle, ctoken) is TrailObstacle retried)
            return retried;

        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        context.TrailObstacles.Add(obstacle);
        await context.Entry(obstacle).Reference(o => o.User).LoadAsync(ctoken);

        try
        {
            // keep-comment: last and not cancellable, since the caller deletes the uploaded images when this method throws
            await context.SaveChangesAsync(CancellationToken.None);
        }
        catch (DbUpdateException) when (obstacle.ClientRequestId is not null)
        {
            // keep-comment: the first attempt can still be in flight when the retry arrives
            if (await FindRetriedAsync(obstacle, ctoken) is TrailObstacle winner)
                return winner;

            throw;
        }

        return obstacle;
    }

    private async Task<TrailObstacle?> FindRetriedAsync(TrailObstacle obstacle, CancellationToken ctoken)
    {
        if (obstacle.ClientRequestId is null)
            return null;

        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        return await context.TrailObstacles
            .IgnoreQueryFilters(["Moderation"])
            .Include(o => o.User)
            .Include(o => o.SolvedVotes)
            .Include(o => o.Images)
            .FirstOrDefaultAsync(o => o.ClientRequestId == obstacle.ClientRequestId && o.UserId == obstacle.UserId, ctoken);
    }

    public async Task<RepositoryResult> AddSolvedVoteAsync(TrailObstacleSolvedVote solvedVote, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        context.TrailObstacleSolvedVotes.Add(solvedVote);

        try
        {
            await context.SaveChangesAsync(ctoken);
        }
        catch (DbUpdateException ex) when (UniqueViolation.On(ex, "IX_TrailObstacleSolvedVotes_TrailObstacleId_UserId"))
        {
            return RepositoryResult.Conflict();
        }

        return RepositoryResult.Success();
    }

    public async Task<RepositoryResult<TrailObstacle>> GetTrailObstacleByIdentifierAsync(string identifier, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        var obstacle = await context.TrailObstacles
            .Include(to => to.SolvedVotes)
            .FirstOrDefaultAsync(to => to.Identifier == identifier, ctoken);

        return obstacle is null
            ? RepositoryResult<TrailObstacle>.NotFound()
            : RepositoryResult<TrailObstacle>.Success(obstacle);
    }

    public async Task UpdateTrailObstacleAsync(TrailObstacle trailObstacle, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        trailObstacle.LastUpdatedAt = DateTime.UtcNow;

        // keep-comment: Attach leaves the loaded images Unchanged; Update would rewrite every image row
        context.TrailObstacles.Attach(trailObstacle).State = EntityState.Modified;
        await context.SaveChangesAsync(ctoken);
    }

    public async Task<RepositoryResult<UpdatedTrailObstacle>> UpdateTrailObstacleWithImagesAsync(TrailObstacleUpdate update, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);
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

        // keep-comment: not cancellable, since the caller deletes the new images when this method throws
        await transaction.CommitAsync(CancellationToken.None);

        return RepositoryResult<UpdatedTrailObstacle>.Success(
            new UpdatedTrailObstacle(obstacle, removedImages.Select(image => image.ImageUrl).ToList()));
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
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        var obstacle = await context.TrailObstacles
            .Include(to => to.Images)
            .FirstOrDefaultAsync(to => to.Identifier == obstacleIdentifier && to.UserId == userId, ctoken);

        return obstacle is null
            ? RepositoryResult<TrailObstacle>.NotFound()
            : RepositoryResult<TrailObstacle>.Success(obstacle);
    }

    public async Task DeleteSolvedVoteAsync(TrailObstacleSolvedVote solvedVote, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        context.TrailObstacleSolvedVotes.Remove(solvedVote);
        await context.SaveChangesAsync(ctoken);
    }

    public async Task<RepositoryResult<TrailObstacleSolvedVote>> GetSolvedVoteByObstacleIdAndUserIdAsync(int trailObstacleId, int userId, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        var solvedVote = await context.TrailObstacleSolvedVotes
            .FirstOrDefaultAsync(sv => sv.TrailObstacleId == trailObstacleId && sv.UserId == userId, ctoken);

        return solvedVote is null
            ? RepositoryResult<TrailObstacleSolvedVote>.NotFound()
            : RepositoryResult<TrailObstacleSolvedVote>.Success(solvedVote);
    }

    public async Task DeleteTrailObstacleAsync(TrailObstacle trailObstacle, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);
        await using var transaction = await context.Database.BeginTransactionAsync(ctoken);

        var votes = await context.TrailObstacleSolvedVotes
            .Where(sv => sv.TrailObstacleId == trailObstacle.Id)
            .ToListAsync(ctoken);
        context.TrailObstacleSolvedVotes.RemoveRange(votes);

        context.TrailObstacles.Remove(trailObstacle);
        await context.SaveChangesAsync(ctoken);

        // keep-comment: not cancellable, since the caller deletes the obstacle's images only when this method returns
        await transaction.CommitAsync(CancellationToken.None);
    }

    public async Task<ExpiredObstacles> DeleteExpiredObstaclesAsync(CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);
        await using var transaction = await context.Database.BeginTransactionAsync(ctoken);

        var expired = await ExpiredObstacles(context)
            .Include(to => to.SolvedVotes)
            .Include(to => to.Images)
            .ToListAsync(ctoken);

        if (expired.Count == 0)
            return new ExpiredObstacles(0, []);

        var imageUrls = expired.SelectMany(to => to.Images).Select(image => image.ImageUrl).ToList();

        // keep-comment: the obstacle FK is NoAction, so votes go first
        context.TrailObstacleSolvedVotes.RemoveRange(expired.SelectMany(to => to.SolvedVotes));
        context.TrailObstacleImages.RemoveRange(expired.SelectMany(to => to.Images));
        context.TrailObstacles.RemoveRange(expired);

        await context.SaveChangesAsync(ctoken);

        // keep-comment: not cancellable, since the caller deletes the images only when this method returns
        await transaction.CommitAsync(CancellationToken.None);

        return new ExpiredObstacles(expired.Count, imageUrls);
    }
}
