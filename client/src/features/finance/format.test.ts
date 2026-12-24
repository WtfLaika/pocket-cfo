import {
  daysUntilUtc,
  formatMoney,
  formatShortDateUtc,
  fromDateOnly,
  monthlyEquivalent,
  parseLocalizedNumber,
  toDateOnly,
} from "./format";

describe("date-only helpers", () => {
  it("shows a UTC date-only value on its own calendar day", () => {
    expect(formatShortDateUtc("2026-03-05T00:00:00.000Z", "en-US")).toBe(
      "Mar 5, 2026",
    );
  });

  it("round-trips a calendar day through the picker's local date", () => {
    const picked = fromDateOnly("2026-12-31T00:00:00.000Z");
    expect([picked.getFullYear(), picked.getMonth(), picked.getDate()]).toEqual([
      2026, 11, 31,
    ]);
    expect(toDateOnly(picked)).toBe("2026-12-31");
    expect(toDateOnly(new Date(2026, 0, 5, 23, 59))).toBe("2026-01-05");
  });

  it("counts whole UTC days until a due date", () => {
    const now = new Date("2026-05-10T22:30:00.000Z");
    expect(daysUntilUtc("2026-05-10T00:00:00.000Z", now)).toBe(0);
    expect(daysUntilUtc("2026-05-13T00:00:00.000Z", now)).toBe(3);
    expect(daysUntilUtc("2026-05-08T00:00:00.000Z", now)).toBe(-2);
  });

  it("converts any cadence to a monthly cost", () => {
    expect(monthlyEquivalent(12, "monthly")).toBe(12);
    expect(monthlyEquivalent(120, "yearly")).toBe(10);
    expect(monthlyEquivalent(30, "quarterly")).toBe(10);
    expect(monthlyEquivalent(12, "weekly")).toBeCloseTo(52);
    expect(monthlyEquivalent(12, "biweekly")).toBeCloseTo(26);
  });
});

describe("localized finance formatting", () => {
  it("formats currency using the selected locale and currency code", () => {
    expect(formatMoney(1234.5, "USD", "en-US")).toBe("$1,234.50");
    expect(formatMoney(12345.5, "EUR", "es-ES")).toContain("12.345,50");
  });

  it("parses decimal and grouping separators for English and Spanish", () => {
    expect(parseLocalizedNumber("1,234.56", "en-US")).toBe(1234.56);
    expect(parseLocalizedNumber("1.234,56", "es-ES")).toBe(1234.56);
  });

  it("accepts keyboard decimal separators independent of the app locale", () => {
    expect(parseLocalizedNumber("12.50", "es-ES")).toBe(12.5);
    expect(parseLocalizedNumber("12,50", "en-US")).toBe(12.5);
    expect(parseLocalizedNumber("12,50", "es-ES")).toBe(12.5);
    expect(parseLocalizedNumber("12.50", "en-US")).toBe(12.5);
  });

  it("rejects ambiguous or malformed grouping instead of changing the amount", () => {
    expect(parseLocalizedNumber("1,234", "en-US")).toBeNaN();
    expect(parseLocalizedNumber("1.234", "es-ES")).toBeNaN();
    expect(parseLocalizedNumber("12,50.00", "en-US")).toBeNaN();
    expect(parseLocalizedNumber("12.50,00", "es-ES")).toBeNaN();
    expect(parseLocalizedNumber("1,234,567", "en-US")).toBeNaN();
  });

  // Hermes on iOS ships Intl.NumberFormat without formatToParts.
  it("parses without Intl.NumberFormat.prototype.formatToParts", () => {
    const prototype = Intl.NumberFormat.prototype;
    const original = Object.getOwnPropertyDescriptor(prototype, "formatToParts")!;
    Reflect.deleteProperty(prototype, "formatToParts");
    try {
      expect(parseLocalizedNumber("", "en")).toBe(0);
      expect(parseLocalizedNumber("1,234.56", "en")).toBe(1234.56);
      expect(parseLocalizedNumber("1.234,56", "es")).toBe(1234.56);
      expect(parseLocalizedNumber("12,50", "es")).toBe(12.5);
    } finally {
      Object.defineProperty(prototype, "formatToParts", original);
    }
  });
});
