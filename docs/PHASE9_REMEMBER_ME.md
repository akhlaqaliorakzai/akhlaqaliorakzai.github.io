# Browser Password Manager Support & "Remember Me" (Phase 9)

Status: **implemented and tested**, not a proposal. Two related but independent features: (1)
making the login/registration forms correctly compatible with Chrome and other browser password
managers, and (2) a "Remember me" checkbox controlling session persistence, built entirely on the
*existing* `express-session` + `connect-pg-simple` architecture — no new auth mechanism, no JWT,
no second session store.

## 1. Inspection findings (required before any change)

A full inspection of the existing session architecture — `backend/src/middleware/session.ts`,
`auth.routes.ts`, `auth.schemas.ts`, `require-auth.ts`, the `Session` Prisma model, and the
frontend's `login-page.tsx`/`auth-provider.tsx`/`auth.service.ts` — found:

- **Autocomplete was already mostly correct.** Registration/accept-invite/change-password password
  fields already used `new-password`/`current-password` correctly from earlier phases. Only two
  fields needed a fix: the login page's and the Creator registration form's email fields both used
  `autocomplete="email"` — Chrome's own documented guidance for forms pairing an identifier with a
  password field (sign-in *or* sign-up) is `autocomplete="username"`, which is what actually lets
  the browser associate a saved/new credential with that identifier field. Changed both to
  `"username"`; the input `type` stays `"email"` (that's a separate HTML attribute from
  `autocomplete` and controls browser validation/keyboard, not credential behavior).
- **No existing "remember me" distinction existed to preserve.** The session cookie's `cookie.maxAge`
  was unconditionally hardcoded to 7 days for every single login — there was no code path that ever
  produced a true browser-session cookie. This means the task's framing ("if unchecked, preserve
  the existing normal browser-session behavior") describes a distinction that **did not actually
  exist yet**, not one being preserved. Building "remember me" as specified necessarily means
  introducing real session-vs-persistent-cookie behavior for the first time — see §3 for exactly
  what "unchecked" now means and why that's the correct interpretation, not scope creep.
