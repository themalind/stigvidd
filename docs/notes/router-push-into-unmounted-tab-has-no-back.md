# A router.push into a tab that has not mounted yet builds its stack with only the target screen

**Symptom (field report 2026-10-26, two users, iOS and Android).** After the app had been idle
overnight, "Mina delade promenader" was stuck: back went to the start tab, and pressing the
profile tab, which normally pops to the profile page, did nothing. It looked like a resume or
auth bug. It was not.

**Mechanism.** `NotificationHandler` in [app/src/app/_layout.tsx](../../app/src/app/_layout.tsx)
navigates a tapped push (`hike_share`, `friend_request`) with
`router.push("/(tabs)/(profile-stack)/user/...")`. If the profile stack has not mounted since the
process started, which is typical when the OS killed the app overnight and the tap cold-starts it,
expo-router 6 creates that stack as `[user/shared-hikes]` and nothing else. Back has nothing to
pop, so the tab navigator goes back to its first tab. A tab press calls popToTop, which does
nothing because the screen is already the top.

**Fix.** `router.navigate(route, { withAnchor: true })` together with
`export const unstable_settings = { anchor: "profile-page" }` in
[(profile-stack)/_layout.tsx](../../app/src/app/%28tabs%29/%28profile-stack%29/_layout.tsx).
`withAnchor` is the part that bites. Without the anchor setting the stack falls back to the first
`Stack.Screen` the active `Stack.Protected` group allows: `profile-page` when signed in, `login`
when signed out. With the anchor, a signed-out user still gets `login`, because react-navigation
falls back to the first route whenever the anchor is not in the route list. Every cross-tab
navigation into a signed-in profile screen needs `withAnchor` (`get-started-card.tsx` passes it
to the recorder). A jump to `login` (`useOpenTabStart`, `delete-account-modal.tsx`) does not need it: `login` is the first route a signed-out user
is allowed, so the stack is already right.

**A tapped notification puts its screen on top, by design.** With [profile-page, user/friends,
user/friend/x, hike-follow/y], navigating to user/friends adds a second user/friends on top, so
back returns to the live map. Navigating to the screen already on top does not add a copy.
**Tried and rejected: `router.dismissTo` to the copy lower down** (a helper `openInProfileTab`,
2026-10-26). It unmounts every screen above the target without asking, including live tracking
(`hike-follow`) or a trail being followed (`follow`). It also does nothing from another tab: the
app's `Tabs` is type `tab`, not `expo-tab`, so expo-router sends POP_TO to the TabRouter, which
drops it ("The action 'POP_TO' ... was not handled by any navigator"). Making it work needed a
`TabActions.jumpTo` dispatch first. An extra back step costs less than a lost live screen.

