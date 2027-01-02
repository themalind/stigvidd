// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

namespace WebDataContracts.ResponseModels.Achievement;

public class AchievementTrailResponse
{
    public required string Identifier { get; set; }
    public required string Name { get; set; }
    public required decimal LengthKm { get; set; }

    // keep-comment: counted towards the badge that lists the trail; for a box in the grid, that is walked in one hike
    public required bool Completed { get; set; }
}