- **Server-side expiration was already real**, just not configurable per-login. Session rows live
  in the `session` Postgres table (`backend/prisma/schema.prisma`'s `Session` model,
  `@@map("session")`), driven entirely by `connect-pg-simple` (a dedicated `pg.Pool`, not Prisma at
  runtime — see that file's own comment). Its `get()` query is
  `WHERE sid = $1 AND expire >= to_timestamp($2)` — a session past its stored `expire` is simply
  invisible to the server, regardless of whether the browser's own cookie "looks" expired or not.
  Automatic pruning (`connect-pg-simple`'s default `pruneSessionInterval`, ~15 min) actually deletes
  expired rows from the table, so expired sessions don't accumulate forever either.
- **`require-auth.ts` already re-checks `User.isActive` fresh from the database on every request**,
  independent of session lifetime — so account deactivation already invalidated *any* session
  (persistent or not) with zero changes needed here.
- **`changePassword()` already deletes every other session for the user** by querying
  `session.sess->>'userId'` (not by session "type") — so this, too, needed zero changes to correctly
  invalidate a persistent session on another device when the password changes.
- **CSRF is fully independent of session state** (`backend/src/middleware/csrf.ts` is a stateless
  double-submit HMAC scheme specifically so it works pre-login) — "remember me" has no interaction
  with CSRF at all.

Given all of the above, "remember me" turned out to need only a handful of surgical, additive
changes rather than any architectural change — and the task's own fallback clause ("if the existing
session architecture cannot safely support persistent sessions... explain the limitation") does not
apply: it can, and does.

## 2. Browser password-manager compatibility (Feature 1)

| Field | Before | After |
|---|---|---|
| Login email (`src/pages/login-page.tsx`) | `autocomplete="email"` | `autocomplete="username"` |
| Login password | `autocomplete="current-password"` | unchanged (already correct) |
| Creator registration email (`creator-register-form.tsx`) | `autocomplete="email"` | `autocomplete="username"` |
| Creator registration password | `autocomplete="new-password"` | unchanged (already correct) |
| Accept-invite password / confirm password | `autocomplete="new-password"` ×2 | unchanged (already correct; no email field on that form at all — the email is fixed by the invitation, not user-entered) |
| Change-password current/new/confirm | `current-password`/`new-password`/`new-password` | unchanged (already correct) |

All forms already use real `<label htmlFor>` + `<input id>` pairs, stable field names (via
React Hook Form's `register()`), and real `type="email"`/`type="password"` inputs inside a real
`<form onSubmit>` — nothing here needed to change for "proper HTML form semantics." No browser
password-manager functionality was disabled anywhere (no `autocomplete="off"` was ever present).

**Not independently verified**: an actual Chrome save-password/update-password infobar rendering.
This QA ran against a headless, Playwright-automation-controlled Chromium instance — browsers
deliberately suppress native password-manager UI chrome (infobars, the save-password prompt) under
automation control, and a true verification would require a real, non-automated browser session
with a real Google/Chrome profile. What *was* verified (§6) is the mechanism that **enables** that
prompt — correct `autocomplete` attributes and real form semantics — not the prompt's own
appearance, which this task's own instructions explicitly warn against overclaiming.

## 3. "Remember me" (Feature 2)

### What changed

- `backend/src/middleware/session.ts`: the base cookie config no longer hardcodes `maxAge` at all
  — a fresh/regenerated session is a true browser-session cookie by default. A new
  `applyRememberMe(req, rememberMe: boolean)` is called once, right after `req.session.regenerate()`
  in `/api/auth/login` and `/api/auth/google`; when `rememberMe` is true it sets
  `req.session.cookie.maxAge = PERSISTENT_SESSION_MAX_AGE_MS` (14 days — both constants exported
  from this file). When false (or omitted), it does nothing — the session is left exactly as
  `regenerate()` produced it.
- The `PgSession` store now passes an explicit `ttl: 60 * 60 * 24` (1 day, in seconds). This isn't
  a new behavior — `connect-pg-simple`'s own `getExpireTime()` already fell back to this exact
  value (`this.ttl || ONE_DAY`, where `ONE_DAY = 86400`) whenever a session has no
  `cookie.maxAge`/`expires` — but it was an *implicit library default* before. Making it explicit
  turns "a normal session can't live forever even if the browser tab never closes" into a visible,
  intentional decision in this codebase rather than something that happened to be true by accident
  of a dependency's defaults. Combined with `rolling: true` (unchanged, pre-existing), every
  request an active normal session makes slides this 1-day window forward — so an idle-but-never-
  closed tab still times out after a day of *inactivity*, while active use keeps it alive
  indefinitely, exactly the way "rolling"/sliding-window session expiry is supposed to work.
- `loginSchema`/`googleSignInSchema` (`backend/src/modules/auth/auth.schemas.ts`) gained an
  optional `rememberMe: z.boolean().optional().default(false)` field. `/register` and
  `/brand-invitations/:token/accept` deliberately did **not** gain this field — neither has a
  "remember me" checkbox in the UI (per the task's own "do not add a Remember Me checkbox to
  unrelated forms"), so both simply get the new default (a true session cookie) with no code
  change needed in either route.
- Frontend: `src/features/auth/types/login-schema.ts` gained the same field;
  `auth-provider.tsx`'s `login()`/`loginWithGoogle()` both gained an optional third/second
  `rememberMe` parameter (default `false`) that's threaded straight through to
  `auth.service.ts`'s `login()`/`google()`, which include it in the POST body. `login-page.tsx`
  added a checkbox (React Hook Form field `rememberMe`, default unchecked) between the password
  field and the submit button, with the exact copy specified: **"Remember me"** /
  *"Keep me signed in on this device."* Google's own button fires outside `handleSubmit`, so its
  credential handler reads the checkbox's live value via `getValues("rememberMe")` at call time —
  the one place "remember me" applies to the Google flow too, per the requirement that both flows
  share the same backend session behavior.

### Exact lifetimes and cookie attributes

| | Normal (unchecked) | Persistent (checked) |
|---|---|---|
| Browser-visible cookie | No `Max-Age`/`Expires` at all — dies when the browser closes | `Expires` set ~14 days out (`node`'s `cookie` package serializes an explicit `maxAge` as `Expires`, never emits a literal `Max-Age=` attribute — verified by inspecting the real `Set-Cookie` header, not assumed) |
| Server-side (`session.expire` column) | `now() + 1 day`, refreshed every request (`rolling: true`) | `now() + 14 days`, from the same `maxAge` value the cookie itself used — cookie and store can't drift apart |
| `httpOnly` | `true` (unchanged — never exposed to JS either way) | `true` |
| `secure` | `isProduction` (unchanged) | `isProduction` (unchanged) |
| `sameSite` | `"none"` in production, `"lax"` in dev (unchanged) | same |
| Session ID regeneration | `req.session.regenerate()` runs before either case, same as every pre-existing login route | same |

## 4. Testing

**Backend** (`backend/tests/remember-me.test.ts`, 16 new tests, run alongside the full suite —
**354/354 passing**): cookie persistence (no `Expires` when unchecked; ~14-day `Expires` when
checked; `rememberMe` defaults to `false` when the field is omitted entirely; Secure/HttpOnly/
SameSite preserved in both cases), server-side expiration enforcement (manually expiring a
session's `expire` column in the database and confirming the *next* request is rejected — for both
a persistent and a normal session, proving the server's own check is what matters, not anything the
client-side cookie "looks like"), logout invalidating a persistent session specifically (not just
a normal one), password change invalidating a persistent session on another device while leaving
the device that made the change logged in, account deactivation killing an active persistent
session on its very next request, Google sign-in respecting `rememberMe` in both directions, and
Creator/Brand/Admin all logging in correctly with `rememberMe` both true and false (including that
`onboardingComplete` and role-gated route rejection are completely unaffected by cookie
persistence).

One pre-existing test (`auth-provider.test.tsx`) needed a one-line update: its assertion on
`authService.login`'s call arguments was written before `login()` gained a third parameter, so it
needed `false` added to the expected call (the production code always passes `rememberMe` through,
defaulting to `false`) — this was a mechanical adjustment to match the new real signature, not a
weakening of what the test actually verifies.

**Frontend** (`src/pages/login-page.test.tsx`, 7 new tests): correct `autocomplete` attributes on
both fields, real `type="email"`/`type="password"`/`type="submit"` semantics, the checkbox
defaulting to unchecked, the exact required copy being present, submitting with the checkbox
unchecked calling `login(email, password, false)`, submitting checked calling
`login(email, password, true)`, and a server error being surfaced without losing the checkbox's
checked state.

Full regression run after this phase: backend 354/354, frontend 43/43, clean `tsc -b` (both
projects), clean `eslint` (both projects, pre-existing unrelated warnings only), clean production
`vite build`.

## 5. Real browser QA (Playwright, headless Chromium — same setup as prior phases)

18/18 checks passed. Verified directly against the real `Set-Cookie` response and the browser's
own cookie jar (`page.context().cookies()`), not just HTTP status codes:

- Login form's `autocomplete` attributes read back correctly from the live DOM.
- Checkbox defaults unchecked; required copy ("Remember me" / "Keep me signed in on this device.")
  is visible.
- A normal login's `cl_session` cookie has `expires === -1` (Playwright's own representation of
  "no expiration set" — i.e. a true session cookie), is `httpOnly`, and `sameSite: "Lax"` in dev.
- Logging out clears the cookie from the browser entirely.
- A remember-me login's cookie has a real future `expires` timestamp, confirmed to be ~14.00 days
  out (not just "> 0").
- **Persistence-across-restart simulation**: the remember-me cookie was captured and seeded into a
  brand-new, unrelated browser context (no shared state with the original), which then successfully
  loaded `/app/creator` without being redirected to `/login` — demonstrating the cookie alone is
  sufficient for the server to recognize the session, which is the actual mechanism a real browser
  restart relies on.
- Mobile viewport (390×844): the checkbox and its label remain visible and usable; no layout
  breakage.
- No unexpected console errors or failed requests — the only console noise observed (periodic
  401s from unauthenticated `/api/auth/me` polling, and Google Identity Services script-load
  failures) is pre-existing sandbox noise already documented in this project's "Known limitations"
  (no outbound network route to Google's CDN in this environment), unrelated to this phase's
  changes.

**Honest limitation, stated per the task's own instruction**: this QA cannot and does not claim to
have verified an actual browser restart (a real OS-level Chrome process fully exiting and
relaunching) or Chrome's native save-password prompt. Playwright's browser contexts don't model
"the OS deletes true session cookies when the browser process exits" — a session cookie, if you
manually copy it into a new context the way this QA's "restart simulation" does, would be copied
along with everything else; the test above intentionally only exercises the **persistent** cookie's
survival, which is the one case this feature actually needs to guarantee. What a true session
cookie does when a real browser's last window closes is a property of the browser itself, outside
what any Playwright-driven check can directly observe.

## 6. Security

- Session IDs are never exposed to JavaScript (`httpOnly: true`, unchanged, both cookie types).
- Session ID regeneration on successful authentication (`req.session.regenerate()`) is unchanged —
  it already ran before this phase and still runs identically for both a normal and a persistent
  login.
- CSRF protection (`backend/src/middleware/csrf.ts`) is untouched — it has no dependency on session
  lifetime, and none was introduced.
- Role/tenant isolation (`require-auth.ts`, `require-role.ts`, brand-ownership checks) is untouched
  — none of it is session-lifetime-aware, and a persistent session is rejected by all the same
  checks a normal one would be (verified directly: a Creator's *persistent* session gets the same
  `403` from an Admin-only route a normal one would).
- No password, session token, or any session identifier is ever stored in `localStorage`,
  `sessionStorage`, or any custom application storage — the only thing `AuthProvider` ever holds in
  React state is `{ id, email, role, onboardingComplete, hasPassword }`, unchanged from before this
  phase.

## 7. Known limitations

- Chrome's native save-password/update-password UI itself was not independently observed (§2) —
  only the mechanism that enables it.
- A true OS-level "browser fully closes and reopens" was not and cannot be directly simulated by
  Playwright (§5) — the persistent cookie's survival was verified by the equivalent, meaningful
  check (a fresh, unrelated browser context recognizing the session from the cookie alone).
- The 1-day normal-session inactivity cap and 14-day persistent-session cap are both fixed
  constants, not admin-configurable — consistent with this being a V1 feature built on existing
  infrastructure, not a new settings surface.
