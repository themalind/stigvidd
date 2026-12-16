// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Core.Telemetry;
using Core.Validators.Trails;
using Infrastructure.Data.Entities;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Logging;
using WebDataContracts.RequestModels.Review;
using WebDataContracts.ResponseModels.Review;

namespace Core.Services.Trails;

public class ReviewService : IReviewService
{
    private readonly IReviewRepository _reviewRepository;
    private readonly IWebDavService _webDavService;
    private readonly IMediaUploadService _mediaUploadService;
    private readonly IUserRepository _userRepository;
    private readonly IUserBlockService _userBlockService;
    private readonly ITrailService _trailService;
    private readonly ReviewResponseFactory _reviewResponseFactory;
    private readonly ILogger<ReviewService> _logger;
    private readonly StigviddMetrics _metrics;

    public ReviewService(
        IReviewRepository reviewRepository,
        IWebDavService webDavService,
        IMediaUploadService mediaUploadService,
        IUserRepository userRepository,
        IUserBlockService userBlockService,
        ITrailService trailService,
        ReviewResponseFactory reviewResponseFactory,
        ILogger<ReviewService> logger,
        StigviddMetrics metrics)
    {
        _reviewRepository = reviewRepository;
        _webDavService = webDavService;
        _mediaUploadService = mediaUploadService;
        _userRepository = userRepository;
        _userBlockService = userBlockService;
        _trailService = trailService;
        _reviewResponseFactory = reviewResponseFactory;
        _logger = logger;
        _metrics = metrics;
    }

    public async Task<Result<PagedReviewResponse>> GetReviewsByTrailIdentifierAsync(
        string trailIdentifier,
        int page,
        int limit,
        string? viewerIdentifier,
        CancellationToken ctoken)
    {
        var baseUrl = _reviewResponseFactory.PresentableBaseUrl;
        var hiddenUserIds = await _userBlockService.GetHiddenUserIdsForReadAsync(viewerIdentifier, ctoken);

        var reviews = await _reviewRepository.GetReviewsByTrailIdentifierAsync(
            trailIdentifier, page, limit, hiddenUserIds,
            r => ReviewResponse.Create(
                r.Identifier,
                r.TrailReview,
                r.Rating,
                r.User != null ? r.User.NickName : null,
                r.CreatedAt,
                ReviewResponseFactory.EditedAt(r.CreatedAt, r.LastUpdatedAt),
                r.Trail != null ? r.Trail.Identifier : string.Empty,
                r.User != null ? r.User.Identifier : null,
                r.ReviewImages!.Select(img => ReviewImageResponse.Create(baseUrl, img.Identifier, img.ImageUrl)).ToList()),
            ctoken);

        return Result.Ok(new PagedReviewResponse
        {
            Reviews = reviews.Items,
            Page = reviews.Page,
            HasMore = reviews.HasMore,
            Total = reviews.TotalCount
        });
    }

    public async Task<Result<ReviewResponse>> GetOwnReviewAsync(string userIdentifier, string trailIdentifier, CancellationToken ctoken)
    {
        var result = await _reviewRepository.GetReviewByTrailAndUserAsync(trailIdentifier, userIdentifier, ctoken);

        if (!result.IsSuccess)
            return Result.Fail<ReviewResponse>(ReviewNotFound());

        return Result.Ok(_reviewResponseFactory.Create(result.Value));
    }

    public async Task<Result<ReviewResponse?>> AddReviewAsync(
        string userIdentifier,
        string trailIdentifier,
        string? trailReview,
        decimal rating,
        IFormFileCollection? imageUrls,
        CancellationToken ctoken)
    {
        var result = await RecordChangeAsync(
            MetricTags.Values.OperationAdd,
            () => AddReviewCoreAsync(userIdentifier, trailIdentifier, trailReview, rating, imageUrls, ctoken),
            ctoken);

        if (result.Success)
        {
            _metrics.RecordReviewRating(rating);
        }

        return result;
    }

