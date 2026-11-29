// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Infrastructure.Enums;

namespace Core.Interfaces.Repositories.Trails.Models;

public record TrailObstacleUpdate(
    int ObstacleId,
    string Description,
    TrailIssueType IssueType,
    IReadOnlyCollection<string> RemovedImageIdentifiers,
    IReadOnlyCollection<string> AddedImageUrls,
    int MaxImages,
    DateTime UpdatedAt);
