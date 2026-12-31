<!--
SPDX-FileCopyrightText: 2026 The Stigvidd Authors
SPDX-License-Identifier: AGPL-3.0-or-later
-->

# A duplicate hike is found by overlapping time, not by a similar route

Decided 2026-12-05 for achievements, in
[HikeCountingRules](../../backend/Core/Services/Hikes/HikeCountingRules.cs). A duplicate is saved as usual
but gets `HikeMetrics.CountedKm` 0; nothing tells the user.

## Duplicates

- **Same user, timed hikes overlapping by at least half of the shorter one** (`DuplicateOverlapShare` 0.5).
  One person cannot walk two hikes at once, so this finds the same walk sent from the phone and from a watch,
  whose points differ. The times are compared as recorded, so two devices whose clocks differ by more than about
  half the walk are not found.
- **On different days the overlap must be half of the longer hike.** That finds a walk around midnight, but not a
  walk inside a watch recording left running since an earlier day, which must count. A walk on the day the recording
  started still counts as the same.
- **Same user, identical path** (`GeometryFingerprint` stored as `HikeMetrics.PathFingerprint`). This only
  catches a resend of the same points, typically an old app without times; GPS never gives the same points twice.
- **Rejected: a similar route or start.** Walking the same round twice a day is normal and must count twice.
  Two friends walking together are two users, so both count.
- A small overlap (a recording stopped ten minutes late, then a new one) still counts.

## Daily cap

- `DailyCapKm` 100 per user and `HikeMetrics.LocalDate` (the walker's day by `UtcOffsetMinutes`; a
  hike that starts after it was saved comes from a phone whose clock is ahead, and its day is corrected by as much; the
  UTC day of saving for a hike without times). The highest daily badge is a marathon, 42.2 km, so only farming meets it.
- Summed over the user's existing `HikeMetrics` rows, not a `UserActionLog` ledger: a deleted hike takes its km
  with it, so deleting and saving again gains nothing.
- Two saves at the same moment can both pass the cap; accepted, since the badges are private.
- If the earlier hikes cannot be read, the save still succeeds and counts as calculated (`HikeService` logs it).

The limits are `HikeMetricsLimits` (section `HikeMetrics`); none is measured against real hikes yet, because
hikes only carry times once the app sends them.
