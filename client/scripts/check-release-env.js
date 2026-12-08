// Runs on EAS Build before install: stop here rather than ship an app that
// cannot reach the API. The development profile uses the Metro host instead.
const profile = process.env.EAS_BUILD_PROFILE;
const apiUrl = process.env.EXPO_PUBLIC_API_URL ?? "";

if (profile !== "development" && !apiUrl.startsWith("https://")) {
  console.error(
    `EXPO_PUBLIC_API_URL must be an https:// URL for the "${profile}" build.\n` +
      "Set it with: eas env:set --name EXPO_PUBLIC_API_URL --value https://... " +
      `--environment ${profile} --visibility plaintext`,
  );
  process.exit(1);
}
