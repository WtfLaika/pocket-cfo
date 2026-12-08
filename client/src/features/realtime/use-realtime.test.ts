import { act, renderHook } from "@testing-library/react-native";

import { invalidateFinance } from "@/features/finance/queries";
import { session } from "@/lib/api";

import { useRealtime } from "./use-realtime";

const mockHandlers: Record<string, (argument?: unknown) => void> = {};
const mockSocket = {
  on: (event: string, handler: (argument?: unknown) => void) => {
    mockHandlers[event] = handler;
  },
  connect: jest.fn(),
  disconnect: jest.fn(),
  removeAllListeners: jest.fn(),
};

jest.mock("socket.io-client", () => ({ io: () => mockSocket }));
jest.mock("@tanstack/react-query", () => ({ useQueryClient: () => ({}) }));
jest.mock("@/features/finance/queries", () => ({ invalidateFinance: jest.fn() }));
jest.mock("@/lib/api", () => ({
  API_URL: "http://api.test",
  session: {
    getAccessToken: () => "access",
    refreshAccessToken: jest.fn(async () => "access-new"),
  },
}));

const emit = (event: string, argument?: unknown) =>
  act(async () => {
    mockHandlers[event](argument);
    await jest.advanceTimersByTimeAsync(0);
  });

describe("useRealtime", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
  });
  afterEach(() => jest.useRealTimers());

  it("refreshes, reconnects and refetches after the server ends an expired connection", async () => {
    await renderHook(() => useRealtime());
    await emit("connect");
    expect(invalidateFinance).not.toHaveBeenCalled();

    await emit("disconnect", "io server disconnect");
    expect(session.refreshAccessToken).toHaveBeenCalledTimes(1);
    expect(mockSocket.connect).toHaveBeenCalledTimes(1);

    await emit("connect");
    expect(invalidateFinance).toHaveBeenCalledTimes(1);
  });

  it("leaves network drops to Socket.IO's own reconnection", async () => {
    await renderHook(() => useRealtime());
    await emit("connect");
    await emit("disconnect", "transport close");

    expect(session.refreshAccessToken).not.toHaveBeenCalled();
    expect(mockSocket.connect).not.toHaveBeenCalled();
  });
});
