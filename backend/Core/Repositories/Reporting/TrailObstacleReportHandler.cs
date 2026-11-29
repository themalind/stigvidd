// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Infrastructure.Data;
using Infrastructure.Enums;
using Microsoft.EntityFrameworkCore;

namespace Core.Repositories.Reporting;

public class TrailObstacleReportHandler : IReportableContentHandler
{
    public ReportedContentType ContentType { get; } = ReportedContentType.TrailObstacle;

    public string MetricTag { get; } = Core.Telemetry.MetricTags.Values.ContentTypeTrailObstacle;

    public AuthorDeletionOutcome WhenAuthorDeletesAccount { get; } = AuthorDeletionOutcome.Restore;

    public async Task<ReportableContent?> FindAsync(StigViddDbContext context, string contentIdentifier, int reporterUserId, CancellationToken ctoken)
    {
        var content = await context.TrailObstacles
            .IgnoreQueryFilters(["Moderation"])
            .AsNoTracking()
            .Where(to => to.Identifier == contentIdentifier)
            .Select(to => new ReportableContent(
                to.Id, to.Identifier, to.UserId, to.User != null ? to.User.NickName : null,
                to.TrailId, to.Trail != null ? to.Trail.Identifier : null, to.Description, to.ModerationState))
            .FirstOrDefaultAsync(ctoken);

        if (content is null)
            return null;

        var imageUrls = await context.TrailObstacleImages
            .Where(i => i.TrailObstacleId == content.ContentId)
            .OrderBy(i => i.Id)
            .Select(i => i.ImageUrl)
            .ToListAsync(ctoken);

        return content with { ImageUrls = imageUrls };
    }

    public async Task<bool> SetModerationStateAsync(StigViddDbContext context, int contentId, ModerationState state, CancellationToken ctoken)
    {
        var obstacle = await context.TrailObstacles
            .IgnoreQueryFilters(["Moderation"])
            .FirstOrDefaultAsync(o => o.Id == contentId, ctoken);

        if (obstacle is null)
            return false;

        obstacle.ModerationState = state;
        return true;
    }

    public async Task<bool> DeleteAsync(StigViddDbContext context, int contentId, ContentDeletionEffects effects, CancellationToken ctoken)
    {
        var obstacle = await context.TrailObstacles
            .IgnoreQueryFilters(["Moderation"])
            .Include(o => o.SolvedVotes)
            .Include(o => o.Images)
            .FirstOrDefaultAsync(o => o.Id == contentId, ctoken);

        if (obstacle is null)
            return false;

        effects.ImageUrls.AddRange(obstacle.Images.Select(i => i.ImageUrl));
        context.TrailObstacleSolvedVotes.RemoveRange(obstacle.SolvedVotes);
        context.TrailObstacles.Remove(obstacle);
        return true;
    }

    public async Task<HashSet<int>> ExistingIdsAsync(StigViddDbContext context, IReadOnlyCollection<int> contentIds, CancellationToken ctoken)
    {
        return await context.TrailObstacles
            .IgnoreQueryFilters(["Moderation"])
            .Where(o => contentIds.Contains(o.Id))
            .Select(o => o.Id)
            .ToHashSetAsync(ctoken);
    }
}
