// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using System.Linq.Expressions;
using Infrastructure.Data;
using Infrastructure.Data.Entities;
using Microsoft.EntityFrameworkCore;

namespace Core.Repositories.Trails;

// Returns the outcomes a caller can act on; any other exception goes on to the global exception handler.
public class ReviewRepository : IReviewRepository
{
    private readonly IDbContextFactory<StigViddDbContext> _contextFactory;

    public ReviewRepository(IDbContextFactory<StigViddDbContext> contextFactory)
    {
        _contextFactory = contextFactory;
    }

    public async Task<RepositoryResult<Review>> AddReviewAsync(Review review, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);
        await using var transaction = await context.Database.BeginTransactionAsync(ctoken);

        context.Reviews.Add(review);

        try
        {
            await context.SaveChangesAsync(ctoken);
        }
        catch (DbUpdateException ex) when (UniqueViolation.On(ex, "IX_Reviews_TrailId_UserId"))
        {
            return RepositoryResult<Review>.Conflict();
        }

        await context.Entry(review).Reference(r => r.User).LoadAsync(ctoken);
        await context.Entry(review).Reference(r => r.Trail).LoadAsync(ctoken);

        // keep-comment: last and not cancellable, since the caller deletes the uploaded images when this method throws
        await transaction.CommitAsync(CancellationToken.None);

        return RepositoryResult<Review>.Success(review);
    }

    // What ReviewResponseFactory.Create reads besides the review itself. keep-comment: why these three
    private static IQueryable<Review> WithResponseDetails(IQueryable<Review> reviews)
    {
        return reviews
            .Include(r => r.ReviewImages)
            .Include(r => r.User)
            .Include(r => r.Trail);
    }

    public async Task<bool> HasUserReviewedTrailAsync(int trailId, int userId, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        // Past the moderation filter: a hidden review must still count, or its author could just write a new one. keep-comment: why the filter is bypassed
        return await context.Reviews
            .IgnoreQueryFilters(["Moderation"])
            .AnyAsync(r => r.TrailId == trailId && r.UserId == userId, ctoken);
    }

    public async Task<RepositoryResult<UpdatedReview>> UpdateReviewAsync(ReviewUpdate update, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);
        await using var transaction = await context.Database.BeginTransactionAsync(ctoken);

        await LockReviewAsync(context, update.ReviewId, ctoken);

        var review = await WithResponseDetails(context.Reviews)
            .FirstOrDefaultAsync(r => r.Id == update.ReviewId, ctoken);

        if (review is null)
            return RepositoryResult<UpdatedReview>.NotFound();

        var currentImages = review.ReviewImages ?? [];
        var removedImages = currentImages
            .Where(image => update.RemovedImageIdentifiers.Contains(image.Identifier))
            .ToList();

        if (currentImages.Count - removedImages.Count + update.AddedImageUrls.Count > update.MaxImages)
            return RepositoryResult<UpdatedReview>.Conflict();

        context.ReviewImages.RemoveRange(removedImages);

        foreach (var url in update.AddedImageUrls)
        {
            context.ReviewImages.Add(new ReviewImage { ImageUrl = url, Review = review });
        }

        var changed = removedImages.Count > 0
            || update.AddedImageUrls.Count > 0
            || review.TrailReview != update.TrailReview
            || review.Rating != update.Rating;

        review.TrailReview = update.TrailReview;
        review.Rating = update.Rating;

        if (changed)
            review.LastUpdatedAt = update.UpdatedAt;

        await context.SaveChangesAsync(ctoken);

        // keep-comment: not cancellable, since the caller deletes the new images when this method throws
        await transaction.CommitAsync(CancellationToken.None);

        return RepositoryResult<UpdatedReview>.Success(
            new UpdatedReview(review, removedImages.Select(image => image.ImageUrl).ToList()));
    }

    // A no-op update takes the row lock, so two edits of one review count its images one after the other. keep-comment: no suite has row locks (docs/notes/raw-sql-needs-a-postgres-check-the-sqlite-tests-cannot-give.md)
    private static async Task LockReviewAsync(StigViddDbContext context, int reviewId, CancellationToken ctoken)
    {
        if (!context.Database.IsRelational())
            return;

        await context.Reviews
            .Where(r => r.Id == reviewId)
            .ExecuteUpdateAsync(s => s.SetProperty(r => r.Rating, r => r.Rating), ctoken);
    }

    public async Task DeleteReviewAsync(Review review, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);
        await using var transaction = await context.Database.BeginTransactionAsync(ctoken);

        context.Remove(review);
        await context.SaveChangesAsync(ctoken);

        // keep-comment: not cancellable, since the caller deletes the review's images only when this method returns
        await transaction.CommitAsync(CancellationToken.None);
    }

    public async Task<RepositoryResult<Review>> GetReviewByIdentifierAsync(string reviewIdentifier, string userIdentifier, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        var review = await context.Reviews
            .Include(r => r.ReviewImages)
            .FirstOrDefaultAsync(r => r.Identifier == reviewIdentifier && r.User != null && r.User.Identifier == userIdentifier, ctoken);

        return review is null
            ? RepositoryResult<Review>.NotFound()
            : RepositoryResult<Review>.Success(review);
    }

    public async Task<RepositoryResult<Review>> GetReviewByTrailAndUserAsync(string trailIdentifier, string userIdentifier, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        var review = await WithResponseDetails(context.Reviews.AsNoTracking())
            .FirstOrDefaultAsync(r =>
                r.Trail != null && r.Trail.Identifier == trailIdentifier &&
                r.User != null && r.User.Identifier == userIdentifier, ctoken);

        return review is null
            ? RepositoryResult<Review>.NotFound()
            : RepositoryResult<Review>.Success(review);
    }

    public async Task<IReadOnlyCollection<T>> GetReviewsByUserIdAsync<T>(int userId, Expression<Func<Review, T>> selector, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        return await context.Reviews
            .AsNoTracking()
            .Where(r => r.UserId == userId && r.Trail != null && r.Trail.IsVerified)
            .OrderByDescending(r => r.CreatedAt)
            .Select(selector)
            .ToListAsync(ctoken);
    }

    public async Task<PagedResult<T>> GetReviewsByTrailIdentifierAsync<T>(string trailIdentifier, int page, int limit, int[] hiddenUserIds, Expression<Func<Review, T>> selector, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        var offset = page * limit;

        var totalCount = await context.Reviews
            .AsNoTracking()
            .Where(r => r.Trail != null && r.Trail.Identifier == trailIdentifier)
            .Where(r => r.UserId == null || !hiddenUserIds.Contains(r.UserId.Value))
            .CountAsync(ctoken);

        var items = await context.Reviews
            .AsNoTracking()
            .Where(r => r.Trail != null && r.Trail.Identifier == trailIdentifier)
            .Where(r => r.UserId == null || !hiddenUserIds.Contains(r.UserId.Value))
            .OrderByDescending(r => r.CreatedAt)
            .Skip(offset)
            .Take(limit + 1)
            .Select(selector)
            .ToListAsync(ctoken);

        var hasMore = items.Count > limit;

        return new PagedResult<T>(
            hasMore ? items.Take(limit).ToList() : items,
            page,
            hasMore,
            totalCount);
    }
}
