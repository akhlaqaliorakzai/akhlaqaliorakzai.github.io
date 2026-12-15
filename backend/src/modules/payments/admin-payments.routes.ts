import { Router } from "express";
import { asyncHandler } from "../../middleware/error-handler.js";
import { requireAuth } from "../../middleware/require-auth.js";
import { requireRole } from "../../middleware/require-role.js";
import { createPaymentSchema, listPaymentsQuerySchema, updatePaymentStatusSchema } from "./payments.schemas.js";
import { createPayment, listPaymentsForAdmin, updatePaymentStatus } from "./payments.service.js";

export const adminPaymentsRouter = Router();

adminPaymentsRouter.use(requireAuth, requireRole("ADMIN"));

adminPaymentsRouter.get(
  "/",
  asyncHandler(async (req, res) => {
    const query = listPaymentsQuerySchema.parse(req.query);
    const result = await listPaymentsForAdmin(query);
    res.json(result);
  }),
);

adminPaymentsRouter.post(
  "/",
  asyncHandler(async (req, res) => {
    const input = createPaymentSchema.parse(req.body);
    const payment = await createPayment(input, req.user!.id);
    res.status(201).json({ payment });
  }),
);

adminPaymentsRouter.post(
  "/:id/status",
  asyncHandler(async (req, res) => {
    const input = updatePaymentStatusSchema.parse(req.body);
    const payment = await updatePaymentStatus(req.params.id, input.status, input.txReference, req.user!.id);
    res.json({ payment });
  }),
);
