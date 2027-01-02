# Record Hike — Full Flow & Behavior

How the "record a hike" feature works end to end: the happy path, every state
transition, the platform-specific background engines, and the edge cases that are
deliberately handled. This is a behavioral reference, not an API doc — it explains
_why_ the code does what it does so future changes don't quietly undo a fix.

## Key files

| Concern                                       | File                                                           |
| --------------------------------------------- | -------------------------------------------------------------- |
| React hook orchestrating a recording session  | `src/services/use-location-tracking.ts`                        |
| Pure state machine + GPS filter + storage     | `src/services/location-task.ts`                                |
| iOS 18+ native background engine (JS wrapper) | `src/services/live-location.ts`                                |
| iOS 18+ native module (Swift)                 | `modules/expo-live-location/`                                  |
| Recording UI (map, timer, buttons)            | `src/components/hike/recorder/hike-recorder.tsx`               |
| Permission gate + screen chrome               | `src/app/(tabs)/(profile-stack)/user/create-hike.tsx`          |
| Start, pause, save buttons (shared)           | `src/components/hike/recorder/recording-controls.tsx`          |
| Start of a trail walk ("Gå leden")            | `src/hooks/trail/useStartTrailWalk.ts`                         |
| A trail walk's end                            | `src/utils/geo/trail-end.ts`, `src/services/trail-goal.ts`, `src/services/trail-end-notification.ts` |
| Pre-start info dialog                         | `src/components/hike/recorder/recording-info-dialog.tsx`       |
| Save form (name, trim, submit)                | `src/components/hike/recorder/save-hike-form.tsx`              |
| Saving, and what is fetched again after it    | `src/hooks/hike/useSaveHike.ts`                                |
| What is sent, a trail walk's included         | `src/components/hike/hike-request.ts`                          |
| Trim/duration recompute                       | `src/components/hike/trim-hike.ts`                             |

## Core data model

A recording is a **hike** made of one or more **segments**. Each press of Start
opens a new segment; each Pause closes it. This is what lets a hike survive breaks
without counting the rest-stop gap as distance or time.

```
ActiveHike {
  segments: Segment[]        // finalized (paused) segments
  totalDistance: number      // meters, accumulated across all segments
  totalTime: number          // ms, sum of completed segment spans
  trail?: WalkedTrail        // the trail walked with "Gå leden"
  trailEnd?: "reached" | "closed" | "passed"  // the walk stopped by itself at the trail's end; the user has closed the celebration; walked on
  autoSave?: "waiting" | "saved"  // a trail walk that stopped by itself: to be saved without a press; saved and kept for its celebration
  trailEndedAt?: number      // the time of the fix that stopped it, later than the last saved point when the walk was cut
  cutOff?: Segment           // what was recorded after the walk left the trail; not saved, put back if the user walks on
}

Segment {
  coordinates: LocationData[]  // accepted GPS fixes, in order
  distance: number             // meters within this segment
  startTime: number            // ms epoch, when Start was pressed
  endTime?: number             // ms epoch, set on finalize
}

LocationData { data: { latitude, longitude }, timeStamp }
```

The **single source of truth is an AsyncStorage record** (`@stigvidd_active_hike`),
not React state. The background engine writes to it; the UI polls and mirrors it.
This is what makes a recording survive the app being backgrounded, remounted, or
killed.

## The lifecycle: states and transitions

```
      ┌─────────┐  Start   ┌──────────┐  Pause   ┌─────────┐
      │  IDLE   │ ───────► │ TRACKING │ ───────► │ PAUSED  │
      │ no data │          │ segment  │          │ has data│
      └─────────┘          │  open    │ ◄─────── │         │
           ▲               └──────────┘  Resume  └─────────┘
           │                    │                  │    │
           │                    │ auto-finalize    │Save│ Discard
           │                    ▼ (stale/cap)      ▼    ▼
           └───────────────── PAUSED ────────► (persisted / wiped)
```

