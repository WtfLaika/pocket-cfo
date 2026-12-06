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
});