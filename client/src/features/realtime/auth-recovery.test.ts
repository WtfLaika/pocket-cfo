import { ApiError } from "@/lib/api/http";

import { createAuthRecovery } from "./auth-recovery";

function setup(refresh: () => Promise<string | null> = async () => "token") {
  const refreshMock = jest.fn(refresh);
  const connect = jest.fn();
  // random = 1 puts every delay at the top of its jitter range.
  const recovery = createAuthRecovery({ refresh: refreshMock, connect, random: () => 1 });
  return { recovery, refresh: refreshMock, connect };
}

const wait = (ms: number) => jest.advanceTimersByTimeAsync(ms);

describe("socket auth recovery", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it("refreshes and reconnects at once after the first rejection", async () => {
    const { recovery, connect } = setup();
    recovery.onRejected();
    await wait(0);
    expect(connect).toHaveBeenCalledTimes(1);
  });

  it("backs off when the server keeps rejecting fresh tokens", async () => {
    const { recovery, refresh } = setup();
    recovery.onRejected();
    await wait(0);

    for (const [calls, delay] of [[2, 15_000], [3, 30_000], [4, 60_000]]) {
      recovery.onRejected();
      await wait(delay - 1);
      expect(refresh).toHaveBeenCalledTimes(calls - 1);
      await wait(1);
      expect(refresh).toHaveBeenCalledTimes(calls);
    }
  });

  it("keeps retrying a failing refresh, at most five minutes apart", async () => {
    const { recovery, refresh } = setup(async () => {
      throw new ApiError(503, "Unavailable");
    });
    recovery.onRejected();
    await wait(60 * 60_000);
    const calls = refresh.mock.calls.length;
    await wait(5 * 60_000);
    expect(refresh).toHaveBeenCalledTimes(calls + 1);
  });

  it("waits at least as long as Retry-After", async () => {
    const { recovery, refresh } = setup(async () => {
      throw new ApiError(429, "Too many requests", undefined, 60_000);
    });
    recovery.onRejected();
    await wait(0);
    await wait(60_000);
    expect(refresh).toHaveBeenCalledTimes(1);
    await wait(5_000);
    expect(refresh).toHaveBeenCalledTimes(2);
  });

  it("starts over after a successful connection", async () => {
    const { recovery, refresh } = setup();
    recovery.onRejected();
    await wait(0);
    recovery.onConnected();
    recovery.onRejected();
    await wait(0);
    expect(refresh).toHaveBeenCalledTimes(2);
  });

  it("does not reconnect once stopped, even if a refresh is in flight", async () => {
    const { recovery, connect } = setup();
    recovery.onRejected();
    jest.advanceTimersByTime(0);
    recovery.stop();
    await wait(0);
    expect(connect).not.toHaveBeenCalled();
  });
});
