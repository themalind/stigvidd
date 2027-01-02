// SPDX-FileCopyrightText: 2027 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using NetTopologySuite.Geometries;

namespace Core.Interfaces.Repositories.Achievements.Models;

// keep-comment: Covered is what each walk of the shared hike covered since the user last completed it
public record SharedWalkLap(IReadOnlyList<MultiLineString> Covered, int TimesCompleted, bool HikeAlreadyCounted);