**Opening a tab's start screen stacks a copy of it.** With [index, trail/x] in the trails tab,
`router.navigate("/(tabs)/trails")` gives [index, trail/x, index], from the same tab or another, so back
goes to the old trail. The path is right either way: assert the stack (`getRouterState()`). `withAnchor`
is about the screen beneath, not this. Measured on expo-router 58.0.33: `router.dismissTo` gives [index]
inside the focused tab but does nothing at all from another tab; `dangerouslySingular` and `pop: true` in
the nested params do not help. `TabActions.jumpTo(<tab>)` followed by `router.dismissTo(<start>)` gives
[index] in every case: tab deep, on its start screen, or never opened. The app does this in
[useOpenTabStart.ts](../../app/src/hooks/useOpenTabStart.ts). `navigate` then `dismissAll` gives the same stack but
logs "POP_TO_TOP was not handled" when the tab holds only its start screen. expo-router 58.0.35 fixes `dismissTo`
across tabs (expo/expo#54920; read in the source, not run here), so the `jumpTo` can go after an upgrade.
The exception is a tab with a trail being followed (`LIVE_MAP` in the hook): the map stays beneath the start screen,
for the reason above. Only the trails tab can have one, since a signed-out profile stack has no follow screens.
"Gå leden" uses the same follow screen, so it is covered.

**The unknown page left the old tabs beneath it.** It sits in the root stack, over `(tabs)`. `router.replace("/")`
there gives [(tabs), (tabs)]; `router.dismissTo("/")` gives one `(tabs)` on the start page.

**A screen outside both `Stack.Protected` groups gets stuck the same way (2026-12-27).** Tema, Integritet and Om Stigvidd
were open to everyone in the profile stack. When the session ended on one of them, the guard removed `profile-page` from
[profile-page, about] and left [about], also after the next login. React Navigation's answer, `navigationKey`, is removed
in SDK 58, and a changing `key` on the `Stack` does nothing. So each has a route per group, the signed-out one under
`guest/`. Rejected: one copy in the root stack, over `(tabs)`. A push that arrives there gives [(tabs), settings, (tabs)],
and with `dangerouslySingular` on `(tabs)` the settings stay beneath the tabs. Tests:
[settings-navigation.test.tsx](../../app/src/__tests__/app/%28tabs%29/settings-navigation.test.tsx).

**A board post opens with its event beneath the board** (`routeBeneath`,
[open-push-route.ts](../../app/src/services/open-push-route.ts)). Two `navigate` calls in a row into
an unmounted tab keep only the last one, because the tab holds just the latest nested params: the
stack was `[index, board]`. One `requestAnimationFrame` between them lost the event under load (2 of
24 parallel runs on SDK 55, and in full suite runs on SDK 58), so the second `navigate` now waits, for
at most about 2 s, until the path is the event's and no focused route still holds its target in
`params.screen`. Parallel runs measured 24 of 24 green; not yet on a device.
`renderRouter` turns on fake timers, so a test that awaits a frame hangs until the 5 s timeout. Call
`jest.useRealTimers()` after it and navigate with `IS_REACT_ACT_ENVIRONMENT` off, since `act` holds
back the render the tab mounts in. All eight push types are in
[notification-navigation.test.tsx](../../app/src/__tests__/app/notification-navigation.test.tsx).

**A shared link in a running app skips the anchor on SDK 58.** `useLinking` hands it to
`NAVIGATE_TO_HREF` without `withAnchor`, so back left the tab. `+native-intent.tsx` navigates itself
when `initial` is false and returns `null`, with a name-only `dangerouslySingular` so a second link
replaces the first. To reach that path in a test, pass `legacy_subscribe` in the `+native-intent` entry
of the `renderRouter` context: its `linking.subscribe` option is not called.

**Measured** with the real router in
[\_\_tests\_\_/app/(tabs)/(profile-stack)/\_layout.test.tsx](../../app/src/__tests__/app/%28tabs%29/%28profile-stack%29/_layout.test.tsx).
A plain push goes back to `/`, and `withAnchor` goes back to `/profile-page`.

**The tap does not have to be recent.** The affected user had opened the app from the share
notification the morning before and tapped nothing since. Android restores a killed app's task
with the intent that first opened it, so expo-notifications reports that old tap again on the next
launch. `handledNotificationId` is a `useRef` and does not survive the restart, so the app
navigated again. It looked as if the app had "resumed in yesterday's state". The fix is
`claimNotificationResponse` in [app/src/services/notifications.ts](../../app/src/services/notifications.ts),
which persists the handled identifiers in AsyncStorage (`@stigvidd_handled_notifications`, the
latest 200). A replayed id is moved to the front each time, because the id Android replays is
the oldest one, the tap that created the task. Claims are queued (`claimQueue`), because two
concurrent read-modify-writes would drop an id. When the read succeeds but the write fails, the
claim still answers from what it read. A list that cannot be parsed is logged ("Handled
notification list unreadable") and started over. The `.then` checks that the same user is still
signed in, because the AsyncStorage round-trip can outlast a sign-out or an account switch. A
replayed tap already at the front of the list is not written again. A tap that is claimed but
not opened (signed out mid-claim, or navigation threw) is given back with
`releaseNotificationResponse`, through the same queue, so the next sign-in or launch opens it.
In tests, hold back only the *first* read of the key: a read held forever jams the module-level
queue for every later test in the file.
expo-notifications keeps the last response in native memory only (`lastNotificationResponseBundle`
on Android, `lastResponse` on iOS), so the re-delivery comes from the intent, not from storage.

**Trail links: the trails tab is a real path segment.** Opened straight on `trail/<id>`, a
`link.stigvidd.se/trail/<id>` left the trail alone in the trails stack: the same stuck state
(confirmed on a device 2026-10-27). The tab is the folder `trails/` (the list is `/trails`), its
layout has `anchor: "index"`, and `redirectSystemPath` returns `/trails/trail/<id>`. The anchor
puts the list beneath the trail on a cold link and on a link while the app runs (device-checked
2026-10-27: icon start lands on the start page; cold and background links go back to the list).
**Never an index anchor in a group tab at `/`:** as `(trails-tab)`, home, map and trails all had
an `index` at `/`, and with that anchor the app started on the trails tab instead of the start
page (device and renderRouter). That is why the tab got its own segment. Ruled out before that: a
`?trail=` param that the list pushed from. It needed the screen's own `navigation` (the global
`router` throws "navigate before mounting the Root Layout" on a cold start) and `useFocusEffect`
(a push from the first `useEffect` behind the root layout's render gate is dropped silently).
Tests: `__tests__/app/(tabs)/trails/_layout.test.tsx`. Without the anchor, or with the old `/trail/<id>`
redirect, three of five fail. The test kit stubs out the `url` event, so a link while the app
runs is replayed the way `fork/useLinking.native.js` does it: `getStateFromPath`, then
`getActionFromState`, then `store.navigationRef.dispatch`.

**Not fixed: links replay too.** A task first opened by a trail link gets that VIEW intent back
after process death, so `redirectSystemPath` (`+native-intent.tsx`) reopens the trail. A link
carries no identifier to dedupe on. Telling a replay apart needs the native
`FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY`, which JS cannot see.

## Testing navigation with the real router

- `renderRouter` from `expo-router/testing-library`. Key the route map `"(tabs)/..."` so the
  pushed path type-checks against the typed routes.
- A tab press is tested by giving the `Tabs.Screen` a `tabBarButtonTestID`, pressing it, then
  `act(() => jest.runOnlyPendingTimers())`: native-stack pops to the top in a `requestAnimationFrame`,
  and `renderRouter` fakes the timers, so without that step the press reads as "nothing happened".
- Use `renderRouter(...).getPathname()`. `expect(screen).toHavePathname` runs, but `tsc` rejects
  it.
- Stub every `Stack.Screen` name the layout declares, or each missing one logs
  `[Layout children]: No route named ...`.
- Importing `@/services/notifications` logs an expo-notifications Expo Go warning. Use the
  literal path instead.
- Ruled out (2026-10-27, measured): a session that expires on a deep profile screen and signs in
  again lands on `/profile-page`, and back works, with or without the anchor.

## Testing a tap on a device without a real push

Pushes do not reach a dev build reliably, but a local notification goes through the same
`useLastNotificationResponse` path: `Notifications.scheduleNotificationAsync({ content: { data:
{ type: "hike_share" } }, trigger: { type: TIME_INTERVAL, seconds: 10 } })`, kill the app, tap it.
Android replay: background the app, `adb shell am kill com.stigvidd.app`, reopen.
