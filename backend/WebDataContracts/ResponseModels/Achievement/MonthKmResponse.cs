// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

namespace WebDataContracts.ResponseModels.Achievement;

public class MonthKmResponse
{
    public required int Year { get; set; }

    // keep-comment: 1 to 12
    public required int Month { get; set; }
    public required decimal Km { get; set; }
}
