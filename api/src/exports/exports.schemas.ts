import { z } from 'zod';

import { isoDateTime } from '../common/finance.js';

export const exportQuerySchema = z.object({
  from: isoDateTime.optional(),
  to: isoDateTime.optional(),
});
export type ExportQuery = z.infer<typeof exportQuerySchema>;
