// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

namespace WebDataContracts.ResponseModels.Achievement;

public class AchievementProgressResponse
{
    public required decimal Current { get; set; }
    public required decimal Target { get; set; }
}
