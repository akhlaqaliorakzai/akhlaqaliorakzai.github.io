# In-App Notifications (Phase 6)

No paid services, no email/SMS, no websocket/real-time infrastructure — exactly as required. The
frontend polls `GET /api/notifications` (every 45s while the app shell is mounted, plus on-demand
on dropdown open and on the dedicated page); nothing pushes to the client.

## 1. Data model

New `Notification` model: `userId`, `type` (`NotificationType` enum), `title`, optional `body`,
optional `targetType`/`targetId` (a deep-link hint, e.g. `"Campaign"`/`"<id>"` — informational
only, never re-checked as an authorization decision; the real route still independently enforces
access when it loads), `readAt` (null = unread), `createdAt`. Purely additive — new enum, new
table, nothing existing touched. Migration: `20261222010000_add_notifications`.

## 2. Which events notify whom

| Event | Who gets notified |
|---|---|
| Brand submits a campaign for review | Every Admin |
| Admin decides on a campaign review (approve/reject/request changes) | The campaign's Brand |
| Creator submits or resubmits a deliverable | Every Admin |
| Admin forwards a submission to the brand | That campaign's Brand |
| Admin decides on a submission directly (no forward) | The submitting Creator |
| Brand decides on a forwarded submission | The submitting Creator |

This is the same set of state-changing actions already covered by `writeAuditLog` calls in
`brand-campaign-review.service.ts` and `submissions.service.ts` — `createNotification`/
`notifyAdmins` (`backend/src/utils/notifications.ts`) are called right alongside the existing
audit-log call at each site, never as a separate pass. Both helpers never throw (same discipline
as `writeAuditLog`) — a notification failure must not break the request that triggered it.

"Every Admin" exists because there's no single "admin inbox" user — `notifyAdmins` fans the same
notification out to every `ADMIN`-role account via `createMany`.

## 3. Endpoints

All three are identical in shape across Creator/Brand/Admin — unlike most of this codebase's
routers, `notificationsRouter` is intentionally not split per role, since "list my own
notifications" needs no role-specific logic.

- `GET /api/notifications` — paginated, optional `?unreadOnly=true`, always returns `unreadCount`.
- `POST /api/notifications/:id/read` — mark one of the caller's own as read. `404`, not `403`, on
  someone else's id (same anti-probing pattern used everywhere else in this codebase).
- `POST /api/notifications/read-all` — mark every unread one as read.

## 4. Frontend

- `NotificationBell` (`src/features/notifications/components/notification-bell.tsx`) in
  `AppLayout`'s topbar — bell icon, unread-count badge, dropdown of the 8 most recent, "mark all
  read," and a link to the full page.
- `/app/notifications` (`notifications-page.tsx`) — full paginated list. Mounted role-agnostically
  (a sibling of `unauthorized`, not nested under any role's `RouteGuard` branch), since all three
  roles need the identical page.
- Clicking a notification marks it read. Only `targetType: "Campaign"` notifications are a real
  clickable deep link (to that role's own campaign detail route) — `Submission`-type notifications
  deliberately show text only. Resolving a submission's parent campaign just to build a URL would
  need an extra backend lookup nothing in the brief asked for; the notification's own title/body
  already states what happened without it.

## 5. Test results

- Backend: 9 new tests in `backend/tests/notifications.test.ts` (every event-to-recipient mapping
  in §2, mark-one-read, mark-all-read, and that a user cannot mark another user's notification
  read). Full suite: **289/289 passing** (280 prior + 9 new).
- Frontend: `tsc -b --noEmit`, `eslint`, and the existing 20 tests all clean. One real bug caught
  and fixed during this phase: `NotificationBell`'s background poll had no `.catch()`, which
  surfaced as 10 unhandled-rejection errors when the frontend test suite rendered `AppLayout`
  against an unmocked `notificationsService` — fixed by catching and `console.error`-ing instead
  of leaving it unhandled (same defensive pattern used everywhere else for non-critical background
  fetches).
- `vite build`: clean.
- Live verification: real HTTP requests against the running dev backend walked brand-submits →
  Admin receives a `CAMPAIGN_SUBMITTED_FOR_REVIEW` notification → Admin marks it read
  (`readAt` populated) → Admin approves the campaign review → Brand receives the matching
  `CAMPAIGN_REVIEWED` / "Your campaign was approved" notification. API-level verification via
  curl against a live Postgres-backed server, not browser-level — consistent with every earlier
  phase's verification in this project.
