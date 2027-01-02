<!--
SPDX-FileCopyrightText: 2026 The Stigvidd Authors
SPDX-License-Identifier: AGPL-3.0-or-later
-->

# App conventions

The folders of `app/src/` form layers, and `eslint-plugin-boundaries` in `app/eslint.config.js`
enforces who may import whom. `npm run lint` fails on a crossed boundary, with a message that
points here. A rule that is wrong is changed here **and** in the config in the same change.

## Layers

```text
app/          expo-router routes (screens)
components/   UI, in domain subfolders            -> reusable, never inline in a route
hooks/        React Query and state hooks, in domain subfolders
atoms/        jotai atoms
services/     device and platform: auth, logger, notifications, location, dialog
api/          one module per backend area; api/core/ holds request.ts and the error types
utils/        pure helpers, in subfolders (area, event, format, geo, image, map, share)
data/         types and static data
constants/    constants (colours, BORDER_RADIUS, ...)
i18n/         translations
assets/       images and fonts
@types/       ambient type declarations
test/         the test harness (render, app-state, flush, layout, measure, scroll, deferred, fetch, location, platform, maplibre, navigation, refetch, session, fixtures/)
```

## Who may import whom

| From | May import |
| --- | --- |
| `app` | everything except `test` |
| `components` | hooks, atoms, services, api, utils, data, constants, i18n, assets |
| `hooks` | atoms, services, api, utils, data, constants, i18n, and `components/auth/auth-provider.tsx` (for `useAuth`) |
| `atoms` | services, api, data, constants, and type-only imports from `components` |
| `services` | atoms, api, data, constants, i18n, type-only imports from `components`, and `utils/geo/trail-end.ts` and `utils/geo/recorded-walk.ts` (geometry the recording measures with) |
| `api` | services, data, constants, i18n |
| `utils` | services, data, constants, i18n, and `api/core/**` (error types) |
| `@types` | i18n |
| `data`, `constants`, `i18n`, `assets` | nothing in `src/` |

Nothing in production code imports `test/`, and nothing imports a route. Imports within one
folder are free. Tests (`__tests__/`, `*.test.ts(x)`, `__mocks__/`, `src/test/`) are not checked.

## Other rules

- **The API is called only through `api/core/request.ts`** (`send` / `sendForJson`). The
  `no-restricted-globals` rule refuses `fetch` everywhere else. The exceptions are
  `api/core/`, `services/keycloak-auth.ts` (Keycloak) and `services/telemetry.ts` (OpenObserve).
- Tests live in `__tests__/` beside the code they test. The harness is in `src/test/`.
  Route tests are the exception: expo-router turns every file under `src/app/` into a route, so they live
  in `src/__tests__/app/`, mirroring the route's path. Lint refuses a test under `src/app/`.
- End-to-end tests are Maestro flows in `app/.maestro/`: tests in `e2e/<area>/`, steps that several tests share in
  `subflows/`. They run against staging with the EAS profile `e2e-test`. One flow tests one thing a user wants to do,
  and starts through `subflows/start-*.yaml`, so it passes in any order. A flow that saves something removes it through
  the staging API (`scripts/clean-*.js`) in `onFlowStart` and `onFlowComplete`, and opens its page with a `stigvidd://`
  link; only the flow that tests a way there taps it. Never restart the app without clearing it: the second start runs
  the latest OTA, not the build under test. Tap by `testID` and check the result by its visible text, or by `testID`
  when no text shows it. Tap by text only for a list row, by the name the test gave it or got from the API, for a
  library's button that takes no `testID`, and for a notification, which the system draws. A button that starts out
  disabled is tapped with `enabled: true`, so Maestro waits for it. What the map draws has no `testID`: tap it by
  `point`, after `waitForAnimationToEnd`. The account comes
  from `MAESTRO_EMAIL` and `MAESTRO_PASSWORD`, never from a file in the repo. A second one (`MAESTRO_FRIEND_EMAIL`,
  `MAESTRO_FRIEND_PASSWORD`) plays the friend through the API (`friend-step.js`). Move the phone with small
  `setLocation` steps, since the recorder drops the points `travel` makes. Only a test device may set
  `MAESTRO_CLEAN_APP=true`, since `start-app.yaml` then clears the app. The tag `smoke` marks the few flows that make
  up the quick check.
