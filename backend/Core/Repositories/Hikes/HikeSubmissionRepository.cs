// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Infrastructure.Data;
using Infrastructure.Data.Configurations;
using Infrastructure.Data.Entities;
using Infrastructure.Enums;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using NetTopologySuite.Geometries;
using System.Linq.Expressions;

namespace Core.Repositories.Hikes;

public class HikeSubmissionRepository : RepositoryBase, IHikeSubmissionRepository
{
    public HikeSubmissionRepository(IDbContextFactory<StigViddDbContext> context, ILogger<HikeSubmissionRepository> logger)
        : base(context, logger)
    {
    }

    public Task<RepositoryResult<HikeSubmission>> AddAsync(HikeSubmission submission, CancellationToken ctoken)
    {
        return QueryAsync(async context =>
        {
            context.HikeSubmissions.Add(submission);

            try
            {
                await context.SaveChangesAsync(ctoken);
            }
            catch (DbUpdateException) when (submission.SourceHikeId is not null)
            {
                if (await HasPendingAsync(context, submission.SourceHikeId, ctoken))
                    return RepositoryResult<HikeSubmission>.Conflict();

                throw;
            }

            return RepositoryResult<HikeSubmission>.Success(submission);
        }, ctoken);
    }

    public Task<RepositoryResult<bool>> HasPendingForHikeAsync(int hikeId, CancellationToken ctoken)
    {
        return QueryAsync(async context =>
        {
            return RepositoryResult<bool>.Success(await HasPendingAsync(context, hikeId, ctoken));
        }, ctoken);
    }

    public Task<RepositoryResult<bool>> HasPublishedForHikeAsync(int hikeId, CancellationToken ctoken)
    {
        return QueryAsync(async context =>
        {
            return RepositoryResult<bool>.Success(await context.HikeSubmissions
                .AnyAsync(s => s.SourceHikeId == hikeId && s.Status == HikeSubmissionStatus.Approved && s.PublishedTrailId != null, ctoken));
        }, ctoken);
    }

    public Task<RepositoryResult<int>> CountPendingByUserAsync(int userId, CancellationToken ctoken)
    {
        return QueryAsync(async context =>
        {
            return RepositoryResult<int>.Success(await context.HikeSubmissions
                .CountAsync(s => s.UserId == userId && s.Status == HikeSubmissionStatus.Pending, ctoken));
        }, ctoken);
    }

    private static Task<bool> HasPendingAsync(StigViddDbContext context, int? hikeId, CancellationToken ctoken)
    {
        return context.HikeSubmissions
            .AnyAsync(s => s.SourceHikeId == hikeId && s.Status == HikeSubmissionStatus.Pending, ctoken);
    }

    public Task<RepositoryResult<int>> GetConsentTextIdAsync(string version, string locale, CancellationToken ctoken)
    {
        return QueryAsync(async context =>
        {
            var id = await context.ConsentTexts
                .Where(c => c.Kind == ConsentTextConfiguration.HikeTransfer && c.Version == version && c.Locale == locale)
                .Select(c => (int?)c.Id)
                .FirstOrDefaultAsync(ctoken);

            return id is int found ? RepositoryResult<int>.Success(found) : RepositoryResult<int>.NotFound();
        }, ctoken);
    }

    public Task<RepositoryResult<T>> GetByIdentifierAsync<T>(string identifier, Expression<Func<HikeSubmission, T>> selector, CancellationToken ctoken)
    {
        return QueryAsync(async context =>
        {
            var result = await context.HikeSubmissions.AsNoTracking()
                .Where(s => s.Identifier == identifier)
                .Select(selector)
                .FirstOrDefaultAsync(ctoken);

            return result is null
                ? RepositoryResult<T>.NotFound()
                : RepositoryResult<T>.Success(result);
        }, ctoken);
    }

    public Task<RepositoryResult<IReadOnlyCollection<T>>> GetByUserIdAsync<T>(int userId, Expression<Func<HikeSubmission, T>> selector, CancellationToken ctoken)
    {
        return QueryAsync(async context =>
        {
            var result = await context.HikeSubmissions.AsNoTracking()
                .Where(s => s.UserId == userId)
                .OrderByDescending(s => s.CreatedAt)
                .Select(selector)
                .ToListAsync(ctoken);

            return RepositoryResult<IReadOnlyCollection<T>>.Success(result);
        }, ctoken);
    }

