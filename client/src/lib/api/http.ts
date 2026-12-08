import type { z } from "zod";

/** The server answered with a non-2xx status. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly body?: unknown,
    /** How long the server asked us to wait before trying again. */
    readonly retryAfterMs?: number,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

/** The request never produced a response (offline, DNS, timeout, aborted). */
export class NetworkError extends Error {
  constructor(message = "Network request failed") {
    super(message);
    this.name = "NetworkError";
  }
}

/** The response was 2xx but did not match the expected schema. */
export class ResponseShapeError extends Error {
  constructor(
    readonly path: string,
    readonly issues: unknown,
  ) {
    super(`Unexpected response shape from ${path}`);
    this.name = "ResponseShapeError";
  }
}

/** True when the same request may succeed later without the user doing anything. */
export function isTransientError(error: unknown): boolean {
  if (error instanceof NetworkError) return true;
  return error instanceof ApiError && (error.status === 429 || error.status >= 500);
}

type Query = Record<string, string | number | boolean | undefined | null>;

export type RequestOptions<S extends z.ZodType | undefined = undefined> = {
  method?: "GET" | "POST" | "PATCH" | "DELETE";
  query?: Query;
  body?: unknown;
  /** Zod schema for the success body. Omit for 204 / ignored bodies. */
  schema?: S;
  /** Skip the bearer header and the refresh-and-retry behaviour. */
  auth?: boolean;
  signal?: AbortSignal;
};

export type HttpClientConfig = {
  baseUrl: string;
  getAccessToken: () => string | null;
  /** Must coalesce concurrent calls; resolves null when the session is gone. */
  refreshAccessToken: () => Promise<string | null>;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
};

function buildUrl(baseUrl: string, path: string, query?: Query) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== undefined && value !== null) params.set(key, String(value));
  }
  const qs = params.toString();
  return `${baseUrl}${path}${qs ? `?${qs}` : ""}`;
}

/** Reads `Retry-After` in seconds, the form the API sends. */
function parseRetryAfterMs(response: Response) {
  const seconds = Number(response.headers.get("Retry-After"));
  return seconds > 0 ? seconds * 1000 : undefined;
}

async function toApiError(response: Response) {
  const body: unknown = await response.json().catch(() => undefined);
  const message =
    typeof body === "object" && body !== null && "message" in body
      ? [(body as { message: unknown }).message].flat().join(", ")
      : response.statusText;
  return new ApiError(
    response.status,
    message || "Request failed",
    body,
    parseRetryAfterMs(response),
  );
}

export function createHttpClient(config: HttpClientConfig) {
  const fetchImpl = config.fetchImpl ?? fetch;
  const timeoutMs = config.timeoutMs ?? 15_000;

  async function send(
    path: string,
    options: RequestOptions<z.ZodType | undefined>,
    token: string | null,
  ) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    options.signal?.addEventListener("abort", () => controller.abort());
    const hasBody = options.body !== undefined;

    try {
      return await fetchImpl(buildUrl(config.baseUrl, path, options.query), {
        method: options.method ?? "GET",
        headers: {
          Accept: "application/json",
          ...(hasBody && { "Content-Type": "application/json" }),
          ...(token && { Authorization: `Bearer ${token}` }),
        },
        body: hasBody ? JSON.stringify(options.body) : undefined,
        signal: controller.signal,
      });
    } catch (error) {
      throw new NetworkError(error instanceof Error ? error.message : undefined);
    } finally {
      clearTimeout(timer);
    }
  }

  /** Sends the request, refreshing the access token once on a 401. */
  async function raw(
    path: string,
    options: RequestOptions<z.ZodType | undefined> = {},
  ) {
    const authed = options.auth !== false;
    let response = await send(
      path,
      options,
      authed ? config.getAccessToken() : null,
    );

    if (response.status === 401 && authed) {
      const token = await config.refreshAccessToken();
      if (token) response = await send(path, options, token);
    }
    if (!response.ok) throw await toApiError(response);
    return response;
  }

  async function request<S extends z.ZodType | undefined = undefined>(
    path: string,
    options: RequestOptions<S> = {},
  ): Promise<S extends z.ZodType ? z.output<S> : undefined> {
    const response = await raw(path, options);
    if (!options.schema || response.status === 204) {
      return undefined as never;
    }
    const parsed = options.schema.safeParse(await response.json());
    if (!parsed.success) throw new ResponseShapeError(path, parsed.error.issues);
    return parsed.data as never;
  }

  return { request, raw };
}

export type HttpClient = ReturnType<typeof createHttpClient>;