- **IDLE** — no segments and no open segment. The only button is **Start**.
- **TRACKING** — a segment is open, GPS is being recorded, the timer ticks. Buttons:
  **Pause**.
- **PAUSED** — has recorded data but nothing is being recorded now. Buttons:
  **Discard**, **Save**, **Resume**. A trail walk has save and resume in the row and discard as a red text below it.

`hasData = segments.length > 0 || currentSegment has coordinates` decides IDLE vs
PAUSED in the UI (`hike-recorder.tsx`).

### Start

1. The screen only mounts `HikeRecorder` after **foreground** ("When In Use")
   permission is granted (`create-hike.tsx`). Without it the screen shows
   `createHike.locationRequired` and there is no way to record.
2. First-ever start shows the **recording info dialog** (auto-stop rules and the trim hint)
   unless the user dismissed it with "don't show again". Dismissal is versioned
   (`RECORDING_INFO_VERSION`) so changing the rules re-surfaces it.
   "Gå leden" starts on the trail's follow screen instead of step 1, at once when opened from the trail page's button
   (the `start` param, `onAutoStart`): `useStartTrailWalk` asks for the permission,
   reads the position (at most 15 s) and goes on only within 500 m of the trail. Leaving the screen meanwhile
   cancels the start. Resume checks nothing.