    public Task<RepositoryResult<IReadOnlyCollection<T>>> GetByStatusAsync<T>(HikeSubmissionStatus? status, Expression<Func<HikeSubmission, T>> selector, CancellationToken ctoken)
    {
        return QueryAsync(async context =>
        {
            var query = context.HikeSubmissions.AsNoTracking();

            if (status.HasValue)
                query = query.Where(s => s.Status == status.Value);

            var result = await query
                .OrderByDescending(s => s.CreatedAt)
                .Select(selector)
                .ToListAsync(ctoken);

            return RepositoryResult<IReadOnlyCollection<T>>.Success(result);
        }, ctoken);
    }

    public Task<RepositoryResult> UpdateDetailsAsync(
        string identifier, string name, string description, int classification,
        string parking, string gettingThere, string publicTransport, string accessibilityInfo, string city,
        DateTime expectedLastUpdatedAt, CancellationToken ctoken)
    {
        return QueryAsync(async context =>
        {
            try
            {
                var submission = await context.HikeSubmissions
                    .Include($"{nameof(HikeSubmission.PublishedTrail)}.{nameof(Trail.VisitorInformation)}")
                    .FirstOrDefaultAsync(s => s.Identifier == identifier, ctoken);

                if (submission is null)
                    return RepositoryResult.NotFound();

                if (!IsEditable(submission))
                    return RepositoryResult.Conflict();

                // keep-comment: the form sends every field, so a save over a newer trail edit would silently undo it
                if ((submission.PublishedTrail?.LastUpdatedAt ?? submission.LastUpdatedAt) != expectedLastUpdatedAt)
                    return RepositoryResult.Conflict();

                submission.Name = name;
                submission.Description = description;
                submission.Classification = classification;
                submission.Parking = parking;
                submission.GettingThere = gettingThere;
                submission.PublicTransport = publicTransport;
                submission.AccessibilityInfo = accessibilityInfo;
                submission.City = city;
                submission.LastUpdatedAt = DateTime.UtcNow;

                if (submission.PublishedTrail is { } trail)
                {
                    trail.Name = name;
                    trail.Description = description;
                    trail.Classification = classification;
                    trail.AccessibilityInfo = accessibilityInfo;
                    trail.City = city;
                    trail.VisitorInformation ??= new VisitorInformation();
                    trail.VisitorInformation.Parking = parking;
                    trail.VisitorInformation.GettingThere = gettingThere;
                    trail.VisitorInformation.PublicTransport = publicTransport;
                    trail.LastUpdatedAt = DateTime.UtcNow;
                }

                await context.SaveChangesAsync(ctoken);

                return RepositoryResult.Success();
            }
            catch (DbUpdateConcurrencyException)
            {
                return RepositoryResult.Conflict();
            }
        }, ctoken);
    }

    public Task<RepositoryResult> UpdateGeometryAsync(string identifier, LineString path, decimal lengthKm, double longestGapMetres, CancellationToken ctoken)
    {
        return QueryAsync(async context =>
        {
            try
            {
                var submission = await context.HikeSubmissions
                    .Include(s => s.PublishedTrail)
                    .FirstOrDefaultAsync(s => s.Identifier == identifier, ctoken);

                if (submission is null)
                    return RepositoryResult.NotFound();

                if (!IsEditable(submission))
                    return RepositoryResult.Conflict();

                submission.GeoPath = path;
                submission.TrailLength = lengthKm;
                submission.LongestGapMetres = longestGapMetres;
                submission.LastUpdatedAt = DateTime.UtcNow;

                if (submission.PublishedTrail is { } trail)
                {
                    trail.GeoPath = path.Copy() as LineString ?? path;
                    trail.TrailLength = lengthKm;
                    trail.LastUpdatedAt = DateTime.UtcNow;
                }

                await context.SaveChangesAsync(ctoken);

                return RepositoryResult.Success();
            }
            catch (DbUpdateConcurrencyException)
            {
                return RepositoryResult.Conflict();
            }
        }, ctoken);
    }

    // keep-comment: an approved submission stays editable while its trail exists, and edits reach the trail too
    private static bool IsEditable(HikeSubmission submission)
    {
        return submission.Status == HikeSubmissionStatus.Pending
          || (submission.Status == HikeSubmissionStatus.Approved && submission.PublishedTrail is not null);
    }

