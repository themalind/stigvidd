// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

namespace Core.Interfaces.Repositories.Achievements.Models;

// keep-comment: a trail in two areas the user completed comes once for each area
public sealed record NewAreaTrail(int UserId, string AreaName, int TrailId, string TrailIdentifier, string TrailName);
