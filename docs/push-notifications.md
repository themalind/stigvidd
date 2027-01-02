# Push Notifications — Full Flow & Behavior

How push notifications work end to end: registering a device, sending from the
backend through Expo, and what happens when one arrives or is tapped. This is a
behavioral reference — it explains the ordering traps and the _why_ behind the
retry/cleanup logic, on both the client and the server.

## Key files

| Concern                                         | File                                                                |
| ----------------------------------------------- | ------------------------------------------------------------------- |
| Client register/unregister + what each push does | `app/src/services/notifications.ts`                                 |
| Client token API calls                          | `app/src/api/notifications.ts`                                      |
| Foreground receive + tap navigation             | `app/src/app/_layout.tsx`                                           |
| Backend send/register/unregister via Expo       | `backend/Core/Services/Push/ExpoPushService.cs`                     |
| Queue between the services and the sender       | `backend/Core/Services/Push/PushQueue.cs`, `backend/StigviddAPI/BackgroundServices/PushDispatcher.cs` |
| The push types, and the texts                   | `backend/Core/Services/Push/PushTypes.cs`, `EventPushes.cs`, `AchievementPushes.cs` |
| New trail in a completed area, once a day       | `backend/Core/Services/Achievements/NewTrailNoticeService.cs`       |
| Token persistence                               | `backend/Core/Repositories/Push/UserPushTokenRepository.cs`         |
| Tickets awaiting a receipt                      | `backend/Core/Repositories/Push/PendingPushReceiptRepository.cs`    |
| Receipt check every 5 minutes                   | `backend/StigviddAPI/BackgroundServices/PushReceiptCheckService.cs` |
| HTTP endpoints                                  | `backend/StigviddAPI/Controllers/NotificationsController.cs`        |

## The pipeline at a glance

```
 device                        our backend                 Expo                 device
 ──────                        ───────────                 ────                 ──────
 register token  ── POST ──►  UpsertAsync (DB)
                              ...later, a friend request...
                              IPushQueue.Enqueue
                              PushDispatcher → SendToUsersAsync
                                drop users who blocked the sender
                                get tokens for the users
                                batch (≤100) ── POST push/send ──► fan-out ──► notification
                                read tickets ◄── DeviceNotRegistered → delete token
                                ok tickets → PendingPushReceipts
                              ...15+ minutes later, PushReceiptCheckService...
                                ≤1000 ids ── POST push/getReceipts ──►
                                read receipts ◄── DeviceNotRegistered → delete token
```

The app uses **Expo Push** (`exp.host`), not raw APNs/FCM. Expo holds the APNs/FCM
credentials for our EAS project (`projectId f436d9c7-…`) and routes each message to
the right platform transport.

## Client: registering a device (`registerForPushNotificationsAsync`)

Called from `_layout.tsx` **once the user is signed in** (`if (!user) return`), and
safe to call on every launch — it re-registers gracefully. Order matters:

1. **Android channel first.** Android needs a notification channel (`"default"`,
   MAX importance) created **before** permission is requested, or notifications can't
   display.
2. **Physical-device guard.** Expo push tokens are only issued for real devices;
   simulators/emulators have no APNs/FCM identity and would throw. Bail out quietly.
3. **Permission — check before prompting.** iOS only shows the system dialog **once**;
   if the user previously denied, re-requesting won't re-prompt. So read
   `getPermissionsAsync()` first and only `requestPermissionsAsync()` if not already
   granted. Denied → return quietly.
4. **Fetch the Expo token** with our `projectId`. This hits `exp.host`; a transient
   network failure is **not fatal** — bail out quietly so the next launch retries,
   rather than surfacing an unhandled error.
5. **Persist to backend** (`POST /notifications/tokens` with `{ expoToken, platform }`).
6. **Token-rotation listener.** `addPushTokenListener` re-registers automatically if
   the token rotates. Any previous listener is removed first to avoid duplicates
   across login/logout cycles.

