// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

namespace WebDataContracts.ResponseModels.Achievement;

public class AchievementsResponse
{
    public required List<AchievementResponse> Achievements { get; set; }

    // keep-comment: the counted km of every saved hike; 0 while achievements are off
    public required decimal TotalKm { get; set; }

    // keep-comment: oldest first, by the walker's own date; a month without counted km is left out
    public required List<MonthKmResponse> KmPerMonth { get; set; }
}