3. `startTracking()`:
   - Re-requests foreground permission (hard requirement — aborts with an error snack
     if denied).
   - Requests **background** ("Always") permission. **A non-granted result does NOT
     block recording** — see [Background permission](#background-permission-always).
   - Opens a new `Segment { coordinates: [], distance: 0, startTime: now }`.
   - Persists `{ isTracking: true, currentSegment, hike }` atomically _before_
     starting the background source (so the source always finds valid state).
   - Starts the platform background source (native engine on iOS 18+, expo-location
     task otherwise).

### Pause (`stopTracking`)

- Drains any buffered native fixes into the segment first, then stops the background
  source.
- Finalizes the open segment atomically against the latest stored state:
  - If `distance >= MIN_SEGMENT_DISTANCE` (10 m): the segment is appended to
    `hike.segments`, and its recorded span is added to `totalTime`.
  - If shorter: the segment is **discarded as noise**, and the distance the background
    task already accumulated for it is **rolled back** from `totalDistance` (otherwise
    distance would stay stuck at a phantom value).
- State becomes PAUSED (`isTracking: false, currentSegment: null`).

### Resume

- Just `startTracking()` again — opens a _fresh_ segment. Existing segments are
  preserved, so distance/time accumulate. A fresh segment is also a fresh GPS anchor,
  which is what prevents a disjoint location from drawing a line across the map (see
  [Cold-launch recovery](#cold-launch-recovery-killed-mid-hike)).

### Discard (Reset)

- Confirmation dialog → `resetTracking()`: stops the source, discards buffered fixes,
  wipes the storage record, resets UI to the empty hike.

### Save

- Opens the save modal → `SaveHikeForm`. On success the tracking state is reset and
  the user is routed to **My Hikes**. See [Saving](#saving-a-hike).
- A trail walk saves at the first press, without the modal. See [Saving a trail walk](#saving-a-trail-walk).

## The GPS filter (`evaluatePoint`)

Every fix — from either background engine or the foreground watcher — passes through
the **same** pure `evaluatePoint(lastPoint, candidate, accuracy, context)` function, so the
recorded track and the drawn live line always agree on what counts. A fix is
**rejected** when:

| Rule                     | Threshold                                             | Why                                                                                                                 |
| ------------------------ | ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| Stale cached fix         | `trackStartedAt - timestamp > MAX_FIX_AGE` (15 s)     | Core Location answers a fresh subscription with its cached position, stamped before the recording began.            |
| Bad accuracy             | missing, `< 0`, or `> MAX_ACCURACY`                   | iOS reports negative accuracy when it can't determine one (unusable). iOS gate 40 m, Android 30 m.                  |
| Unconverged anchor       | first point, `accuracy > ANCHOR_ACCURACY` (20 m)      | Only inside `WARMUP_MS` (15 s) of the segment start — see below.                                                    |
| Impossible speed         | `distance / dt > 7 m/s` (`dt ≤ 5 s`), else `> 10 m/s` | Catches GPS teleport spikes and in-place drift while allowing hike/run/cycle.                                       |
| Teleport (no time delta) | `distance > MAX_DISTANCE` (100 m)                     | Fallback when timestamps are missing/non-increasing.                                                                |
| Jitter in place          | `distance < max(MIN_DISTANCE, noiseFloor)`            | A stationary phone wanders within its accuracy radius. `noiseFloor = accuracy/2` while travelling, else `accuracy`. |

**Why Android has two gates.** On Android `coords.accuracy` is expo-location's
pass-through of `Location.getAccuracy()` — the fix's own horizontal error radius at
68% confidence. A fix that reports 20 m can therefore sit a building's width off the
road, which is what draws a walk through the house next to it. A rejected fix costs
something too: it becomes a straight chord on the map, across a lake where the path
bends round one (#239). So the gate is 30 m while fixes are flowing, and widens to
`MAX_ACCURACY_STALLED` once nothing has been accepted for `ACCURACY_STALL_MS`. iOS keeps
40 m at both ends — the split is Android's alone.

Two properties bound what the split can do, and both are pinned by tests:

- **40 m is the hard ceiling.** `MAX_ACCURACY_STALLED` is the widest the gate ever
  opens, so no fix worse than 40 m joins a track however long the stall has run.
- **Its cost is bounded by `ACCURACY_STALL_MS` (12 s).** That
  is the most track detail the strict gate can withhold before stepping aside. Under
  canopy, where every fix can sit near the gate, the track thins for at most 12 s at
  a stretch — never a hole, and never a straight chord across a switchback.

The stall is measured from the last accepted point, or — before there is one — from
the open segment's `startTime`, which is what `trackStartedAt` carries in. That last
part is what lets a recording start at all when reception is poor from the first
second.

**The noise floor and why it halves.** Consecutive fixes share most of their error
sources, so the _relative_ noise between two of them is smaller than either one's
absolute radius. Gating a step on the full radius therefore over-corrects: under
canopy at 15 m accuracy it records a point only every 15 m, and a switchback taken
in 15 m strides comes back as a corner-cutting straight line — which is what someone
following a shared route walks into. Half the radius is the real envelope for a
receiver in motion.

The catch is that it is _not_ the right envelope for a phone standing still, where
drift within the radius would start counting as distance. So the halving is
conditioned on the speed since the last accepted point, distance over time. The fix's own
`coords.speed` is not used: Android reports 0 for much of a walk.

| State                            | Android floor  | Effect                                                                                 |
| -------------------------------- | -------------- | -------------------------------------------------------------------------------------- |
| faster than `MOVING_SPEED` (0.5 m/s) | `accuracy / 2` | Curves keep their shape — a point every ~6 m at 12 m accuracy.                         |
| Otherwise                        | `accuracy`     | Drift at a rest stop still has to clear the full radius before it can become distance. |

iOS halves throughout. Drift over a pause stays under the limit, because the time since the
last accepted point keeps growing while the distance does not.

**What this does not do.** It removes a bad fix that arrives _among_ good ones. Where
a whole stretch reads 30-40 m — dense canopy, a street canyon — the gate stalls,
relaxes, and takes those fixes, because a sparse wrong line still beats no line.
Straightening that case needs a filter that judges a fix against the recent norm
rather than against a fixed threshold, which means storing each accepted point's
accuracy and validating on a real walk.

**The first fixes of a recording are the worst ones.** `CLLocationUpdate.liveUpdates`
has no `distanceFilter` or `desiredAccuracy` of its own: it streams 1-2 fixes a second
of whatever Core Location currently has, and what it has at subscription time is a
cached position plus coarse wifi/cell fixes, for up to ~10 s before the receiver
converges. On iOS those pass the 40 m gate, and since every later point is measured
against the anchor, a wrong anchor turns the walk back to reality into distance. Two
rules bound that:

- **Stale fixes never join.** A fix stamped more than `MAX_FIX_AGE` (15 s) before the
  segment's `startTime` is the cached position and is dropped. Measuring against the
  segment start, not against `Date.now()`, is what makes this safe for the native
  engine, whose whole purpose is to hand over fixes recorded minutes ago.
- **The anchor waits for convergence.** Inside `WARMUP_MS` (15 s) of the segment start,
  the segment's _first_ point needs `ANCHOR_ACCURACY` (20 m) or better. After that the
  normal gate applies, so bad reception delays where the line starts instead of
  blocking the recording. Later points are unaffected — a coarse fix mid-hike is still
  a usable point.

**Why the speed cap is tighter for consecutive fixes.** A fix that clears its own noise
floor has moved at least `accuracy/2`; at the 1-2 Hz iOS delivers, that is 4-20 m/s for
the coarse fixes the platform accepts. A flat 10 m/s cap therefore never sees in-place
drift. So the cap is 7 m/s within `BURST_WINDOW` (5 s) of the last accepted point and
stays at 10 m/s beyond it, where a real suspension gap legitimately covers ground.
Rejection is self-healing: the anchor does not move, so the next fix is judged over a
longer delta.

`MIN_DISTANCE` (3 m) is also the GPS `distanceInterval`.

**Why a big jump over a long gap is accepted:** when iOS suspends JS in a pocket, the
user keeps walking. The next fix can be hundreds of meters away — but over a long time
delta that's a _low, plausible speed_, so it's accepted and re-anchors the track to
reality. The same jump over a _short_ delta is a glitch and is rejected. Speed, not raw
distance, is the plausibility gate whenever a usable time delta exists.

## Background recording: two engines

### iOS 18+ — native engine (preferred)

`isLiveLocationAvailable()` returns true only on iOS 18+. There the app uses a local
Swift module (`CLLocationUpdate.liveUpdates` + `CLBackgroundActivitySession`) instead
of the expo-location task. Rationale in memory: `ios-background-suspension` — this was
confirmed on a real hike to keep recording through OS suspension where the plain
expo-location task did not.

- The native engine **buffers** fixes while JS is suspended. `drainLiveLocation()`
  pulls the buffer and runs it through the shared `ingestFixes` pipeline.
- Native is the **single background writer** on iOS 18+. The two engines are mutually
  exclusive — running both would double-record.
- Draining happens on: app returning to foreground (`AppState` → `active`), each poll
  tick, Pause, and cold-launch recovery.
- The foreground live tail subscribes to the engine's own event stream (no second
  `CLLocationManager` via expo-location).

### Android + iOS < 18 — expo-location task

`Location.startLocationUpdatesAsync(LOCATION_TASK_NAME, ...)` with a `TaskManager`
task (`location-task.ts`). Key options and why:

- `accuracy: BestForNavigation` — a pocket + locked screen scatters `High` fixes
  10–30 m; too coarse for a walking line. Battery cost is the standard fitness trade-off
  and it only runs while actively recording. (See memory `ios-location-tracking-tuning`
  — do not downgrade to save battery.)
- `pausesUpdatesAutomatically: false` + `activityType: Fitness` — otherwise iOS
  auto-pauses when it thinks you're stationary and doesn't reliably resume, dropping
  points and eventually tripping the inactivity finalizer behind the user's back.
- `showsBackgroundLocationIndicator: true` — the blue status-bar pill Apple expects.
- `foregroundService` notification — keeps Android from killing the recording while
  backgrounded.

The task maps each `LocationObject` to a `RawFix` and calls `ingestFixes`, the single
atomic write path both platforms share.

## Foreground vs background & the live line

- **Background** (screen off / app backgrounded): the background engine writes accepted
  points to storage. This is the durable, authoritative track.
- **Foreground** (app open): a `watchPositionAsync` watcher (or the native event stream
  on iOS 18+) appends accepted points to a **live tail** so the drawn route follows the
  user dot smoothly in real time — purely visual.
- The UI stitches them (`routePositions` in `hike-recorder.tsx`): persisted
  background points are the committed base; the live tail contributes only points newer
  than the last persisted timestamp. So there are no duplicates and no gaps when
  returning from background.

The map auto-follows the route until the user pans/zooms; the center-on-user button
re-enables follow.

## Concurrency & the storage lock

The background task and the UI (start/stop/reset/sync) mutate the same AsyncStorage
record. While the app is alive they share one JS runtime, so a promise-chain lock
(`withHikeStateLock` → `mutateHikeState`) makes each read-modify-write atomic.

Without it, a late task batch could read pre-Pause state and write its points back
_after_ a Pause — resurrecting a finished recording or double-counting distance. With
it, a batch in flight when the user stops either lands before the finalize (its points
are included) or after it (it no-ops because `isTracking` is now false). Never a clobber.

`mutateHikeState(mutator)` — mutator returning `null` means "no change, don't write".

## Auto-stop: forgotten recordings

Two ceilings protect a session the user forgot to stop. Both are evaluated inside
`ingestFixes` (on every batch) and in `syncFromStorage` (on every poll / foreground
resume), via `maybeFinalizeStaleHike`:

- **Inactivity** — no accepted GPS point for `INACTIVITY_TIMEOUT` (60 min) ⇒ finalize.
  The end is trimmed back to the last movement, so stationary time isn't counted.
- **Hard cap** — a single recording running past `MAX_DURATION` (12 h) ⇒ finalize,
  clamped to the cap.

When either trips, the finalized state (`isTracking: false`) is persisted first, then
the background source is stopped — so any in-flight batch safely no-ops. The user finds
the hike in PAUSED state with intact data; a trail walk [saves itself](#saving-a-trail-walk) instead, up to its last point within
25 m of the trail (`TrailEnd.pointsOnTrail`), so the way home is not saved with it. If the trail never loaded, the segment was never
on it, or the user walked on past its end, it stays paused for the user to trim and save.
These thresholds are surfaced up front in the recording info dialog.

## Auto-stop: the end of a trail walk

A "Gå leden" walk pauses by itself once at least 90 % of the trail is covered,
earlier walks of the same lap included, **and** the user is at a place where a lap can end: where they came onto the
trail, or either of its ends. "At" is one of:

- **standing there**: within 15 m, or within the fix's accuracy up to 30 m.
- **turning away**: they have been within 50 m, are now 20 m farther away, and more than 30 m from the trail. A trail's line
  often ends a bit from the car park or sign where people stop. The walk is cut at its last point on the trail
  (`cutSegment`), so the way home is not saved with it, and it must cover 90 % as cut.
- **going back along the trail**: they have been within 50 m and are now 100 m away on the trail, with nothing new covered
  since. The walk is cut where they turned. Not on a loop, where the way back can be the way on.

A loop begun midway goes on past the trail's own start, as long as more than 20 m is left there or up to where they came onto it
(`TrailEnd.isPassing`), unless they leave there and get more than 300 m from the trail. A gap
of up to 100 m beside what earlier walks covered does not count as left; a longer stretch does, also when covered trail lies
before it, since the user is expected back where they began.

What is cut off is kept in `hike.cutOff`: it is not saved with the walk, but "Fortsätt gå" puts it back. Only the segment
being recorded is cut, so whoever pauses on the way home and then resumes keeps the way up to that pause.

They must first have been more than 50 m from where they came onto it, so that someone finishing the last bit is not
stopped at the first step. Whoever has less than that left, stands still 15–50 m from the end, or walks the last missing
part in the middle of a trail, pauses and saves by hand.

GPS misses a bit, so the share covered is seldom exactly 100 % there. The follow screen and the recording bar say "Framme"
instead of a percent until the user walks on (`isStoppedAtTrailEnd`).

`ingestFixes` asks `TrailEnd.pointsToEnd` at each fix, so the rule is the same with the app open and in a pocket, and a
batch handed over late (iOS suspended JS) ends where the trail does, without the way home. The trail's line and what
earlier walks covered are the **trail goal** (`services/trail-goal.ts`), stored by the recording bar (`useStoreTrailGoal`)
when the walk is under way, since the task cannot ask the API. Without it (the trail never loaded, achievements off)
nothing stops by itself. If the trail loads after the user has arrived, the next fix ends the walk, even one too close to be kept.

The stop is stored as `trailEnd: "reached"`. With the app in the background a local notification says so
(`trail-end-notification.ts`), and the return opens the trail's follow screen (`useOpenActiveRecording`), however short the
trip out was, if the walk ended during it. With the app open on another screen the recording bar says "Framme", and the
follow screen waits to be opened. It celebrates only in view, in its tab and with the app visible (`useIsAppVisible`), and
takes the notification away then. Closing the celebration makes the end `"closed"` and resuming makes it `"passed"`; the walk is neither
stopped nor celebrated again. On iOS the notification needs JS to run in the background; if iOS suspended it, the
celebration waits for the return. The server decides whether the trail is done, so the celebration promises no badge. The
segment is logged as stopped by `user`.

Once the walk is saved, the server also adds it to every other published trail (users' walks too) it followed for about
`TrailProgress:SharedStretchMetres` (200 m) in one stretch, or whole if it is shorter (`TrailProgressService.RecordAsync`). The app
shows only the chosen trail while walking, so another trail can be completed without having been on the screen.

### Walking a shared hike

A hike a friend has shared is walked the same way ("Gå promenaden" on its page). `hike.trail` then has
`isSharedHike`, and the route and the lap's progress are read from the hike instead of a trail (`useTrailPath`,
`trailProgressQueryOptions`). Its map is `hike-follow/[identifier]`, always in the profile tab; `shared=1` in the
params makes it a walk's screen, since one's own hike uses the same route and is only looked at. The walk is saved with
`sharedHikeIdentifier` instead of `trailIdentifier`, and the server keeps one row per walk in
`SharedWalks`, with the stretches it covered, so they stay when the walked hike is deleted. It counts as a
shared walk only when started this way, and still adds to the published trails it followed. Texts that name the
trail have a `_sharedHike` variant (`walkedKind`).

## Cold-launch recovery (killed mid-hike)

If storage still says `isTracking: true` when a **fresh process** starts, the recording
was interrupted. On **Android** the OS restarts the location task together with the process, so
the recording may never have stopped: if the task is running and the last point is at most
`RESTART_GRACE` (10 min) old, `survivedRestart()` lets it continue untouched. Otherwise, and
always on iOS, the recording was killed mid-hike and the engine died with it.
`recoverInterruptedHike()` (guarded by a module-scope `recoveryAttempted` flag so it runs
once per process, distinguishing a killed recording from a mere component remount):

1. Drains any fixes the native engine buffered before it died.
2. If still marked tracking with an open segment, stops the source and **finalizes the
   segment — recovering as PAUSED, not resuming.**

**Why paused, not resumed:** a swipe-away may be deliberate, and silently resuming would
let fixes captured somewhere else entirely (back home, hours later) re-anchor onto the
still-open segment as a low-speed-over-long-gap "walk" — a straight line across the map
plus phantom distance. Closing the segment keeps the data intact and the timer honest;
the user then chooses Save / Resume / Discard. Resume opens a fresh segment (new anchor),
so a disjoint location can never extend the old line.

## The timer: live stopwatch vs saved duration

Two different numbers, by design (memory: `record-hike-timer-wallclock`):

- **Live timer** (`getActiveTime`) is a real **wall-clock stopwatch**: sum of completed
  segment spans (`endTime - startTime`) plus, while tracking, `now - currentSegment.startTime`.
  It ticks every second regardless of movement, so it feels alive even when standing still.
- **Saved duration** (`recomputeTrimmedHike`) is computed from **GPS timestamps** (span of
  fixes per segment) so start/end trimming stays exact.

They can differ by the few stationary seconds at a segment's edges — normal for any GPS
fitness app. An iOS "stopped recording" symptom is OS suspension, not the timer.

## Saving a hike

`SaveHikeForm` (`save-hike-form.tsx`):

1. **Name** — required, 3–40 chars (zod).
2. **Trim** — a dual-thumb slider over the flattened point list picks an inclusive
   `[start, end]` window. Only available when there are `> 2` points. Defaults to the
   full route. The map shows the full route faded with the kept portion solid on top.
3. `recomputeTrimmedHike` recomputes distance and duration for the kept window:
   - Distance sums only consecutive kept points **from the same segment** (never counts
     a pause gap as travel).
   - Duration sums each segment's kept span (excludes paused-between time).
   - Duration is **rounded to a whole ms** — iOS timestamps carry fractional ms and the
     backend `Duration` is an int; a non-integer payload is rejected (400).
4. **Save guard** — `canSaveHike`: `distance > 0 && duration > 0`. The backend rejects a hike
   with no distance/duration, so an over-tight trim shows `hike.trimTooShort` instead of a
   generic error.
5. On submit: `POST` via `createHike` with `{ name, hikeLength, duration, coordinates }`.
   On success: invalidate the hikes query, reset tracking, route to My Hikes. On error:
   `hike.errorSaving` snack, state preserved so the user can retry.

### Saving a trail walk

Both buttons save under the trail's name, cut to 40 characters (`trailWalkRequest`); the name can be changed on the saved
hike. A walk with no distance or duration is not sent (`walkTrail.tooShort`).

A walk that stops by itself, at the trail's end or by the two ceilings above, is (with the exceptions there) marked `autoSave: "waiting"`.
`WalkAutoSaver`, mounted in the tab layout when signed in, saves it: when it is marked, and after a failed or offline try
when the app is opened, comes to the front or is back online. `clientRequestId` is one per recording: a second try is the same hike, and one that was trimmed or walked on with replaces it. A walk
whose celebration is still to be seen is then kept as `"saved"` and cleared when the celebration is closed; any other is
cleared at once, with a snack. Only the user who started the walk can save it, walk on or see it celebrated (`hike.userId`, `isOwnWalk`); anyone else can only throw it away,
and one that is saved already is cleared, since another can sign in on the phone. Walking on ("Fortsätt gå") takes the mark away.
While the trim form or the question about discarding is open the walk is held (`isAutoSaveHeldAtom`), and a trim or a yes
takes the mark away (`stopAutoSave`): a trimmed walk that fails to save is then the user's to save again.

The paused buttons are for the rest. "Spara så långt" first opens `SaveHikeForm` without the name field (`trimsFirst`), so
the way home can be cut off. "Spara turen" is shown at the trail's end while the walk is not saved yet, and saves it whole; whoever has walked on from
there can trim again.
The user stays on the trail's follow screen, and a snack says that the walk is saved.

### While a hike is being saved

The paused buttons are locked until the saved recording is cleared from the phone, also when the screen is left and opened
again (`useIsSavingHike`): a landed save resets the recording, and points recorded meanwhile would go with it.
A failed save leaves the paused recording with its buttons.

## Permissions

### Foreground ("When In Use")

Hard requirement. The screen gates on it; `startTracking` re-checks and aborts with
`createHike.fgPermissionDenied` if missing.

### Background ("Always")

**Not a hard requirement to start.** iOS never grants "Always" on first ask (only "When In
Use", escalating later), so a non-granted result must not block recording. With foreground
access + the location background mode, iOS records provisionally in the background and
prompts for "Always" itself.

But "When In Use" only survives while the app stays alive in the background — if iOS
suspends it under memory pressure mid-hike, **only "Always" relaunches it**. So on a
non-granted result the app shows a firm, actionable alert (Continue / Open Settings) rather
than a transient snackbar, while still letting the recording start provisionally.

## Edge cases — quick reference

| Scenario                                    | Behavior                                                                                                     |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| Foreground permission denied                | Cannot record; screen shows `locationRequired`.                                                              |
| Background permission denied                | Records provisionally; alert offers Open Settings. Track survives foreground; may not survive OS suspension. |
| App backgrounded / screen off               | Background engine keeps writing to storage; live tail resumes/stitches on return.                            |
| App swiped away or OS-killed mid-hike       | Next launch recovers the hike as **PAUSED**, unless Android restarted the task within 10 min: then it goes on. |
| iOS suspends JS in a pocket                 | Native engine (18+) buffers and is drained on resume; big-jump-over-long-gap fix accepted (plausible speed). |
| User forgets to stop, stands still 60 min   | Auto-finalized (inactivity), time trimmed to last movement.                                                  |
| Trail walk reaches the trail's end          | Paused there by itself; celebrated when the trail's screen is in view, with a notification if the app is not. |
| Recording runs past 12 h                    | Auto-finalized at the hard cap.                                                                              |
| Very short segment (< 10 m) on Pause        | Discarded as noise; its accumulated distance rolled back.                                                    |
| GPS teleport / glitch fix                   | Rejected by speed / distance / accuracy gates.                                                               |
| Stationary drift                            | Rejected by the noise-floor gate; no phantom distance.                                                       |
| Late background batch arrives after Pause   | No-ops via the storage lock; never resurrects the session.                                                   |
| Trim window too tight (0 distance/duration) | Save disabled with `trimTooShort`.                                                                           |
| iOS fractional-ms duration                  | Rounded before submit to avoid backend 400.                                                                  |
| Save request fails                          | Error snack; recorded state preserved for retry.                                                             |

## Tunable constants

The code is the source: `location-task.ts`, and `use-location-tracking.ts` for the two intervals.

| Constant               | Value                   | Meaning                                                        |
| ---------------------- | ----------------------- | -------------------------------------------------------------- |
| `MIN_DISTANCE`         | 3 m                     | Min step between accepted points; also GPS `distanceInterval`. |
| `MIN_SEGMENT_DISTANCE` | 10 m                    | Segments shorter than this are discarded on finalize.          |
| `MAX_DISTANCE`         | 100 m                   | Teleport cap when there's no usable time delta.                |
| `MAX_ACCURACY`         | 40 m iOS / 30 m Android | Worst accuracy still accepted.                                 |
| `MAX_ACCURACY_STALLED` | 40 m                    | Gate after a stall; the widest it ever opens.                  |
| `ACCURACY_STALL_MS`    | 12 s                    | No accepted point for this long ⇒ the relaxed gate applies.    |
| `MOVING_SPEED`         | 0.5 m/s                 | Speed since the last point above which the floor is halved.    |
| `MAX_SPEED`            | 10 m/s                  | Plausibility gate between two fixes.                           |
| `MAX_SPEED_BURST`      | 7 m/s                   | Tighter speed cap for fixes within `BURST_WINDOW`.             |
| `BURST_WINDOW`         | 5 s                     | Gap below which the burst cap applies instead of `MAX_SPEED`.  |
| `MAX_FIX_AGE`          | 15 s                    | A fix stamped this long before the start is a stale cached one. |
| `ANCHOR_ACCURACY`      | 20 m                    | Accuracy a segment's first point needs during warm-up.         |
| `WARMUP_MS`            | 15 s                    | How long a segment waits for a converged anchor.               |
| `INACTIVITY_TIMEOUT`   | 60 min                  | Auto-finalize after no movement.                               |
| `MAX_DURATION`         | 12 h                    | Absolute recording ceiling.                                    |
| `SAMPLE_INTERVAL`      | 1 s                     | Android-only task cadence (iOS uses `distanceInterval`).       |
| `RESTART_GRACE`        | 10 min                  | A restarted Android task with a point this fresh keeps going.  |
| `POLL_INTERVAL`        | 2 s                     | How often the UI mirrors storage while tracking.               |
