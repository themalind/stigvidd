// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

namespace WebDataContracts.ResponseModels.Achievement;

public class TrailProgressResponse
{
    // keep-comment: 0..100 of the current lap, against the trail's line as it is now
    public required decimal CoveragePercent { get; set; }
    public required int TimesCompleted { get; set; }

    // keep-comment: the covered stretches of the trail itself, each a line of at least two points
    public required List<List<Coordinate>> CoveredParts { get; set; }
}
