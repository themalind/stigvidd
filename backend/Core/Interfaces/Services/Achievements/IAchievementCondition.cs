// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

namespace Core.Interfaces.Services.Achievements;

// keep-comment: a building block with parameters that one or more badges share, such as "at least N km in total"
public interface IAchievementCondition
{
    AchievementProgress Progress(IReadOnlyCollection<AchievementHikeFact> hikes);
}
