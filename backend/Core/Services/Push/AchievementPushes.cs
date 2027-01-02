// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

namespace Core.Services.Push;

public static class AchievementPushes
{
    // keep-comment: trailIdentifier only for a single trail; without it the app opens the badges
    public static PushMessage NewTrails(int userId, IReadOnlyCollection<NewAreaTrail> newTrails)
    {
        var trails = newTrails.DistinctBy(t => t.TrailId).ToList();
        var areas = string.Join(", ", newTrails.Select(t => t.AreaName).Distinct());
        var data = new Dictionary<string, object> { ["type"] = PushTypes.NewTrail };

        if (trails is not [var trail])
        {
            return new PushMessage([userId], $"{trails.Count} nya leder i {areas}", "Det finns mer att gå där du har klarat alla leder.", data);
        }

        data["trailIdentifier"] = trail.TrailIdentifier;
        return new PushMessage([userId], $"Ny led i {areas}", $"{trail.TrailName} har tillkommit där du har klarat alla leder.", data);
    }
}
