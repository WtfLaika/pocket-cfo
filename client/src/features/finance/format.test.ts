import { formatMoney, parseLocalizedNumber } from "./format";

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
