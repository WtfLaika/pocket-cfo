This is an Expo/React Native mobile application. Prioritize mobile-first patterns, performance, and cross-platform compatibility.

## Expo has changed — do not trust your training data

Expo ships breaking changes every SDK release. APIs you remember are likely renamed, moved, or removed. Before writing any code that touches an Expo, EAS, or React Native API:

1. Read the major version of the `expo` package in `package.json`.
2. Fetch the matching versioned docs: `https://docs.expo.dev/versions/v<major>.0.0/`
3. For anything else, fetch https://docs.expo.dev/llms.txt — an index of all Expo docs with corrections to common LLM misconceptions. Follow its links to the specific page you need; never answer from memory.

## Commands

Use `bunx` instead of `npx` if the project uses bun (`bun.lock` present).

```bash
npx expo install <package>  # ALWAYS use instead of npm/yarn/pnpm/bun add — resolves SDK-compatible versions
npx expo start              # start the dev server
npx expo lint               # lint
npx tsc --noEmit            # typecheck
npx expo-doctor             # diagnose dependency and config issues
npx expo install --fix      # fix incompatible package versions
```

Run lint and typecheck before declaring any task done.

## Navigation & Routing

- Use **Expo Router** for all navigation. Routes live in `src/app/` — every file there is a screen, `_layout.tsx` files define navigators. Keep non-route code (components, hooks, utils) outside `src/app/`.
- Import `Link`, `router`, and `useLocalSearchParams` from `expo-router`.
- Docs: https://docs.expo.dev/router/introduction.md

## Building with EAS

Use EAS to build, sign, and submit the app in the cloud (`eas build`, `eas submit`) and to ship over-the-air updates (`eas update`) — no local Xcode or Android Studio required. Run EAS CLI as `bunx eas-cli <command>` in Bun projects, or `npx eas-cli@latest <command>` otherwise; substitute that for bare `eas` in docs examples.
Docs: https://docs.expo.dev/eas/index.md

## Code style

Follow the existing conventions in `src/`. When this section and the code disagree, fix the code or ask; do not invent a third style. For performance work, load the `react-native-best-practices` skill. Before creating or changing shared components, theme tokens or styling conventions (anything in `src/components/`, `src/constants/theme.ts`, `src/global.css`), load the `expo-design-system` skill. Do not use `expo-project-structure`: it is for new projects only, and this app's structure is already set.

### TypeScript

- Strict mode. No `any`, no `@ts-ignore`; use `unknown` and narrow it. Prefer `type` aliases for props and data shapes.
- Annotate return types of exported functions, and always annotate recursive ones.
- Import with the `@/` alias (`@/components/...`), never `../../..`. Use `import type` for type-only imports and keep one import per module.
- Validate anything that crosses a trust boundary (API responses, storage, deep links) with Zod. Do not cast it.
- Name files in kebab-case (`transaction-row.tsx`), components in PascalCase, hooks `useThing`, and keep one component per file.

### Components

- Function components only. Keep them small and presentational; put data fetching, mapping and business rules in `src/features/<feature>/` (`queries.ts`, `mappers.ts`, `api.ts`) and in hooks.
- Do not define components inside components, and do not create objects, arrays or arrow functions in props of memoized children without a reason. Reach for `useMemo`/`useCallback`/`memo` only where a measured re-render or a stable-reference dependency needs it.
- Derive values during render instead of mirroring props or query data into `useState`. Do not use `useEffect` to compute state or to react to events; use it only to synchronize with something outside React.
- Every screen handles loading, error (with a retry) and empty states. Never leave a blank screen on failure.
- Wrap screens with safe-area handling and keyboard avoidance for forms. Do not nest a `ScrollView` inside a screen that already scrolls.

### Styling

- Use NativeWind `className` with the tokens in `global.css` / `constants/theme.ts`. Do not hard-code colors, spacing or font sizes; use `useAppColors()` where a raw value is unavoidable (icons, native props).
- Support light and dark mode and Dynamic Type; do not set fixed heights on text containers.
- Touch targets are at least 44x44 pt (existing buttons use `min-h-[52px]`). Use `Pressable` with a `pressed:` style, not `TouchableOpacity`.
- Use `expo-image` for images, and platform extensions (`.ios.tsx`, `.web.tsx`) rather than `Platform.OS` branches scattered through components.

### Lists and performance

- Use `@shopify/flash-list` for any list that can grow. Never render it with `.map()` inside a `ScrollView`. Give items a stable `keyExtractor` (the id, never the index), and keep row components pure and memoized.
- Animate with Reanimated on the UI thread (`transform` and `opacity`, not layout properties). Keep gesture and animation callbacks as worklets.
- Never block the JS thread: no heavy loops, large `JSON.parse` or sync storage reads during render or navigation. Do not leave `console.log` in committed code.
- Check bundle cost before adding a dependency (see Rules below). Do not import whole libraries for one function.

### State and data

- Server data lives in TanStack Query. Do not copy it into Zustand. Zustand holds only client state (auth session status, UI preferences).
- Select narrowly from stores (`useStore((s) => s.field)`), never the whole store.
- Money is integer minor units in the cache and on the wire. Convert to major units only for display, with `decimal.js`; never use floating-point math on amounts.
- Secrets (refresh token, encryption keys) go in `expo-secure-store`; never in MMKV, AsyncStorage or the bundle. Remember `EXPO_PUBLIC_*` values are public. SecureStore keys may contain only letters, digits, `.`, `-` and `_`.
- Use mutations with cache invalidation or optimistic updates; do not refetch by hand in components.

### i18n and accessibility

- Every user-facing string goes through `t()` with keys in `src/i18n/resources.ts`, added for both `en` and `es`. Format numbers, currency and dates with the helpers in `features/finance/format.ts`, never string concatenation. Hermes has no `Intl.RelativeTimeFormat`.
- Interactive elements get `accessibilityRole`, and icon-only ones get `accessibilityLabel`. Do not rely on color alone to convey meaning (for example, over-budget states).

### Testing

- Test pure logic (mappers, formatters, validators, stores) with Jest next to the file (`thing.test.ts`). Test components with React Native Testing Library, querying by role or text as a user would, never by implementation details.
- A bug fix comes with a test that fails without it.

## Rules

- If `ios/` and `android/` directories do not exist, they are generated (Continuous Native Generation). Never create or edit them by hand — configure native behavior in `app.json` and config plugins.
- Expo Go only includes its bundled native modules. After adding a library with native code, the app needs a development build: `npx expo run:ios|android` locally, or `eas build --profile development`.
- Prefer recommended Expo modules over third-party libraries, and check your available skills before adding dependencies. Docs: https://docs.expo.dev/versions/latest/index.md
