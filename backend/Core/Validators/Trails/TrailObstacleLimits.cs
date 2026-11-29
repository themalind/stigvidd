// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

namespace Core.Validators.Trails;

public static class TrailObstacleLimits
{
    public const int DescriptionMin = 15;
    public const int DescriptionMax = 500;
    // keep-comment: must match MAX_OBSTACLE_IMAGES in the app
    public const int Images = 3;

    public static readonly string DescriptionMessage = $"Description must be between {DescriptionMin} and {DescriptionMax} characters.";

    // keep-comment: measured trimmed, since the service stores the trimmed text
    public static bool FitsDescription(string? description)
    {
        var length = description?.Trim().Length ?? 0;
        return length >= DescriptionMin && length <= DescriptionMax;
    }
}
