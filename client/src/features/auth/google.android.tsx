import {
  GoogleSignin,
  isCancelledResponse,
} from "@react-native-google-signin/google-signin";
import { useState } from "react";

import { GoogleButton } from "@/features/auth/google-button";

// Google rejects browser sign-in with a custom-scheme redirect from an Android
// client ("Error 400: invalid_request"), so Android uses Google's own account
// picker. It needs a *Web* client ID: that is the audience of the ID token, so
// the API's GOOGLE_CLIENT_IDS must list it. The Android-type client (package name
// + SHA-1) must exist in the same Google Cloud project, but its ID is not used here.
const webClientId = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;

/** Google sign-in is offered only when the Web client ID is configured. */
export const googleSignInEnabled = Boolean(webClientId);

if (webClientId) GoogleSignin.configure({ webClientId });

type Props = {
  onIdToken: (idToken: string) => void;
  onError: () => void;
  label?: string;
  /** Stops a second tap while the caller is busy with the first token. */
  disabled?: boolean;
};

/**
 * Native Google account picker. The ID token it returns is sent to the API
 * (`POST /v1/auth/google`), which verifies it and issues its own tokens.
 */
export function GoogleSignInButton({ onIdToken, onError, label, disabled }: Props) {
  const [busy, setBusy] = useState(false);

  const handlePress = async () => {
    setBusy(true);
    try {
      await GoogleSignin.hasPlayServices();
      const response = await GoogleSignin.signIn();
      if (isCancelledResponse(response)) return;
      const idToken = response.data.idToken;
      if (!idToken) {
        if (__DEV__) console.warn("Google sign-in: no ID token returned");
        return onError();
      }
      // The API issues the session. Forget the Google account here so the next
      // attempt shows the account picker instead of silently reusing this one.
      await GoogleSignin.signOut().catch(() => null);
      onIdToken(idToken);
    } catch (error) {
      // Development builds only: the screen shows a generic message.
      if (__DEV__) console.warn("Google sign-in failed:", error);
      onError();
    } finally {
      setBusy(false);
    }
  };

  return (
    <GoogleButton
      label={label}
      disabled={busy || disabled === true}
      onPress={() => void handlePress()}
    />
  );
}