    public Task<RepositoryResult<string>> DeleteImageAsync(string identifier, string imageIdentifier, CancellationToken ctoken)
    {
        return QueryAsync(async context =>
        {
            var image = await context.HikeSubmissionImages
                .Where(i => i.Identifier == imageIdentifier && i.HikeSubmission != null && i.HikeSubmission.Identifier == identifier)
                .FirstOrDefaultAsync(ctoken);

            if (image is null)
                return RepositoryResult<string>.NotFound();

            context.HikeSubmissionImages.Remove(image);
            await context.SaveChangesAsync(ctoken);

            return RepositoryResult<string>.Success(image.ImageUrl);
        }, ctoken);
    }

    public Task<RepositoryResult<IReadOnlyCollection<string>>> RejectAsync(string identifier, string reason, string decidedBy, CancellationToken ctoken)
    {
        return QueryAsync(async context =>
        {
            try
            {
                var submission = await context.HikeSubmissions
                    .Include(s => s.Images)
                    .FirstOrDefaultAsync(s => s.Identifier == identifier, ctoken);

                if (submission is null)
                    return RepositoryResult<IReadOnlyCollection<string>>.NotFound();

                if (submission.Status != HikeSubmissionStatus.Pending)
                    return RepositoryResult<IReadOnlyCollection<string>>.Conflict();

                var urls = submission.Images.Select(i => i.ImageUrl).ToList();

                context.HikeSubmissionImages.RemoveRange(submission.Images);
                ClearContent(submission);
                submission.Status = HikeSubmissionStatus.Rejected;
                submission.RejectionReason = reason;
                submission.DecidedBy = decidedBy;
                submission.DecidedAt = DateTime.UtcNow;
                submission.LastUpdatedAt = DateTime.UtcNow;

                await context.SaveChangesAsync(ctoken);

                return RepositoryResult<IReadOnlyCollection<string>>.Success(urls);
            }
            catch (DbUpdateConcurrencyException)
            {
                return RepositoryResult<IReadOnlyCollection<string>>.Conflict();
            }
        }, ctoken);
    }

    // keep-comment: the name stays so the submitter can see which walk the rejection reason is about
    private static void ClearContent(HikeSubmission submission)
    {
        submission.GeoPath = null;
        submission.OriginalGeoPath = null;
        submission.Description = string.Empty;
        submission.Parking = string.Empty;
        submission.GettingThere = string.Empty;
        submission.PublicTransport = string.Empty;
        submission.AccessibilityInfo = string.Empty;
        submission.City = string.Empty;
        submission.LongestGapMetres = 0;
    }

    public Task<RepositoryResult<ApprovedSubmission>> ApproveAsync(string identifier, string decidedBy, IReadOnlyCollection<string> placeholderImagePaths, CancellationToken ctoken)
    {
        return QueryAsync(async context =>
        {
            try
            {
                var submission = await context.HikeSubmissions
                    .Include(s => s.Images)
                    .ThenInclude(i => i.SourceHikeImage)
                    .FirstOrDefaultAsync(s => s.Identifier == identifier, ctoken);

                if (submission is null)
                    return RepositoryResult<ApprovedSubmission>.NotFound();

                if (submission.Status != HikeSubmissionStatus.Pending)
                    return RepositoryResult<ApprovedSubmission>.Conflict();

                var publishable = submission.Images.Where(IsPublishable).ToList();
                var discarded = submission.Images.Except(publishable).Select(i => i.ImageUrl).ToList();

                var images = publishable.Count != 0
                    ? publishable
                        .OrderBy(i => i.SortOrder)
                        .Select(i => new TrailImage
                        {
                            ImageUrl = i.ImageUrl,
                            Width = i.Width,
                            Height = i.Height,
                            SizeBytes = i.SizeBytes,
                            SortOrder = i.SortOrder,
                        })
                        .ToList()
                    : placeholderImagePaths
                        .Select((path, index) => new TrailImage { ImageUrl = path, SortOrder = index })
                        .ToList();

                var trail = new Trail
                {
                    Name = submission.Name,
                    TrailLength = submission.TrailLength,
                    Classification = submission.Classification,
                    Description = submission.Description,
                    AccessibilityInfo = submission.AccessibilityInfo,
                    City = submission.City,
                    GeoPath = submission.GeoPath,
                    CreatedBy = decidedBy,
                    IsVerified = true,
                    VisitorInformation = new VisitorInformation
                    {
                        Parking = submission.Parking,
                        GettingThere = submission.GettingThere,
                        PublicTransport = submission.PublicTransport,
                    },
                    TrailImages = images,
                    Contribution = new TrailContribution
                    {
                        SubmittedByUserId = submission.UserId,
                        ShowSubmitterName = submission.ShowSubmitterName,
                        PublishedAt = DateTime.UtcNow,
                        TransferAcceptedAt = submission.TransferAcceptedAt,
                        ConsentTextId = submission.ConsentTextId,
                    },
                };

                // keep-comment: the files now belong to the trail's images, so the submission's rows go without their files
                context.HikeSubmissionImages.RemoveRange(submission.Images);
                context.Trails.Add(trail);

                submission.Status = HikeSubmissionStatus.Approved;
                submission.DecidedBy = decidedBy;
                submission.DecidedAt = DateTime.UtcNow;
                submission.LastUpdatedAt = DateTime.UtcNow;
                submission.PublishedTrail = trail;

                await context.SaveChangesAsync(ctoken);

                return RepositoryResult<ApprovedSubmission>.Success(new ApprovedSubmission(trail.Identifier, discarded));
            }
            catch (DbUpdateConcurrencyException)
            {
                return RepositoryResult<ApprovedSubmission>.Conflict();
            }
        }, ctoken);
    }