    private async Task<Result<ReviewResponse?>> AddReviewCoreAsync(
        string userIdentifier,
        string trailIdentifier,
        string? trailReview,
        decimal rating,
        IFormFileCollection? imageUrls,
        CancellationToken ctoken)
    {
        if (rating < 1M || rating > 5M)
            return Result.Fail<ReviewResponse?>(new Message(400, "Rating must be between 1 and 5."));

        // keep-comment: resolved before the upload, so a rejected review leaves no files behind
        var userResult = await _userRepository.ResolveUserIdAsync(userIdentifier, ctoken, "User not found.");

        if (userResult.Message is not null)
            return Result.Fail<ReviewResponse?>(userResult.Message);

        var trailResult = await _trailService.GetTrailIdByIdentifierAsync(trailIdentifier, ctoken);

        if (trailResult.Message is not null)
            return Result.Fail<ReviewResponse?>(trailResult.Message);

        // keep-comment: one review per user and trail, checked before the upload so nothing is left behind
        if (await _reviewRepository.HasUserReviewedTrailAsync(trailResult.Value, userResult.Value, ctoken))
            return Result.Fail<ReviewResponse?>(AlreadyReviewed());

        if ((imageUrls?.Count ?? 0) > ReviewLimits.Images)
            return Result.Fail<ReviewResponse?>(TooManyImages());

        var uploadedUrls = new List<string>();
        var logContext = $"UserIdentifier: {userIdentifier}, TrailIdentifier: {trailIdentifier}";
        RepositoryResult<Review> addResult;

        try
        {
            if (!await MediaFiles.UploadAsync(_mediaUploadService, imageUrls, "reviews", uploadedUrls))
            {
                await RollBackUploadsAsync(uploadedUrls, logContext);
                return Result.Fail<ReviewResponse?>(new Message(500, "Something went wrong, could not create review. Try again later."));
            }

            var review = new Review
            {
                TrailReview = NormaliseText(trailReview),
                Rating = rating,
                TrailId = trailResult.Value,
                UserId = userResult.Value,
            };

            if (uploadedUrls.Count != 0)
            {
                review.ReviewImages = uploadedUrls
                    .Select(url => new ReviewImage { ImageUrl = url, Review = review })
                    .ToList();
            }

            addResult = await _reviewRepository.AddReviewAsync(review, ctoken);
        }
        catch
        {
            await RollBackUploadsAsync(uploadedUrls, logContext);
            throw;
        }

        if (!addResult.IsSuccess)
        {
            await RollBackUploadsAsync(uploadedUrls, logContext);
            return Result.Fail<ReviewResponse?>(AlreadyReviewed());
        }

        return Result.Ok<ReviewResponse?>(_reviewResponseFactory.Create(addResult.Value));
    }

    public async Task<Result<ReviewResponse>> UpdateReviewAsync(
        string reviewIdentifier,
        string userIdentifier,
        UpdateReviewRequest request,
        IFormFileCollection? newImages,
        CancellationToken ctoken)
    {
        return await RecordChangeAsync(
            MetricTags.Values.OperationUpdate,
            () => UpdateReviewCoreAsync(reviewIdentifier, userIdentifier, request, newImages, ctoken),
            ctoken);
    }

    private async Task<Result<ReviewResponse>> UpdateReviewCoreAsync(
        string reviewIdentifier,
        string userIdentifier,
        UpdateReviewRequest request,
        IFormFileCollection? newImages,
        CancellationToken ctoken)
    {
        var reviewResult = await _reviewRepository.GetReviewByIdentifierAsync(reviewIdentifier, userIdentifier, ctoken);

        if (!reviewResult.IsSuccess)
            return Result.Fail<ReviewResponse>(ReviewNotFound());

        var currentImages = reviewResult.Value.ReviewImages ?? [];
        // keep-comment: an id that is not one of this review's images is skipped, so a resent edit whose removals already went through still saves
        var removedIdentifiers = currentImages
            .Select(image => image.Identifier)
            .Intersect(request.RemovedImageIdentifiers ?? [])
            .ToHashSet();

        var imageCountAfterEdit = currentImages.Count - removedIdentifiers.Count + (newImages?.Count ?? 0);

        if (imageCountAfterEdit > ReviewLimits.Images)
            return Result.Fail<ReviewResponse>(TooManyImages());

        var uploadedUrls = new List<string>();
        var logContext = $"ReviewIdentifier: {reviewIdentifier}, UserIdentifier: {userIdentifier}";
        RepositoryResult<UpdatedReview> updateResult;

        try
        {
            if (!await MediaFiles.UploadAsync(_mediaUploadService, newImages, "reviews", uploadedUrls))
            {
                await RollBackUploadsAsync(uploadedUrls, logContext);
                return Result.Fail<ReviewResponse>(new Message(500, "Something went wrong, could not update review. Try again later."));
            }

            var update = new ReviewUpdate(
                reviewResult.Value.Id,
                NormaliseText(request.TrailReview),
                request.Rating,
                removedIdentifiers,
                uploadedUrls,
                ReviewLimits.Images,
                DateTime.UtcNow);

            updateResult = await _reviewRepository.UpdateReviewAsync(update, ctoken);
        }
        catch
        {
            await RollBackUploadsAsync(uploadedUrls, logContext);
            throw;
        }

        if (!updateResult.IsSuccess)
        {
            await RollBackUploadsAsync(uploadedUrls, logContext);
            return Result.Fail<ReviewResponse>(
                updateResult.Status == RepositoryResultStatus.Conflict ? TooManyImages() : ReviewNotFound());
        }

        await MediaFiles.DeleteAsync(_webDavService, _logger, updateResult.Value.RemovedImageUrls, logContext);

        return Result.Ok(_reviewResponseFactory.Create(updateResult.Value.Review));
    }

