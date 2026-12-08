import { z } from "zod";

import {
  ApiError,
  createHttpClient,
  NetworkError,
  ResponseShapeError,
} from "./http";
import { createSession, type TokenPair } from "./session";

type FakeResponse = {
  ok: boolean;
  status: number;
  statusText: string;
  headers: Headers;
  json: () => Promise<unknown>;
};

const reply = (
  status: number,
  body?: unknown,
  headers?: Record<string, string>,
): FakeResponse => ({
  ok: status >= 200 && status < 300,
  status,
  statusText: "",
  headers: new Headers(headers),
  json: async () => {
    if (body === undefined) throw new Error("no body");
    return body;
  },
});

function setup(options: {
  routes: (call: { path: string; token: string | null }) => FakeResponse;
  exchange?: (refreshToken: string) => Promise<TokenPair>;
  refreshToken?: string | null;
}) {
  let stored = options.refreshToken === undefined ? "refresh-1" : options.refreshToken;
  const expired = jest.fn();
  const exchange = jest.fn(
    options.exchange ??
      (async () => ({ accessToken: "access-2", refreshToken: "refresh-2" })),
  );
  const session = createSession({
    storage: {
      read: async () => stored,
      write: async (token) => {
        stored = token;
      },
      clear: async () => {
        stored = null;
      },
    },
    exchange,
    onExpired: expired,
  });
  void session.setTokens({ accessToken: "access-1", refreshToken: "refresh-1" });

  const calls: { path: string; token: string | null }[] = [];
  const fetchImpl = jest.fn(async (url: string, init: RequestInit) => {
    const path = new URL(url).pathname;
    const header = (init.headers as Record<string, string>).Authorization;
    const call = { path, token: header ? header.replace("Bearer ", "") : null };
    calls.push(call);
    return options.routes(call) as unknown as Response;
  });
  const http = createHttpClient({
    baseUrl: "http://api.test",
    getAccessToken: session.getAccessToken,
    refreshAccessToken: session.refreshAccessToken,
    fetchImpl: fetchImpl as unknown as typeof fetch,
  });
  return { http, session, exchange, expired, calls, getStored: () => stored };
}

describe("http client", () => {
  it("sends the bearer token and validates the response shape", async () => {
    const { http, calls } = setup({ routes: () => reply(200, { ok: true }) });
    const result = await http.request("/v1/ping", {
      schema: z.object({ ok: z.boolean() }),
    });
    expect(result).toEqual({ ok: true });
    expect(calls[0].token).toBe("access-1");
  });

  it("rejects a 2xx body that does not match the schema", async () => {
    const { http } = setup({ routes: () => reply(200, { ok: "yes" }) });
    await expect(
      http.request("/v1/ping", { schema: z.object({ ok: z.boolean() }) }),
    ).rejects.toBeInstanceOf(ResponseShapeError);
  });

  it("refreshes once on 401 and retries with the new token", async () => {
    const { http, calls, exchange, getStored } = setup({
      routes: ({ token }) => (token === "access-2" ? reply(200, { n: 1 }) : reply(401, {})),
    });
    const result = await http.request("/v1/data", {
      schema: z.object({ n: z.number() }),
    });
    expect(result).toEqual({ n: 1 });
    expect(exchange).toHaveBeenCalledTimes(1);
    expect(calls.map((call) => call.token)).toEqual(["access-1", "access-2"]);
    expect(getStored()).toBe("refresh-2");
  });

  it("coalesces concurrent 401s into a single refresh (refresh tokens are single-use)", async () => {
    const { http, exchange } = setup({
      routes: ({ token }) => (token === "access-2" ? reply(200, {}) : reply(401, {})),
    });
    await Promise.all([
      http.request("/v1/a"),
      http.request("/v1/b"),
      http.request("/v1/c"),
    ]);
    expect(exchange).toHaveBeenCalledTimes(1);
  });

  it("ends the session when the server rejects the refresh token", async () => {
    const { http, expired, getStored } = setup({
      routes: () => reply(401, { message: "Unauthorized" }),
      exchange: async () => {
        throw new ApiError(401, "Invalid refresh token");
      },
    });
    await expect(http.request("/v1/data")).rejects.toMatchObject({ status: 401 });
    expect(expired).toHaveBeenCalledTimes(1);
    expect(getStored()).toBeNull();
  });

  it("keeps the session when the refresh fails only because we are offline", async () => {
    const { http, expired, getStored } = setup({
      routes: () => reply(401, {}),
      exchange: async () => {
        throw new NetworkError();
      },
    });
    await expect(http.request("/v1/data")).rejects.toBeInstanceOf(NetworkError);
    expect(expired).not.toHaveBeenCalled();
    expect(getStored()).toBe("refresh-1");
  });

  it.each([429, 503])(
    "keeps the session when the refresh answers %i",
    async (status) => {
      const { http, expired, getStored } = setup({
        routes: () => reply(401, {}),
        exchange: async () => {
          throw new ApiError(status, "Try again later");
        },
      });
      await expect(http.request("/v1/data")).rejects.toMatchObject({ status });
      expect(expired).not.toHaveBeenCalled();
      expect(getStored()).toBe("refresh-1");
    },
  );

  it("reads Retry-After from an error response", async () => {
    const { http } = setup({
      routes: () => reply(429, {}, { "Retry-After": "30" }),
    });
    await expect(http.request("/v1/x", { auth: false })).rejects.toMatchObject({
      retryAfterMs: 30_000,
    });
  });

  it("does not ask for a refresh again until Retry-After has passed", async () => {
    jest.useFakeTimers();
    const { session, exchange } = setup({
      routes: () => reply(200, {}),
      exchange: async () => {
        throw new ApiError(429, "Too many requests", undefined, 30_000);
      },
    });
    const attempt = () =>
      expect(session.refreshAccessToken()).rejects.toMatchObject({ status: 429 });

    await attempt();
    await attempt();
    expect(exchange).toHaveBeenCalledTimes(1);

    jest.advanceTimersByTime(30_000);
    await attempt();
    expect(exchange).toHaveBeenCalledTimes(2);
    jest.useRealTimers();
  });

  it("does not refresh for unauthenticated calls", async () => {
    const { http, exchange } = setup({
      routes: () => reply(401, { message: "Invalid credentials" }),
    });
    await expect(
      http.request("/v1/auth/login", { method: "POST", body: {}, auth: false }),
    ).rejects.toMatchObject({ status: 401, message: "Invalid credentials" });
    expect(exchange).not.toHaveBeenCalled();
  });

  it("joins validation message arrays into one error message", async () => {
    const { http } = setup({
      routes: () => reply(400, { message: ["email must be valid", "password too short"] }),
    });
    await expect(http.request("/v1/x", { auth: false })).rejects.toMatchObject({
      status: 400,
      message: "email must be valid, password too short",
    });
  });

  it("maps a failed fetch to NetworkError and drops undefined query values", async () => {
    const fetchImpl = jest.fn(async () => {
      throw new TypeError("Network request failed");
    });
    const http = createHttpClient({
      baseUrl: "http://api.test",
      getAccessToken: () => null,
      refreshAccessToken: async () => null,
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    await expect(
      http.request("/v1/x", { query: { a: 1, b: undefined } }),
    ).rejects.toBeInstanceOf(NetworkError);
    expect(String((fetchImpl.mock.calls as unknown[][])[0][0])).toBe(
      "http://api.test/v1/x?a=1",
    );
  });
});