    // keep-comment: a copy whose hike photo was deleted stays; one whose hike photo was hidden by moderation does not
    public static readonly Expression<Func<HikeSubmissionImage, bool>> IsPublishableExpression =
        i => i.SourceHikeImage == null || i.SourceHikeImage.ModerationState == ModerationState.Visible;

    private static readonly Func<HikeSubmissionImage, bool> IsPublishable = IsPublishableExpression.Compile();

    public Task<RepositoryResult<IReadOnlyCollection<string>>> WithdrawAsync(string identifier, int userId, CancellationToken ctoken)
    {
        return QueryAsync(async context =>
        {
            try
            {
                var submission = await context.HikeSubmissions
                    .Include(s => s.Images)
                    .FirstOrDefaultAsync(s => s.Identifier == identifier && s.UserId == userId, ctoken);

                if (submission is null)
                    return RepositoryResult<IReadOnlyCollection<string>>.NotFound();

                if (submission.Status == HikeSubmissionStatus.Approved)
                    return RepositoryResult<IReadOnlyCollection<string>>.Conflict();

                var urls = submission.Images.Select(i => i.ImageUrl).ToList();

                context.HikeSubmissions.Remove(submission);
                await context.SaveChangesAsync(ctoken);

                return RepositoryResult<IReadOnlyCollection<string>>.Success(urls);
            }
            catch (DbUpdateConcurrencyException)
            {
                return RepositoryResult<IReadOnlyCollection<string>>.Conflict();
            }
        }, ctoken);
    }

    // keep-comment: every trail plus the other pending submissions, leaving out this submission and the trail it published
    public Task<RepositoryResult<IReadOnlyCollection<RoutePath>>> GetComparableRoutesAsync(string exceptSubmissionIdentifier, CancellationToken ctoken)
    {
        return QueryAsync(async context =>
        {
            var ownTrailId = await context.HikeSubmissions
                .Where(s => s.Identifier == exceptSubmissionIdentifier)
                .Select(s => s.PublishedTrailId)
                .FirstOrDefaultAsync(ctoken);

            var trails = await context.Trails
                .Where(t => t.GeoPath != null && t.Id != ownTrailId)
                .Select(t => new { t.Identifier, t.Name, IsContribution = t.Contribution != null, t.GeoPath })
                .ToListAsync(ctoken);

            var submissions = await context.HikeSubmissions
                .Where(s => s.Status == HikeSubmissionStatus.Pending && s.GeoPath != null && s.Identifier != exceptSubmissionIdentifier)
                .Select(s => new { s.Identifier, s.Name, s.GeoPath })
                .ToListAsync(ctoken);

            IReadOnlyCollection<RoutePath> routes =
            [
                .. trails
                    .Select(t => t.GeoPath is { } path
                        ? new RoutePath(t.Identifier, t.Name, t.IsContribution ? RouteKind.Contribution : RouteKind.Trail, path)
                        : null)
                    .OfType<RoutePath>(),
                .. submissions
                    .Select(s => s.GeoPath is { } path ? new RoutePath(s.Identifier, s.Name, RouteKind.Submission, path) : null)
                    .OfType<RoutePath>(),
            ];

            return RepositoryResult<IReadOnlyCollection<RoutePath>>.Success(routes);
        }, ctoken);
    }
}
