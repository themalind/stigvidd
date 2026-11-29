// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

namespace WebDataContracts.ResponseModels.TrailObstacle;

public class TrailObstacleResponse
{
    public required string Identifier { get; set; }
    // Null once the reporter has deleted their account.
    public string? UserIdentifier { get; set; }
    public required string Description { get; set; }
    public required string IssueType { get; set; }
    public decimal? IncidentLongitude { get; set; }
    public decimal? IncidentLatitude { get; set; }
    public DateTime CreatedAt { get; set; }
    public List<TrailObstacleSolvedVoteResponse>? SolvedVotes { get; set; }
    public int SolvedVoteCount { get; set; }
    public required List<TrailObstacleImageResponse> Images { get; set; }

    public static TrailObstacleResponse Create(
        string identifier,
        string? userIdentifier,
        string description,
        string issueType,
        decimal? incidentLongitude,
        decimal? incidentLatitude,
        DateTime createdAt,
        List<TrailObstacleSolvedVoteResponse> solvedVotes,
        int solvedVoteCount,
        List<TrailObstacleImageResponse> images)
    {
        return new TrailObstacleResponse
        {
            Identifier = identifier,
            UserIdentifier = userIdentifier,
            Description = description,
            IssueType = issueType,
            IncidentLongitude = incidentLongitude,
            IncidentLatitude = incidentLatitude,
            CreatedAt = createdAt,
            SolvedVotes = solvedVotes?.ToList(),
            SolvedVoteCount = solvedVoteCount,
            Images = images,
        };
    }
}