- Every React Query key comes from `queryKeys` (`constants/query-keys.ts`); lint refuses a hand-written one. Tests write
  the key out, so a changed value shows up red.
- UI is a reusable component in `components/<domain>/`. Look for an existing one first.
- Paper's `Button` is used only through `AppButton` (`components/display/app-button.tsx`); lint refuses it elsewhere. A
  button that sends a form has the regular height and fills the width, except on the sign-in pages (half the width) and
  in the event form (48 px). `slim` is for small buttons in cards and rows. Some places
  draw their own with `Pressable`, for example the recorder, the filter sheets and the map cards.
- The title of a page, dialog, sheet, panel or section is `Heading` (`components/layout/heading.tsx`), which a screen reader
  can jump to. The caller never passes a size or a font; only a celebration's title is `large`.
  `ScreenHeader` draws its own Text with `headingStyle`.
- A screen shown in more than one tab takes its routes as a prop, one set per stack
  (`components/event/event-routes.ts`, `components/area/area-routes.ts`), so a tap stays in that tab's history. The
  settings menu takes its routes the same way (`components/settings/settings-routes.ts`).
  A trail screen takes its `stack` and looks up `TRAIL_STACK_ROUTES` in `utils/trail/trail-routes.ts`: hooks open a
  walked trail too, and hooks may not import `components`. A stack opened from outside the tab has an `anchor`.
  A new stack also needs a route file per screen and a `Stack.Screen` in its `_layout.tsx`.
- Every screen in the profile stack sits in one of its two `Stack.Protected` groups. One that both signed-in and signed-out
  users may see gets a route in each, the signed-out one under `guest/`: outside the groups it outlives a login or logout
  and is left alone in the stack ([note](../notes/router-push-into-unmounted-tab-has-no-back.md)).
- A button to another tab's start screen (the trail list, the login) calls `useOpenTabStart()`, never `router.navigate`,
  which adds a second copy above what the tab had open. A map being followed there stays open beneath it.
- A scrolling screen in the tabs returns `<TabScreen header={…}>` (`components/layout/tab-screen.tsx`), never a bare
  ScrollView/FlatList. It carries the background, the fixed header, the back-to-top button and the room for it. A long
  list passes `data` and `renderItem` instead of children. Dialogs go beside it. A screen that scrolls itself uses the
  `ref` handle (`scrollToTop`, `scrollIntoView`). Not for maps, forms or inverted lists (the event board).
  Lint refuses a bare scroller in a route or a `*-screen.tsx`; the exceptions are listed in `eslint.config.js`.
- There is no app header. Every tab's stack takes its options from `useTabStackOptions()`, which keeps its screens below
  the status bar, so a screen never adds the top inset itself. The first thing on a page sits `SCREEN_TOP_GAP` below it:
  `ScreenHeader` and `ScreenTitleBar` add that, so a screen using them adds no top space of its own. A screen that draws behind the status bar sets its own
  `contentStyle` in the stack's `_layout.tsx` and offsets its controls with `useTopInset()` (the map tab).
- Modals use `Modal` from `components/dialog/modal` (never Paper's own, whose backdrop has an English name) and
  `ModalScrim`, never a blur. Dialogs live in `components/dialog/`.
- The named parts of a badge (seasons, this week, trails, areas) come from `useBadgeSteps` and are always shown with `BadgeSteps`
  (`components/achievements/badges/badge-steps.tsx`): a tick for done, greyed out for left. Pressable badges get their
  dialog from `BadgeDialogOpener`.
- One border radius: `BORDER_RADIUS` (5) from the constants.
- An icon name is typed `keyof typeof MaterialCommunityIcons.glyphMap`, never `string`, or `tsc` lets a
  missing glyph through (Paper's `Icon` is MCI). Facility icons come from `constants/facility-icons.ts`.
- A map icon (MapLibre `<Images>`) must be a PNG with `@2x`/`@3x`. No SVG rasteriser is installed, so draw it in
  `scripts/render-obstacle-pins.mjs` (headless Chrome, `CHROME` overrides the path) rather than adding a dependency.
- Licence: `app/` is MPL-2.0, and Exhibit B is never added.

## Checks

```sh
cd app && npm run format:check && npm run lint && npm test -- --watchAll=false --silent && npx tsc --noEmit
```
