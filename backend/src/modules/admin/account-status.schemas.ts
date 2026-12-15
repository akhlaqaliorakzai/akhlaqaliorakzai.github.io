import { z } from "zod";

export const setActiveStatusSchema = z.object({
  isActive: z.boolean(),
});

export type SetActiveStatusInput = z.infer<typeof setActiveStatusSchema>;
