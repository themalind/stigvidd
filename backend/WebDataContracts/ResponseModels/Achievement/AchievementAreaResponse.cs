// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

namespace WebDataContracts.ResponseModels.Achievement;

public class AchievementAreaResponse
{
    public required string Name { get; set; }
    public required List<AchievementTrailResponse> Trails { get; set; }
}
