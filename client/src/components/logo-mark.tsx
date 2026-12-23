import { View } from "react-native";
import Svg, { Defs, LinearGradient, Path, Stop } from "react-native-svg";

interface LogoMarkProps {
  compact?: boolean;
}

// The app icon's mark: a "P" whose stem is the tallest of three rising bars.
// The tile is dark in both themes, like the icon on a home screen, so the mark keeps
// its own fixed colours (palette.dark.primary/secondary and accent.500/600).
const LETTER_TOP = "#F8FAFC";
const LETTER_BOTTOM = "#C7D2E0";
const BAR_TOP = "#20C997";
const BAR_BOTTOM = "#12B886";

export function LogoMark({ compact = false }: LogoMarkProps) {
  const width = compact ? 24 : 48;
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      className={`${compact ? "h-10 w-10 rounded-xl" : "h-20 w-20 rounded-[24px]"} items-center justify-center border border-palette-dark-border bg-palette-dark-background`}>
      <Svg width={width} height={width * (338 / 401)} viewBox="955 307 401 338">
        <Defs>
          <LinearGradient id="letter" x1="0" y1="307" x2="0" y2="645" gradientUnits="userSpaceOnUse">
            <Stop offset="0" stopColor={LETTER_TOP} />
            <Stop offset="1" stopColor={LETTER_BOTTOM} />
          </LinearGradient>
          <LinearGradient id="bars" x1="0" y1="500" x2="0" y2="645" gradientUnits="userSpaceOnUse">
            <Stop offset="0" stopColor={BAR_TOP} />
            <Stop offset="1" stopColor={BAR_BOTTOM} />
          </LinearGradient>
        </Defs>
        <Path fill="url(#bars)" d="M955 645V568Q955 540 983 529L1006 520V645Z" />
        <Path fill="url(#bars)" d="M1031 645V525Q1031 497 1059 482.5L1083 470V645Z" />
        <Path
          fill="url(#letter)"
          d="M1030 374V368Q1030 307 1090 307H1238A118 118 0 0 1 1238 543H1187V480H1238A53 53 0 0 0 1238 374Z"
        />
        <Path
          fill="url(#letter)"
          d="M1108 645V488Q1108 460 1136 438.2L1162 418V603Q1162 645 1120 645Z"
        />
      </Svg>
    </View>
  );
}
