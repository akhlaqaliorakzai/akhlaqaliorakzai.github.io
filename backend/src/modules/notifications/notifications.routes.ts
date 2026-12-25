import { Router } from "express";
import { asyncHandler } from "../../middleware/error-handler.js";
import { requireAuth } from "../../middleware/require-auth.js";
import { listNotificationsQuerySchema } from "./notifications.schemas.js";
import { listNotificationsForUser, markAllNotificationsRead, markNotificationRead } from "./notifications.service.js";

export const notificationsRouter = Router();

// Any authenticated role (Creator, Brand, Admin) has its own notifications —
// unlike most of this codebase's routers, this one is deliberately not
// split per-role, since the data model and access rule are identical for
// all three: always exactly the caller's own rows.
notificationsRouter.use(requireAuth);

notificationsRouter.get(
  "/",
  asyncHandler(async (req, res) => {
    const query = listNotificationsQuerySchema.parse(req.query);
    const result = await listNotificationsForUser(req.user!.id, query);
    res.json(result);
  }),
);

notificationsRouter.post(
  "/read-all",
  asyncHandler(async (req, res) => {
    await markAllNotificationsRead(req.user!.id);
    res.json({ ok: true });
  }),
);

notificationsRouter.post(
  "/:id/read",
  asyncHandler(async (req, res) => {
    const notification = await markNotificationRead(req.params.id, req.user!.id);
    res.json({ notification });
  }),
);
