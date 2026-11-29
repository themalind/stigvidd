// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

namespace WebDataContracts.RequestModels.TrailObstacle;

public class UpdateTrailObstacleRequest
{
    public string? Description { get; set; }
    public required string IssueType { get; set; }
    public List<string>? RemovedImageIdentifiers { get; set; }
}
