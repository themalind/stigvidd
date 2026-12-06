<!--
SPDX-FileCopyrightText: 2026 The Stigvidd Authors
SPDX-License-Identifier: AGPL-3.0-or-later
-->

# Per-point hike times are stored, so the anti-cheat can be re-run; an anonymized copy has none

Decided 2026-12-05 for achievements. Two options were weighed for the per-point times the app sends
when a hike is saved (`time` and `segment` on each point of `CreateHikeRequest.Coordinates`):

- **A, store them** (chosen): `HikeTrackTimes` keeps `StartedAt`, `UtcOffsetMinutes`, seconds from
  the start per point and the index where each segment starts. Around 4 kB per 1 000 points.
- **B, store only the result** (rejected): the counted km and segment bounds, no times. Simpler, but
  nothing can be recomputed. The speed cap (25 km/h over a sliding window) and the gap rules are
  guesses until they meet real hikes, so a wrong limit would be frozen into every hike saved under it.

Consequences that the code does not explain on its own:

- Times are the walker's, not the route's. When the owner deletes a **shared** hike, or deletes their
  account, the hike stays with its recipients but its `HikeTrackTimes` row is deleted
  ([HikeRepository](../../backend/Core/Repositories/Hikes/HikeRepository.cs) `DeleteHikeAsync`,
  [AccountDeletionRepository](../../backend/Core/Repositories/Account/AccountDeletionRepository.cs)).
- The anonymized copy (`DataAnonymizer`) empties the table, and clears `HikeMetrics.StartedAt` and
  `UtcOffsetMinutes` (keeping `CountedKm`): a route plus times says when a person was where. So staging has **no** production times to tune the speed cap against; tune it on hikes
  recorded on staging, or on a non-anonymized copy handled as production data.
- `HikeTrackTimesParser` never rejects a save. Times it cannot trust (missing on one point, going
  backwards, fractional milliseconds, a falling segment) are dropped, and the hike is saved as one
  without times, like a hike from an app version that sends none.

Also decided the same day: every hike gets a `HikeMetrics` row, achievements on or not, so hikes
walked before a user turns achievements on still have a start time.