    // Counts the change once: as cancelled when the caller hung up, as an error when it throws anything else.
    private async Task<TResult> RecordChangeAsync<TResult>(string operation, Func<Task<TResult>> change, CancellationToken ctoken)
        where TResult : Result
    {
        var outcome = MetricTags.Values.OutcomeError;

        try
        {
            var result = await change();
            outcome = MetricOutcome.From(result);
            return result;
        }
        catch (OperationCanceledException) when (ctoken.IsCancellationRequested)
        {
            outcome = MetricTags.Values.OutcomeCancelled;
            throw;
        }
        finally
        {
            _metrics.RecordReviewChange(operation, outcome);
        }
    }

    private Task RollBackUploadsAsync(IEnumerable<string> uploadedUrls, string logContext)
    {
        return MediaFiles.DeleteAsync(_webDavService, _logger, uploadedUrls, $"Rollback of a review that was not saved. {logContext}");
    }

    private static string? NormaliseText(string? text)
    {
        return string.IsNullOrWhiteSpace(text) ? null : text.Trim();
    }

    private static Message ReviewNotFound()
    {
        return new Message(404, "Review not found.");
    }

    private static Message TooManyImages()
    {
        return new Message(400, $"A review can have at most {ReviewLimits.Images} images.");
    }

    private static Message AlreadyReviewed()
    {
        return new Message(409, "User has already reviewed this trail.");
    }

    public async Task<Result> DeleteReviewAsync(string reviewIdentifier, string userIdentifier, CancellationToken ctoken)
    {
        return await RecordChangeAsync(
            MetricTags.Values.OperationRemove,
            () => DeleteReviewCoreAsync(reviewIdentifier, userIdentifier, ctoken),
            ctoken);
    }

    private async Task<Result> DeleteReviewCoreAsync(string reviewIdentifier, string userIdentifier, CancellationToken ctoken)
    {
        var reviewResult = await _reviewRepository.GetReviewByIdentifierAsync(reviewIdentifier, userIdentifier, ctoken);

        if (!reviewResult.IsSuccess)
            return Result.Fail(ReviewNotFound());

        var reviewImages = reviewResult.Value.ReviewImages?.Select(img => img.ImageUrl).ToList() ?? new List<string>();

        await _reviewRepository.DeleteReviewAsync(reviewResult.Value, ctoken);
        await MediaFiles.DeleteAsync(_webDavService, _logger, reviewImages, $"ReviewIdentifier: {reviewIdentifier}, UserIdentifier: {userIdentifier}");

        return Result.Ok();
    }

    public async Task<Result<bool>> HasUserReviewedTrailAsync(string userIdentifier, string trailIdentifier, CancellationToken ctoken)
    {
        var userResult = await _userRepository.ResolveUserIdAsync(userIdentifier, ctoken, "User not found.");

        if (userResult.Message is not null)
            return Result.Fail<bool>(userResult.Message);

        var trailResult = await _trailService.GetTrailIdByIdentifierAsync(trailIdentifier, ctoken);

        if (trailResult.Message is not null)
            return Result.Fail<bool>(trailResult.Message);

        return Result.Ok(await _reviewRepository.HasUserReviewedTrailAsync(trailResult.Value, userResult.Value, ctoken));
    }
}
