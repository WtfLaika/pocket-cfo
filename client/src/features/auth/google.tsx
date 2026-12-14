import * as AuthSession from "expo-auth-session";
import * as WebBrowser from "expo-web-browser";
import { useEffect, useRef } from "react";
import { Platform } from "react-native";

import { GoogleButton } from "@/features/auth/google-button";

WebBrowser.maybeCompleteAuthSession();

const GOOGLE_ISSUER = "https://accounts.google.com";

// iOS and web only. Android uses `google.android.tsx`: Google rejects a
// custom-scheme browser redirect from an Android client.
const clientId = Platform.select({
  ios: process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID,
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
  label?: string;
  /** Stops a second tap while the caller is busy with the first token. */
  disabled?: boolean;
};

/**
 * OAuth2 authorisation-code flow with PKCE. The ID token Google returns is sent
 * to the API (`POST /v1/auth/google`), which verifies it and issues its own tokens.
 * Only mount this when `googleSignInEnabled` (hooks need a client ID).
 */
export function GoogleSignInButton({
  onIdToken,
  onError,
  label,
  disabled,
}: Props) {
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

  const exchangedCode = useRef<string | null>(null);

  useEffect(() => {
    if (!response) return;
    if (response.type === "error") return onError();
    if (response.type !== "success" || !request || !discovery) return;

    // A code is single-use. Re-running this effect (Fast Refresh keeps `response`
    // but rebuilds the PKCE request) must not send it a second time.
    const code = response.params.code ?? "";
    if (!code || exchangedCode.current === code) return;
    exchangedCode.current = code;

    AuthSession.exchangeCodeAsync(
      {
        clientId: clientId ?? "",
        code,
        redirectUri,
        extraParams: request.codeVerifier
          ? { code_verifier: request.codeVerifier }
          : undefined,
      },
      discovery,
    )
      .then((tokens) => {
        if (tokens.idToken) onIdToken(tokens.idToken);
        else onError();
      })
      .catch(onError);
    // `response` identifies one completed attempt; other deps are stable for it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [response]);

  return (
    <GoogleButton
      label={label}
      disabled={!request || disabled === true}
      onPress={() => void promptAsync()}
    />
  );
}
