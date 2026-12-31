// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

namespace Core.Services.Achievements;

// keep-comment: Inner counted only over hikes walked from Since on; a hike without times is dated by when it was saved
public sealed class SinceCondition : IAchievementCondition
{
    public IAchievementCondition Inner { get; }
    public DateTime Since { get; }

    public SinceCondition(IAchievementCondition inner, DateTime since)
    {
        Inner = inner;
        Since = since;
    }

    public AchievementProgress Progress(IReadOnlyCollection<AchievementHikeFact> hikes)
    {
        return Inner.Progress(hikes.Where(h => (HikeLocalTime.UtcStartOf(h) ?? h.SavedAt) >= Since).ToList());
    }
}
