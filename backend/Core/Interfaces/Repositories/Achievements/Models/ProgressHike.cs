// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Infrastructure.Data.Entities;
using NetTopologySuite.Geometries;

namespace Core.Interfaces.Repositories.Achievements.Models;

// keep-comment: CountedKm and LocalDate are null for a hike saved before HikeMetrics existed
public record ProgressHike(int Id, int? UserId, LineString? Path, HikeTrackTimes? Times, decimal? CountedKm, DateOnly? LocalDate);
