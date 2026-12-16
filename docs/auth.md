# Authentication & Session — Full Flow & Behavior

How sign-in, session persistence, token refresh, and sign-out work end to end.
The app talks to **Keycloak** directly using the **Direct Access Grant** (password)
flow — no OIDC library — and the backend validates the resulting JWTs. This is a
behavioral reference: it explains _why_ the code is shaped this way, because the
failure mode of getting it subtly wrong is "every user gets silently logged out."

## Key files

| Concern                                                | File                                                                    |
| ------------------------------------------------------ | ----------------------------------------------------------------------- |
| Token service: grants, refresh, storage, single-flight | `app/src/services/keycloak-auth.ts`                                     |
| Auth state + actions (login/register/logout/delete)    | `app/src/components/auth/auth-provider.tsx`                             |
| Auth atoms (`userAtom`, `authLoadingAtom`)             | `app/src/atoms/auth-atoms.ts`                                           |
| Account provisioning + password reset + verification   | `app/src/api/auth.ts`                                                   |
| Email verification (backend)                           | `backend/Core/Services/Account/EmailVerificationService.cs`             |
| Password reset (backend)                              | `backend/Core/Services/Account/PasswordResetService.cs`                 |
| The gate itself: create disabled, enable on verify     | `backend/Core/Repositories/Account/KeycloakAdminRepository.cs`          |
| Attaches the token to every API call                   | `app/src/api/core/request.ts` → `getValidAccessToken`                   |
| API base URL                                           | `app/src/api/core/api-config.ts`                                        |
| Realm-role → role-claim mapping (backend)               | `backend/StigviddAPI/Authorization/KeycloakRealmRolesTransformation.cs` |
| `AdminOnly` policy + admin-only controllers (backend) | `backend/StigviddAPI/Extensions/AuthExtensions.cs`, `backend/StigviddAPI/Controllers/Admin/` |

## Why Direct Access Grant (password flow)

The app posts the user's email + password straight to Keycloak's token endpoint and
gets back tokens. **No OIDC/PKCE browser redirect, no OIDC library.** The mature
React Native OIDC libraries deliberately omit the password grant (it's deprecated in
OAuth 2.1), so instead of fighting them we call the token endpoint with `fetch` and
persist tokens ourselves. The app uses the **public** `stigvidd-app` client, so no
client secret is ever sent from the device.

Endpoints are derived from `EXPO_PUBLIC_OIDC_URL` / `_OIDC_REALM` / `_CLIENT_ID`:

```
{OIDC_URL}/realms/{REALM}/protocol/openid-connect/token    ← password + refresh grants
{OIDC_URL}/realms/{REALM}/protocol/openid-connect/logout   ← session revoke
```