`unregisterForPushNotificationsAsync` (called on **logout**) removes the listener and
`DELETE`s the current token from the backend, so a signed-out device stops receiving
pushes. It's best-effort — logout swallows its failure.

## Client: receiving & tapping (`_layout.tsx`)

One map in `notifications.ts`, `NOTIFICATION_HANDLERS`, says what each `data.type` does: which
queries it invalidates (`queryKeys`), where a tap goes (`route`) and, for a board post, which
screen to put beneath it so Back works (`routeBeneath`).

| `data.type`                                           | Refreshes                                  | Route on tap           |
| ----------------------------------------------------- | ------------------------------------------ | ---------------------- |
| `friend_request`                                      | incoming friend requests                   | `…/user/friends`       |
| `friend_request_accepted`                             | everything about friends                   | `…/user/friends`       |
| `hike_share`                                          | shared hikes                               | `…/user/shared-hikes`  |
| `event_cancelled`, `event_updated`, `event_promoted` | every event query                          | the event              |
| `event_invite`                                        | invitations and that event                 | the event              |
| `event_post`                                          | that board, my events and the event lists  | the event's board      |
| `new_trail`                                           | everything about achievements              | the trail, or all badges when there are several |

An event push carries `eventIdentifier`. Without it every event query is refreshed and a tap
goes nowhere.

`new_trail` goes to those who have an area's badge when the area has a published trail they have not completed. It is sent
between 17 and 18 Swedish time, at most one push per user and day for all new trails, and `NewTrailNotices` keeps what each user has been told.
A push already queued when a data import starts is sent when the import ends, as every push is, so that one can come later in the evening.

Two listeners:

- **Foreground receive** (`addNotificationReceivedListener`) — a notification arriving
  while the app is open just **refreshes data** (invalidate the mapped query keys). No
  navigation — the user didn't ask to go anywhere.
- **Tap / cold-start tap** (`useLastNotificationResponse`) — a background or
  cold-start tap invalidates the query keys **and** navigates to the mapped route,
  after `user` is resolved. `claimNotificationResponse` stores each handled id in AsyncStorage,
  because Android restores a killed app with the intent that first opened it, and an old tap
  then looks new. A tap that never opened its screen is released, so the next launch opens it.

The foreground banner presentation is set globally via `setNotificationHandler`
(banner + list, no sound, no badge).

## Backend: sending (`ExpoPushService.SendToUsersAsync`)

A service puts a `PushMessage` on `IPushQueue` and returns; `PushDispatcher` sends it in the
background. The queue lives in memory, so a push still waiting when the API restarts is lost.
Steps:

1. Drop every recipient who has blocked `fromUserId`, the person who triggered the push.
2. Load **all** registered Expo tokens of the users that are left. **One token = one device**;
   a single event fans out to all of a recipient's devices (usually one).
3. Build one `ExpoPushMessage` per token and **chunk into batches of 100** (Expo's
   recommended batch size).
4. `POST` each batch to Expo's push endpoint. A network error, timeout, 429 or 5xx is
   retried up to four attempts in all, waiting 2, 4 and 8 seconds, or what Expo's
   `Retry-After` asks for (at most 30 seconds). Any other status, such as a 400 for a
   malformed payload, is final: Expo's docs say those do not resolve themselves.
5. **Correlate tickets back to messages by index.** Expo preserves order, so
   `batch.Zip(tickets)` pairs each sent message with its ticket — `ticket.Id` is
   Expo's receipt id, _not_ the token, so the zip is the only way to know which token
   a failure belongs to.
6. **Act on failures:**
   - `DeviceNotRegistered` → the app was uninstalled or the token revoked → **delete
     the token** so future sends skip it.
   - Any other error (`InvalidCredentials`, `MessageTooBig`, …) → log a warning; no
     cleanup needed, but it needs attention without failing the caller.
   - `ok` → save the ticket id in `PendingPushReceipts`. An `ok` ticket only means Expo
     accepted the message, not that Apple or Google did.

