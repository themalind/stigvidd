// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Infrastructure.Data.Entities;
using NetTopologySuite.Geometries;

namespace Core.Interfaces.Repositories.Hikes.Models;

// keep-comment: an own hike saved before HikeMetrics existed; GeoPath can be null, the deployed column was never made NOT NULL
public record UncountedHike(int HikeId, LineString? GeoPath, HikeTrackTimes? TrackTimes, decimal HikeLength, DateTime CreatedAt);
