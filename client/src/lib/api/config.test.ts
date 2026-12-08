import { resolveApiUrl } from "./config";

describe("resolveApiUrl", () => {
  it("prefers the configured URL and trims trailing slashes", () => {
    expect(resolveApiUrl("https://api.example.com//", "10.0.0.5:8081", "ios")).toBe(
      "https://api.example.com",
    );
  });

  it("uses the Metro host so physical devices reach the dev machine", () => {
    expect(resolveApiUrl(undefined, "192.168.1.20:8081", "ios")).toBe(
      "http://192.168.1.20:4000",
    );
  });

  it("falls back to the emulator loopback address", () => {
    expect(resolveApiUrl(undefined, undefined, "android")).toBe("http://10.0.2.2:4000");
    expect(resolveApiUrl(undefined, undefined, "ios")).toBe("http://localhost:4000");
  });
});

describe("resolveApiUrl in a release build", () => {
  const release = (configured?: string) =>
    resolveApiUrl(configured, "192.168.1.5:8081", "ios", false);

  it("uses a configured https URL", () => {
    expect(release("https://api.example.com/")).toBe("https://api.example.com");
  });

  it("refuses to fall back to a development machine or use clear text", () => {
    expect(() => release(undefined)).toThrow("EXPO_PUBLIC_API_URL");
    expect(() => release("")).toThrow("EXPO_PUBLIC_API_URL");
    expect(() => release("http://api.example.com")).toThrow("https://");
  });
});
