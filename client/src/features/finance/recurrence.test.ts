import { addCadence } from "./recurrence";

const day = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

describe("addCadence", () => {
  it("adds whole weeks", () => {
    expect(day(addCadence(new Date(2026, 0, 28, 15, 30), "weekly"))).toBe("2026-02-04");
    expect(day(addCadence(new Date(2026, 11, 25), "biweekly"))).toBe("2027-01-08");
  });

  it("adds months and clamps to the end of a shorter month", () => {
    expect(day(addCadence(new Date(2026, 0, 31), "monthly"))).toBe("2026-02-28");
    expect(day(addCadence(new Date(2028, 0, 31), "monthly"))).toBe("2028-02-29");
    expect(day(addCadence(new Date(2026, 11, 15), "monthly"))).toBe("2027-01-15");
  });

  it("adds quarters and years", () => {
    expect(day(addCadence(new Date(2026, 10, 30), "quarterly"))).toBe("2027-02-28");
    expect(day(addCadence(new Date(2028, 1, 29), "yearly"))).toBe("2029-02-28");
    expect(day(addCadence(new Date(2026, 4, 4), "yearly"))).toBe("2027-05-04");
  });

  it("drops the time of day", () => {
    const result = addCadence(new Date(2026, 4, 4, 23, 59), "weekly");
    expect([result.getHours(), result.getMinutes()]).toEqual([0, 0]);
  });
});
