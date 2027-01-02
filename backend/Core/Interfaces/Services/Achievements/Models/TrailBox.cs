// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Infrastructure.Enums;

namespace Core.Interfaces.Services.Achievements.Models;

// keep-comment: one box in the grid of length and difficulty; from FromKm up to but not including BelowKm, which is null for no upper limit
public record TrailBox(Classification Classification, decimal FromKm, decimal? BelowKm)
{
    public bool Holds(decimal lengthKm, Classification classification)
    {
        return classification == Classification && lengthKm >= FromKm && (BelowKm is null || lengthKm < BelowKm);
    }
}
