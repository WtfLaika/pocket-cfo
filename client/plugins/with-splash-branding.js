const fs = require("node:fs");
const path = require("node:path");
const {
  AndroidConfig,
  withAndroidStyles,
  withDangerousMod,
} = require("expo/config-plugins");

const DRAWABLE = "splashscreen_branding";

/**
 * Puts an image at the bottom of the Android 12+ splash screen, which
 * expo-splash-screen has no option for. The image is 200 x 80 dp at 4x.
 *
 * List this BEFORE expo-splash-screen in app.json: mods run last-listed first,
 * and that plugin rewrites the splash style from scratch.
 */
module.exports = function withSplashBranding(config, { image }) {
  config = withDangerousMod(config, [
    "android",
    (mod) => {
      const folder = path.join(
        mod.modRequest.platformProjectRoot,
        "app/src/main/res/drawable-xxxhdpi",
      );
      fs.mkdirSync(folder, { recursive: true });
      fs.copyFileSync(
        path.join(mod.modRequest.projectRoot, image),
        path.join(folder, `${DRAWABLE}.png`),
      );
      return mod;
    },
  ]);

  return withAndroidStyles(config, (mod) => {
    mod.modResults = AndroidConfig.Styles.assignStylesValue(mod.modResults, {
      add: true,
      name: "android:windowSplashScreenBrandingImage",
      value: `@drawable/${DRAWABLE}`,
      parent: { name: "Theme.App.SplashScreen", parent: "Theme.SplashScreen" },
    });
    return mod;
  });
};
