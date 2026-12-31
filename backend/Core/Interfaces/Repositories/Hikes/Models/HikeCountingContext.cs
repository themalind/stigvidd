// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

namespace Core.Interfaces.Repositories.Hikes.Models;

// keep-comment: the user's earlier hikes that decide how much of a new one counts; Others holds at least those of the same day
// keep-comment: and those overlapping it in time
public record HikeCountingContext(bool SamePathSaved, IReadOnlyList<CountedHike> Others);
