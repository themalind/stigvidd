// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

namespace Core.Services.Achievements;

// keep-comment: every box that is filled or has a trail to fill it today
public sealed class AllBoxesCondition : IAchievementCondition
{
    public IReadOnlyList<OneHikeBoxCondition> Boxes { get; }

    public AllBoxesCondition(IReadOnlyList<OneHikeBoxCondition> boxes)
    {
        Boxes = boxes;
    }

    public AchievementProgress Progress(AchievementFacts facts)
    {
        var filled = Boxes.Count(box => box.Progress(facts).Reached);
        var left = Boxes.Count(box => !box.Progress(facts).Reached && box.IsReachable(facts));

        return new AchievementProgress(filled, filled + left);
    }

    public bool IsReachable(AchievementFacts facts)
    {
        return Boxes.Any(box => box.IsReachable(facts));
    }
}
