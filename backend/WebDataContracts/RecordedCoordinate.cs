// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

namespace WebDataContracts;

// keep-comment: one point of a recorded hike; Time (epoch ms) and Segment are numbers, not integers, so a malformed value is ignored instead of failing the parse
public record RecordedCoordinate(
    double Longitude,
    double Latitude,
    double? Time = null,
    double? Segment = null);
