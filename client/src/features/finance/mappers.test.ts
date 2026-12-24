import {
  majorToMinor,
  minorToMajor,
  minutesSince,
  toAccount,
  toApiCategory,
  toBudget,
  toRecurring,
  toTransaction,
} from "./mappers";

describe("money conversion", () => {
  it("converts minor units using the currency exponent", () => {
    expect(minorToMajor(-12743, "USD")).toBe(-127.43);
    expect(minorToMajor(1500, "JPY")).toBe(1500);
  });

  it("rounds user input to whole minor units without float drift", () => {
    expect(majorToMinor(19.99, "USD")).toBe(1999);
    expect(majorToMinor(1.005, "USD")).toBe(101);
    expect(majorToMinor(0.1 + 0.2, "USD")).toBe(30);
    expect(majorToMinor(1234.4, "JPY")).toBe(1234);
  });
});

describe("mappers", () => {
  it("maps API enums to the app's labels", () => {
    expect(toApiCategory("Groceries")).toBe("GROCERIES");
    const account = toAccount({
      id: "a",
      name: "Checking",
      bank: "Chase",
      type: "CHECKING",
      color: "BRAND",
      balanceMinor: 842055,
      currency: "USD",
      syncStatus: "SYNCED",
      lastSyncedAt: null,
      lastSyncError: null,
    });
    expect(account).toMatchObject({ type: "Checking", color: "brand", balance: 8420.55 });
  });

  it("keeps the sign of a transaction and treats a missing note as undefined", () => {
    const transaction = toTransaction(
      {
        id: "t",
        accountId: "a",
        merchant: "Netflix",
        category: "SUBSCRIPTIONS",
        amountMinor: -1549,
        occurredAt: "2026-09-07T00:00:00.000Z",
        note: null,
        isRecurring: true,
      },
      "USD",
    );
    expect(transaction).toMatchObject({
      category: "Subscriptions",
      amount: -15.49,
      note: undefined,
      recurring: true,
    });
  });

  it("only surfaces recurring price increases", () => {
    const base = {
      id: "r",
      merchant: "Con Edison",
      category: "UTILITIES" as const,
      cadence: "MONTHLY" as const,
      amountMinor: 8420,
      direction: "outflow" as const,
      nextDate: "2026-10-04T00:00:00.000Z",
      source: "DETECTED" as const,
      accountId: null,
      lastPostedAt: null,
    };
    expect(toRecurring({ ...base, priceChangeMinor: 640 }, "USD").priceChange).toBe(6.4);
    expect(toRecurring({ ...base, priceChangeMinor: -200 }, "USD").priceChange).toBeUndefined();
    expect(toRecurring({ ...base, priceChangeMinor: null }, "USD").priceChange).toBeUndefined();
  });

  it("maps the cadence, source and account of a scheduled payment", () => {
    const payment = toRecurring(
      {
        id: "r",
        merchant: "Gym",
        category: "HEALTH",
        cadence: "BIWEEKLY",
        amountMinor: 4500,
        direction: "outflow",
        nextDate: "2026-10-04T00:00:00.000Z",
        priceChangeMinor: null,
        source: "SCHEDULED",
        accountId: "acc",
        lastPostedAt: "2026-09-20T00:00:00.000Z",
      },
      "USD",
    );
    expect(payment).toMatchObject({
      cadence: "biweekly",
      source: "scheduled",
      accountId: "acc",
      amount: 45,
      category: "Health",
      lastPostedAt: "2026-09-20T00:00:00.000Z",
    });
  });

  it("computes minutes since a timestamp", () => {
    const now = Date.parse("2026-09-07T12:00:00Z");
    expect(minutesSince("2026-09-07T11:58:00Z", now)).toBe(2);
    expect(minutesSince(null, now)).toBeNull();
    expect(minutesSince("2026-09-07T12:05:00Z", now)).toBe(0);
  });
});

describe("toBudget", () => {
  it("maps minor units and categories, and keeps JPY whole", () => {
    expect(
      toBudget({ id: "b", category: "HEALTH", limitMinor: 20_000, spentMinor: 4_550 }, "USD"),
    ).toEqual({ id: "b", category: "Health", limit: 200, spent: 45.5 });
    expect(
      toBudget({ id: "b", category: "DINING", limitMinor: 30_000, spentMinor: 1_200 }, "JPY"),
    ).toMatchObject({ limit: 30_000, spent: 1_200 });
  });
});
