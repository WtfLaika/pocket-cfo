import { resolveAppLanguage } from "./language";
import { resources } from "./resources";

function translationPaths(
  value: Record<string, unknown>,
  prefix = "",
): string[] {
  return Object.entries(value).flatMap(([key, entry]) => {
    const path = `${prefix}${key}`;
    return typeof entry === "string"
      ? [path]
      : translationPaths(entry as Record<string, unknown>, `${path}.`);
  });
}

describe("resolveAppLanguage", () => {
  it("prefers a saved supported language", () => {
    expect(resolveAppLanguage("es", "en-US")).toBe("es");
  });

  it("uses the device language when no preference is saved", () => {
    expect(resolveAppLanguage(null, "es-MX")).toBe("es");
  });

  it("falls back to English for unsupported languages", () => {
    expect(resolveAppLanguage("fr", "de-DE")).toBe("en");
  });
});

describe("translation resources", () => {
  it("contains matching English and Spanish keys", () => {
    const englishPaths = translationPaths(resources.en.translation).sort();
    const spanishPaths = translationPaths(resources.es.translation).sort();

    expect(spanishPaths).toEqual(englishPaths);
  });
});