The whole send is best-effort: a failed batch is logged and skipped (`continue`), and
the method returns `Result.Ok` unless an unexpected exception occurs — a
notification-send failure should not fail the originating action (making a friend
request still succeeds even if the push doesn't).

### Receipts (`ExpoPushService.CheckReceiptsAsync`)

Expo's docs require reading push receipts: Apple and Google report some failures,
`DeviceNotRegistered` among them, only there, and an unread one leaves a dead token in
the table for good. `PushReceiptCheckService` calls `CheckReceiptsAsync` every 5 minutes:

1. Delete tickets older than 24 hours, with a warning. Expo clears receipts after a day,
   so they can no longer be read.
2. Read tickets older than 15 minutes (Expo's advice) in pages of at most 1000 ids,
   the `getReceipts` limit, with the same retries as sending.
3. `DeviceNotRegistered` deletes the token; any other error is logged as a warning.
   A read row is deleted. A ticket with no receipt yet stays for the next run.

A row in `PendingPushReceipts` hangs off its `UserPushTokens` row with `ON DELETE CASCADE`,
so unregistering a device, deleting an account or deleting a dead token clears its tickets.

### Expo access token

If `ExpoPush:AccessToken` is configured, it's attached once as a Bearer header on the
shared `HttpClient`. It is optional until push security is turned on in the Expo
dashboard; from then on Expo refuses a request without it (`UNAUTHORIZED`). It protects
against someone who has our users' push tokens sending as us. It does not change rate
limits, which are 600 notifications per second per project either way.

### Message shape

`ExpoPushMessage { To, Title, Body, Data, Sound="default", ChannelId="default", Priority="high" }`.
`ChannelId` is ignored on iOS and routes Android to the named channel created during
client registration. Without a `priority`, Android gets `normal`, which does not wake a
sleeping phone and may be delayed; iOS defaults to `high` anyway.

## Backend: register / unregister

- **Register** (`RegisterTokenAsync`) → **upsert** by user+token, so re-registering the
  same device is idempotent (no duplicate rows).
- **Unregister** (`UnregisterTokenAsync`) verifies the token exists for the user
  (404 if not) before deleting, for accurate feedback.

## Edge cases — quick reference

| Scenario                                     | Behavior                                            |
| -------------------------------------------- | --------------------------------------------------- |
| Simulator / emulator                         | Registration skips (no push identity); no crash.    |
| Permission previously denied on iOS          | No re-prompt; registration returns quietly.         |
| Expo token fetch fails (network)             | Bail quietly; retried next launch.                  |
| Token rotates while app is running           | Listener re-registers the new token automatically.  |
| App uninstalled (server learns on next send) | `DeviceNotRegistered` ticket → token deleted.       |
| App uninstalled (Apple/Google tell us later) | `DeviceNotRegistered` receipt → token deleted.      |
| Expo down or rate-limiting (5xx, 429)        | Retried 3 times, then logged and skipped.           |
| No receipt within 24 hours                   | Ticket dropped with a warning.                      |
| Notification arrives in foreground           | Data refreshed; no navigation.                      |
| Notification tapped (background/cold)        | Data refreshed **and** routed to the mapped screen. |
| API restarted with pushes in the queue       | They are lost; nothing retries them.                |
| App restarted after a tap                    | The stored id prevents re-navigation.               |
| Recipient has multiple devices               | Fan-out: one message per token.                     |
| Push send fails                              | Logged; the originating action still succeeds.      |
| User logs out                                | Token removed from backend; listener cleaned up.    |

## Adding a new notification type

1. Backend: add the name to `PushTypes` and enqueue a `PushMessage` with `data["type"]` set to it.
2. Client: add the type to `NOTIFICATION_HANDLERS` with the queries to refresh and the route.
   `PushType` makes TypeScript refuse a type without a handler.
