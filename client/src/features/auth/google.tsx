import * as AuthSession from "expo-auth-session";
import * as WebBrowser from "expo-web-browser";
import { useEffect } from "react";
import { Platform, Pressable, Text } from "react-native";
import { useTranslation } from "react-i18next";

WebBrowser.maybeCompleteAuthSession();

const GOOGLE_ISSUER = "https://accounts.google.com";

const clientId = Platform.select({
  ios: process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID,
  android: process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID,
  default: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID,
});

/** Google sign-in is offered only when an OAuth client ID is configured. */
export const googleSignInEnabled = Boolean(clientId);

// Native Google clients redirect to their reversed client ID, e.g.
// com.googleusercontent.apps.123-abc:/oauthredirect (register it as the app scheme).
const nativeRedirect = clientId
  ? `${clientId.split(".").reverse().join(".")}:/oauthredirect`
  : undefined;

type Props = {
  onIdToken: (idToken: string) => void;
  onError: () => void;
};

/**
 * OAuth2 authorisation-code flow with PKCE. The ID token Google returns is sent
 * to the API (`POST /v1/auth/google`), which verifies it and issues its own tokens.
 * Only mount this when `googleSignInEnabled` (hooks need a client ID).
 */
export function GoogleSignInButton({ onIdToken, onError }: Props) {
  const { t } = useTranslation();
  const discovery = AuthSession.useAutoDiscovery(GOOGLE_ISSUER);
  const redirectUri = AuthSession.makeRedirectUri({ native: nativeRedirect });
  const [request, response, promptAsync] = AuthSession.useAuthRequest(
    {
      clientId: clientId ?? "",
      scopes: ["openid", "email", "profile"],
      redirectUri,
      usePKCE: true,
    },
    discovery,
  );

  useEffect(() => {
    if (!response) return;
    if (response.type === "error") return onError();
    if (response.type !== "success" || !request || !discovery) return;

    AuthSession.exchangeCodeAsync(
      {
        clientId: clientId ?? "",
        code: response.params.code ?? "",
        redirectUri,
        extraParams: request.codeVerifier
          ? { code_verifier: request.codeVerifier }
          : undefined,
      },
      discovery,
    )
      .then((tokens) =>
        tokens.idToken ? onIdToken(tokens.idToken) : onError(),
      )
      .catch(onError);
    // `response` identifies one completed attempt; other deps are stable for it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [response]);

  return (
    <Pressable
      accessibilityRole="button"
      disabled={!request}
      onPress={() => void promptAsync()}
      className="min-h-[52px] items-center justify-center rounded-2xl border border-dark-border bg-dark-surface px-4 pressed:bg-navy-800">
      <Text className="font-mono text-xs font-bold tracking-wide text-dark-primary">
        {t("auth.continueWithGoogle")}
      </Text>
    </Pressable>
  );
}
