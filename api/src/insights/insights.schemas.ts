import { z } from 'zod';

export const insightsQuerySchema = z.object({
  /** Length of the analysed window ending now; compared with the window before it. */
  days: z.coerce.number().int().min(7).max(365).default(30),
});
export type InsightsQuery = z.infer<typeof insightsQuerySchema>;
