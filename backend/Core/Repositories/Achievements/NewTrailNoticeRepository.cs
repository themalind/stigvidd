// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Infrastructure.Data;
using Infrastructure.Data.Entities;
using Microsoft.EntityFrameworkCore;

namespace Core.Repositories.Achievements;

public class NewTrailNoticeRepository : INewTrailNoticeRepository
{
    private readonly IDbContextFactory<StigViddDbContext> _contextFactory;

    public NewTrailNoticeRepository(IDbContextFactory<StigViddDbContext> contextFactory)
    {
        _contextFactory = contextFactory;
    }

    public async Task<IReadOnlyList<NewAreaTrail>> GetUntoldAsync(DateTime quietSince, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        var untold =
            from badge in context.UserAchievements
            where context.UserAchievementSettings.Any(s => s.UserId == badge.UserId && s.Enabled)
                && !context.NewTrailNotices.Any(n => n.UserId == badge.UserId && n.SentAt > quietSince)
            from area in context.CityAreas
            where badge.Key == AchievementCatalog.AreaKeyPrefix + area.Id.ToString()
            from trail in area.Trails!
            where trail.IsVerified && trail.GeoPath != null
                && !context.CompletedTrails.Any(c => c.UserId == badge.UserId && c.TrailId == trail.Id)
                && !context.NewTrailNotices.Any(n => n.UserId == badge.UserId && n.TrailId == trail.Id)
            orderby badge.UserId, area.Name, area.Id, trail.Name, trail.Id
            select new NewAreaTrail(badge.UserId, area.Name, trail.Id, trail.Identifier, trail.Name);

        return await untold.ToListAsync(ctoken);
    }

    public async Task<bool> AddAsync(int userId, IReadOnlyCollection<int> trailIds, DateTime sentAt, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);
        await using var transaction = await context.Database.BeginTransactionAsync(ctoken);

        if (!await AchievementData.LockEnabledAsync(context, userId, ctoken))
        {
            return false;
        }

        context.NewTrailNotices.AddRange(trailIds.Select(id => new NewTrailNotice { UserId = userId, TrailId = id, SentAt = sentAt }));
        await context.SaveChangesAsync(ctoken);
        await transaction.CommitAsync(ctoken);

        return true;
    }
}
