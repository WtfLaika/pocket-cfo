import { z } from 'zod';

export const categorySchema = z.enum([
  'GROCERIES',
  'SUBSCRIPTIONS',
  'INCOME',
  'DINING',
  'TRANSPORT',
  'UTILITIES',
  'SOFTWARE',
  'HEALTH',
]);

export const accountTypeSchema = z.enum([
  'CHECKING',
  'SAVINGS',
  'CREDIT',
  'INVESTMENT',
]);
export const accountColorSchema = z.enum([
  'ACCENT',
  'INFO',
  'WARNING',
  'BRAND',
]);

/** A signed integer amount in minor units. */
export const minorAmountSchema = z.number().int().safe();

export const uuidParam = z.uuid();

export const isoDateTime = z.iso
  .datetime({ offset: true })
  .transform((value) => new Date(value));
