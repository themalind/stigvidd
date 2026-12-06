<!--
SPDX-FileCopyrightText: 2026 The Stigvidd Authors
SPDX-License-Identifier: AGPL-3.0-or-later
-->

# Trail coverage is measured on trail pieces, not by buffering GPS tracks

Decided 2026-12-06 for "Gå leden" progress, in
[TrailCoverage](../../backend/Core/Services/Achievements/TrailCoverage.cs).

## How it measures

- The trail (projected to metres, dissolved so an out-and-back stretch counts once) is cut once into 5 m pieces.
- A piece is covered when a counted step of the hike passes within `TrailProgress:ToleranceMetres` (25) of its
  middle, found with NTS `IndexedFacetDistance`. A piece whose nearest hike point is a run's **end** lies past where
  the walk stopped and does not count: the "flat end cap" without a buffer.
- Only a raw walk may cover a piece it ends inside (end within half a piece of the middle). Stored stretches end
  exactly on a piece bound, so for them that allowance is a floating-point coin flip on the next piece, and every
  merge grew a stretch by one piece (measured: 30.42 % → 30.54 % over 20 merges of the same stretches).
  `MergingTheSameStretchesAgain_DoesNotGrowThem` pins it.
- `TrailProgress.Covered` stores the covered **trail** stretches, not the hike's points. Merging two hikes and
  measuring against a redrawn trail use the same piece rule, so a redrawn line is measured against its new shape.
- `CoveragePercent` is used as is while `TrailFingerprint` matches the trail's current line, and measured again
  once the trail is redrawn (`TrailProgressService.PercentOf`).
- Only steps the cheat check kept count (`WalkedDistance.CountedSteps`); a hike without times leaves out only steps
  over `JumpMetres`.

## Why not buffers

The first version buffered the hike (and later the merged hikes) by 25 m and intersected it with the trail. On the
real 4.3 km Toarp Dalsjön loop (test data, CC0 from Borås) with 8 m GPS scatter that cost **144 ms** to buffer one
hike and **~730 ms** to buffer two merged hikes, whose lines cross each other hundreds of times. The piece version is
**~42 ms per hike** including two percentages and a merge, under the 50 ms target.

## What the numbers on the real loop are

- A whole lap with scatter: ≥ 98 %. Half a lap: ~50 %. A short cut skipping 8 %: still ≥ 90 % (completes).
- A parallel path **outside** the loop at 30–60 m: under 5 %. **Inside** the loop: up to ~11 % at 30 m and ~4 % at
  60 m, because the bends bring it within 25 m. So a parallel path never comes near completing, but it is not 0.
- A shifted copy of the loop 1.1 km north still crosses the loop; an "off the trail" test needs to be far away.
