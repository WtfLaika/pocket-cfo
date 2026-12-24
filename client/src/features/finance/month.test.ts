import {
  currentMonthUtc,
  isValidMonth,
  monthRangeIso,
  shiftMonth,
} from "./month";

describe("month helpers", () => {
  it("reads the month in UTC, not local time", () => {
    expect(currentMonthUtc(new Date("2026-12-31T23:30:00Z"))).toBe("2026-12");
    expect(currentMonthUtc(new Date("2027-01-01T00:00:00Z"))).toBe("2027-01");
  });

  it("shifts across year boundaries", () => {
    expect(shiftMonth("2026-01", -1)).toBe("2025-12");
    expect(shiftMonth("2026-12", 1)).toBe("2027-01");
    expect(shiftMonth("2026-03", -14)).toBe("2025-01");
  });

  it("builds an inclusive range that ends just before the next month", () => {
    expect(monthRangeIso("2026-02")).toEqual({
      from: "2026-02-01T00:00:00.000Z",
      to: "2026-02-28T23:59:59.999Z",
    });
    expect(monthRangeIso("2026-12").to).toBe("2026-12-31T23:59:59.999Z");
  });

  it("validates the YYYY-MM format", () => {
    expect(isValidMonth("2026-07")).toBe(true);
    expect(isValidMonth("2026-13")).toBe(false);
    expect(isValidMonth("2026-7")).toBe(false);
    expect(isValidMonth(undefined)).toBe(false);
  });
});
