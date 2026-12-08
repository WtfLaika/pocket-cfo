/**
 * Neutralises spreadsheet formula injection: a cell that starts with = + - @
 * (or a tab/CR) is interpreted as a formula by Excel/Sheets, so it is
 * prefixed with an apostrophe. Apply to free text only, never to numbers.
 */
export function sanitizeCsvText(value: string | null | undefined): string {
  if (!value) return '';
  return /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
}
