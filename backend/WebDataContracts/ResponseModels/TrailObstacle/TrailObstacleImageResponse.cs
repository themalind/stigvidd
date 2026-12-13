// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

namespace WebDataContracts.ResponseModels.TrailObstacle;

public class TrailObstacleImageResponse
{
    public required string Identifier { get; set; }
    public required string ImageUrl { get; set; }

    public static TrailObstacleImageResponse Create(string presentableUrl, string identifier, string imageUrl)
    {
        return new TrailObstacleImageResponse
        {
            Identifier = identifier,
            ImageUrl = $"{presentableUrl}{imageUrl}",
        };
    }
}
