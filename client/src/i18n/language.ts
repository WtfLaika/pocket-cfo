export type AppLanguage = "en" | "es";

export function resolveAppLanguage(
  savedLanguage: string | null,
  deviceLanguage: string | null,
): AppLanguage {
  if (savedLanguage === "en" || savedLanguage === "es") {
    return savedLanguage;
  }

  return deviceLanguage?.toLowerCase().startsWith("es") ? "es" : "en";
}