A failed sign-in therefore never reaches the API; where it does show up is in
[observability.md — Failed sign-ins: where to look](observability.md#failed-sign-ins-where-to-look).

## Email verification, and why the gate has to live in Keycloak

A new account is created **disabled** (`KeycloakAdminRepository.CreateUserAsync` sets
`Enabled = false, EmailVerified = false`) and stays that way until the address is proven.

That single flag is the whole enforcement, and it has to be, because of the section above:
**the app performs the password grant directly against Keycloak's token endpoint, so this API
is never in the login path and cannot refuse a sign-in.** A check in the backend would guard
nothing. Keycloak rejecting a disabled user is the only thing an unverified account actually
runs into.

Keycloak's own `VERIFY_EMAIL` required action is deliberately not used: the link is processed
at a StigVidd endpoint, and the realm is not in this repository ([DEPLOYMENT.md](../DEPLOYMENT.md)
§5), so its flags cannot be relied on from here.

```
register ──> Keycloak user (disabled) + User row + mail via the outbox
                                   │
            link (GET, returns an HTML page) ──┤
            code (POST, six digits) ───────────┴──> ActivateVerifiedUserAsync
                                                    Enabled = true, EmailVerified = true
                                                            │
                                                    login now works + `welcome` mail queued
```

The `welcome` mail is sent here and not at registration, because this is the first moment the
account can be used. Only a first, successful verification sends it: a link clicked again after a
scanner fetched it (`AlreadyVerified`) does not, and nor does a verification whose Keycloak enable
failed. It is best effort and never fails the verification.

`User.EmailVerifiedAt` records the same fact in our database. It is for operators and support —
it enforces nothing, and the two are written together so they cannot drift.

Both secrets are stored only as SHA-256 hashes; the raw token and code exist solely in the mail
that was sent. The six-digit code is bounded by an attempt cap (`EmailVerification:MaxCodeAttempts`,
default 5), without which it would be a million guesses.

**Already-verified counts as success.** Mail scanners and corporate link-prefetchers follow a
`GET` link before the human clicks it, so a consumed token belonging to a verified user reports
success rather than "this link is dead."

Configuration is `EmailVerification:*` in `appsettings.json` (lifetime 24 h, resend cooldown 60 s,
attempt cap 5). `EmailVerification:BaseUrl` is deliberately **not** there — like `Smtp:*` it comes
from `docker-compose.yml`, and when it is absent the API falls back to the origin of the request
that triggered the mail, which is what makes local development work unconfigured.

## Forgotten passwords

The reset mail is **StigVidd's own**, not Keycloak's. `POST /account/forgot-password` issues a
256-bit token, stores only its SHA-256, and queues `reset-password` through the mail outbox; the
link lands on a page this API serves.

```
forgot-password ──> PasswordResetTokens row + mail via the outbox
                                   │
   GET  /account/reset-password?token=…  ──> the form.  CONSUMES NOTHING
                                   │
   POST /account/reset-password          ──> KeycloakAdminRepository.SetPasswordAsync
                                             then ConsumedAt
```

Keycloak still owns the password — this API stores no hash — so the change itself is one Admin
API call, and the **realm password policy** is the only policy there is. Keycloak answers a
violation with 400, which the page reports by re-rendering the form rather than as an error.

Three properties are deliberate and each has a test:

- **The GET consumes nothing.** Mail scanners and corporate link-prefetchers follow a link
  before the human does. Email verification can answer that with `AlreadyVerified`; a password
  reset cannot, so the link must simply survive being fetched. Only the POST spends it.
- **A refused password leaves the link alive.** The user is in front of the form and must be
  able to try a stronger one without asking for another mail.
- **Issuing retires the previous link**, in one save, so a second request cannot leave two live.

The token lifetime is **2 hours** (`PasswordReset:TokenLifetimeHours`), not one: the outbox backs
off 1, 2, 4, 8, 16 minutes and the mail server greylists, so a shorter window can expire in
transit. `PasswordReset:BaseUrl` is absent from `appsettings.json` and comes from
`docker-compose.yml`, like `EmailVerification:BaseUrl` — and it is **required** there, because
there is no forwarded-headers middleware, so the request-origin fallback would build an `http://`
link behind the proxy.

Both routes are excluded from tracing in `TelemetryExtensions.IsWorthTracing`: the ASP.NET Core
instrumentation records `url.query`, and the token rides there.

**What a reset does not do: it does not end existing sessions.** The app holds a long-lived
offline refresh token, and revoking it is not reachable through the Keycloak SDK — see
[docs/notes/password-reset-does-not-end-existing-sessions.md](notes/password-reset-does-not-end-existing-sessions.md).

An account with no StigVidd `Users` row — which admins routinely are, since the dashboard never
provisions one — cannot use this flow at all, because the mail needs the nickname that row
carries. Those passwords are reset in the Keycloak admin console.

## Tokens: what's stored and where

| Token                        | Lifetime governed by                              | Stored in               |
| ---------------------------- | ------------------------------------------------- | ----------------------- |
| **Access token** (JWT)       | Keycloak "Access Token Lifespan" (short, minutes) | SecureStore + in-memory |
| **Refresh token** (offline)  | realm **Offline Session** settings (long-lived)   | SecureStore + in-memory |
| `accessExpiresAt` (epoch ms) | derived from `expires_in`                         | SecureStore + in-memory |

- **Persistence** is `expo-secure-store` (Keychain / Keystore), under keys
  `kc_access_token`, `kc_refresh_token`, `kc_access_expires_at`.
- **In-memory cache** (`accessToken`, `refreshToken`, `accessExpiresAt` module vars)
  exists so the hot path — every API call — doesn't touch SecureStore. `loadTokens()`
  hydrates memory from storage once at startup.

### Why `offline_access` scope

Login requests `scope = "openid profile email offline_access"`. The `offline_access`
part asks Keycloak for an **offline** refresh token. Without it, Keycloak issues an
_online_ refresh token bound to the SSO session, which dies on the realm's **SSO
Session Idle** (default 30 min) / **Session Max** (default 10 h) timeouts — i.e. the
user gets silently logged out after a short time. The offline token's lifetime is
governed instead by the realm's **Offline Session** settings, letting the session
persist long-term across app launches.

## The single choke point: `getValidAccessToken()`

Every authenticated API call routes through `api/core/request.ts` → `getValidAccessToken()`.
It returns a valid access token, refreshing transparently when needed:

```
getValidAccessToken():
  no access AND no refresh token?        → null   (signed out)
  access token still valid (with skew)?  → return it
  no refresh token?                      → null
  otherwise                              → refresh (single-flight), return new access
```

- **Expiry skew.** A token is treated as expired `EXPIRY_SKEW_SECONDS` (30 s) _before_
  its real expiry, so a call never goes out with a token about to die mid-flight.
- **Single-flight refresh.** Concurrent callers share **one** in-flight refresh via
  a module-level `refreshPromise`. This is critical under Keycloak **refresh-token
  rotation**: each refresh invalidates the old refresh token, so two concurrent
  refreshes with the same token would make the second fail with `invalid_grant` and
  log the user out. One shared promise means one rotation.

## Session restore on startup (`restoreSession` + `useInitAuth`)

`useInitAuth()` runs once near the root, **outside any conditional render**, so it
executes even while the first paint is gated on auth resolving (`authLoadingAtom`).
It:

1. Registers the **session-expired handler** (see below).
2. Calls `restoreSession()`, which `loadTokens()` then obtains a token through the
   **same single-flight `getValidAccessToken()`** the API layer uses. This is
   deliberate: the startup refresh and any concurrent first API calls share **one**
   refresh request, so rotation can't log the user out on a cold start.
3. Sets `userAtom` (decoded user or `null`) and flips `authLoadingAtom` to `false`.

`authLoadingAtom` gating avoids an auth-resolution blink (login screen flashing
before the restore completes).

## Transient failure vs genuine rejection (the logout trap)

`refreshGrant()` distinguishes two failure kinds, and this distinction is the whole
ballgame:

- **Genuine rejection** — Keycloak returns `400`/`401` (`invalid_grant`), surfaced as
  `InvalidCredentialsError`. The refresh token is truly dead → **clear tokens** and
  fire `onSessionExpired`.
- **Transient failure** — network error, timeout, 5xx. These must **NOT** clear the
  stored tokens. A momentary connectivity blip would otherwise permanently sign the
  user out. Tokens are left intact so a later call retries.

`requestToken()` only throws `InvalidCredentialsError` on 400/401; every other
non-OK status throws a plain `Error` (transient).

### The session-expired handler

`setSessionExpiredHandler` registers a callback (from `useInitAuth`) fired when a
refresh genuinely fails mid-session. It sets `userAtom = null` and clears the query
cache, so the route guards swap to the login screen instead of stranding the user on
a screen whose API calls all 401. Registered once; cleared on unmount.

## Auth actions (`useAuth`)

State lives in **Jotai atoms**, not React Context — so `useAuth()` works identically
even when read from the component that renders the bootstrap (e.g. `RootLayout`). It
reads the QueryClient from `queryClientAtom` rather than `useQueryClient()` for the
same reason: `useAuth()` runs in `RootLayout`, which sits _above_ the
`QueryClientProvider`, so `useQueryClient()` would throw.

| Action            | Flow                                                                                                                                                                                                                                     |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **login**         | `passwordGrant(email, pw)` → persist tokens → `setUser`                                                                                                                                                                                  |
| **register**      | Backend provisions a **disabled** Keycloak user + StigVidd DB record (`/account/register`) and mails a verification link and code. **No auto-login** — the account cannot log in yet — so the screen routes to the verification step carrying the address. |
| **verify**        | `POST /account/verify-email` with the six-digit code, or the browser opening `GET /account/verify-email?token=…` from the mail. Either enables the Keycloak user and queues the best-effort `welcome` mail; the screen then routes to login. `POST /account/resend-verification` asks for another mail. |
| **logout**        | Unregister push token (best-effort) → `logoutKeycloak()` (revoke at Keycloak + clear tokens) → `setUser(null)` → `queryClient.clear()`                                                                                                   |
| **deleteAccount** | Re-verify identity via `passwordGrant` (throws on wrong pw) → backend deletes DB + Keycloak user → `logout()`                                                                                                                            |

Note register/reset live in `api/auth.ts` and hit the **backend** (which calls the
Keycloak Admin API), not Keycloak directly — the device never holds admin
credentials. Password reset always resolves 2xx (the backend won't reveal whether an
email exists, is verified, or is inside its cooldown).

## Backend: validating the token & roles

The API validates the Keycloak JWT as a bearer token (JWT bearer auth in
`Extensions/AuthExtensions.cs`). `KeycloakRealmRolesTransformation` (an `IClaimsTransformation`) then
flattens Keycloak's `realm_access` claim (`{"roles":["stigvidd-admin",…]}`) into role
claims, so `[Authorize(Roles = …)]` and role policies work. The claims go under the
identity's own `RoleClaimType` — which the Keycloak handler sets to `"role"`, not
`ClaimTypes.Role` — because that is what `IsInRole`, and therefore `RequireRole`, reads.
A malformed claim leaves the principal unchanged rather than throwing.

### The `AdminOnly` policy

`[Authorize]` on its own only proves the caller is a signed-in user — which for this
API means any mobile app user. Everything that manages content or moves data
therefore lives under `Controllers/Admin/` and carries
`[Authorize(Policy = "AdminOnly")]`:

| Controller                             | Routes under `api/v1/admin/` | What it does                            |
| -------------------------------------- | ---------------------------- | --------------------------------------- |
| `AdminController`                      | `export`, `import`           | Whole-environment migration archive     |
| `AdminUserMappingsController`          | user mappings                | Keeps sign-ins working across an import |
| `AdminDashboardController`             | `dashboard`                  | The numbers on the start page           |
| `AdminTrailsController`                | `trails`                     | Trail edits, images, symbol             |
| `TrailImportController`                | `trail-import`               | The Borås sync                          |
| `AdminCityAreasController`             | `city-areas`                 | Areas and their boundaries              |
| `AdminMunicipalitiesController`        | `municipalities`             | Municipalities                          |
| `AdminFacilitiesController`            | `facilities`                 | Facility CRUD + images                  |
| `AdminFacilityImportController`        | `facilities/import`          | Facility import from open data          |
| `AdminFacilityImportSourcesController` | `facilities/import/sources`  | The sources that import reads           |
| `AdminHikeSubmissionsController`       | `hike-submissions`           | Review of hikes sent in to be published |
| `AdminMediaController`                 | `media`                      | Media library + image metadata          |
| `AdminContentReportsController`        | `content-reports`            | The moderation queue                    |
| `AdminUsersController`                 | `users`                      | Users and bans                          |
| `MailTemplatesController`              | `mail-templates`             | Mail copy every recipient reads         |
| `AdminMailOutboxController`            | `mail-outbox`                | The mail queue                          |

`EndpointAuthorizationTests` pins that policy name and the complete list of routes behind
it, so an attribute lost in an edit fails there rather than in production.

The policy requires one realm role, `stigvidd-admin` by default — configurable via
`Authorization:AdminRole` (env `Authorization__AdminRole`). The same role gates
sign-in to the admin web client (`web/src/lib/keycloak-auth.ts`), so a user
missing it never reaches the dashboard *and* would be refused by the API anyway.

No admin route needs the caller to have a StigVidd user row — the realm role alone
is sufficient. That matters because the dashboard never provisions one (nothing in
`web/src` calls `GET api/v1/users`), so an admin who exists only in Keycloak would
otherwise be refused. `AdminTrailsControllerIntegrationTests` pins this.

The public controllers (`TrailsController`, `FacilitiesController`) keep the anonymous
reads plus `POST api/v1/trails/create`, which stayed put but is admin-gated all the
same — it is the one admin route that *does* need a StigVidd user row, since the
service records the trail's `CreatedBy`. The mobile app still calls it
(`app/src/api/trails.ts`), so user-submitted trails are refused until either that
flow moves behind an admin review step or the endpoint is reopened to the `User`
policy; `AddTrail_WithoutAdminRole_ShouldReturnForbidden` pins the current behaviour.

Two test seams back this up: `TestAuthHandler` accepts an `X-Test-Roles` header so
integration tests can assert 403 without the role (`AdminAuthorizationIntegrationTests`
covers one route per admin controller), and `KeycloakRealmRolesTransformationTests`
covers the `realm_access` parsing that the header deliberately bypasses.

## Edge cases — quick reference

| Scenario                                           | Behavior                                                           |
| -------------------------------------------------- | ------------------------------------------------------------------ |
| App relaunched with a valid offline refresh token  | `restoreSession` refreshes silently; user stays signed in.         |
| Access token expired, refresh valid                | Transparent refresh on the next API call (single-flight).          |
| Two API calls race with an expired access token    | Share one refresh promise; only one rotation happens.              |
| Refresh token genuinely rejected (`invalid_grant`) | Tokens cleared, `onSessionExpired` → login screen.                 |
| Network blip during refresh                        | Tokens **kept**; retried later. User not logged out.               |
| Wrong password on login / delete                   | `InvalidCredentialsError` surfaced to the screen.                  |
| Password-reset link prefetched by a mail scanner   | Form is served; the link stays usable. Only the POST spends it.    |
| Password-reset link used twice                     | 410 — the second POST changes nothing.                             |
| New password refused by the realm policy           | Form re-rendered with a message; the link is still usable.         |
| Password reset while signed in elsewhere           | That session survives — the reset revokes nothing. See the note.   |
| Register succeeds                                  | Account exists but is **disabled**; user goes to the verification screen. |
| Login before verifying                             | Keycloak 400 `Account disabled` → `AccountNotVerifiedError` → verification screen with a resend, **not** "wrong password". |
| Verification link followed twice (or prefetched)   | Reported as success — a mail scanner must not burn the user's link. |
| Verification link or code expired                  | 410 / "request a new email"; the resend is cooldown-limited. |
| Logout                                             | Session revoked at Keycloak, tokens wiped, query cache cleared.    |
| SSO idle/max timeout                               | Irrelevant — offline token isn't bound to the SSO session.         |

## Tunable constants (`keycloak-auth.ts`)

| Constant              | Value                                 | Meaning                                                           |
| --------------------- | ------------------------------------- | ----------------------------------------------------------------- |
| `SCOPE`               | `openid profile email offline_access` | `offline_access` is what makes the session long-lived.            |
| `EXPIRY_SKEW_SECONDS` | 30 s                                  | Refresh this long before actual expiry to avoid mid-flight death. |
| `STORAGE_KEYS`        | `kc_*`                                | SecureStore keys for the three persisted values.                  |
