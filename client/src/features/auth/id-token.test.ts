import { emailFromIdToken } from "./id-token";

const encode = (value: unknown) =>
  btoa(JSON.stringify(value)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

/** Header and signature are irrelevant to the reader, so they are placeholders. */
const tokenWith = (payload: unknown) => `header.${encode(payload)}.signature`;

describe("emailFromIdToken", () => {
  it("reads the email from the payload, lower-cased", () => {
    expect(emailFromIdToken(tokenWith({ email: "Ada.Lovelace@Example.com", sub: "1" }))).toBe(
      "ada.lovelace@example.com",
    );
  });

  it("copes with base64url padding and URL-safe characters", () => {
    // Payloads whose base64 needs "-" / "_" and every padding length.
    for (const email of ["a@b.co", "ab@c.de", "abc@d.ef", "abcd@e.fg"]) {
      expect(emailFromIdToken(tokenWith({ email, note: "???>>>" }))).toBe(email);
    }
  });

  it("copes with a name that is not plain ASCII", () => {
    // Only the email is used, so other claims may be anything JSON allows.
    expect(emailFromIdToken(tokenWith({ email: "a@b.co", name: "Zoë Müller" }))).toBe("a@b.co");
  });

  it.each([
    ["no payload", "not-a-token"],
    ["an empty payload", "a..c"],
    ["a payload that is not base64", "a.@@@.c"],
    ["a payload that is not JSON", `a.${btoa("hello")}.c`],
    ["no email claim", tokenWith({ sub: "1" })],
    ["an email claim that is not an email", tokenWith({ email: "not an email" })],
    ["a non-string email", tokenWith({ email: 42 })],
  ])("returns null for %s", (_label, token) => {
    expect(emailFromIdToken(token)).toBeNull();
  });
});
