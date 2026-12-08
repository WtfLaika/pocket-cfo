import * as LocalAuthentication from "expo-local-authentication";

import { useSecurityStore } from "./security-store";

/** `unavailable`: the device has no biometrics or passcode to check against. */
export type AuthOutcome = "success" | "failed" | "unavailable";

type Prompt = { promptMessage: string; fallbackLabel: string };

/** Asks the device owner to prove it is them (biometrics, then passcode). */
export async function authenticate(prompt: Prompt): Promise<AuthOutcome> {
  try {
    const result = await LocalAuthentication.authenticateAsync(prompt);
    if (result.success) return "success";
    return ["not_enrolled", "not_available", "passcode_not_set"].includes(result.error)
      ? "unavailable"
      : "failed";
  } catch {
    return "unavailable";
  }
}

/** Turns the lock on or off, only once the device owner has confirmed. */
export async function setLockEnabled(next: boolean, prompt: Prompt): Promise<AuthOutcome> {
  const outcome = await authenticate(prompt);
  // A device without a passcode cannot confirm, but must still be able to turn it off.
  if (outcome === "success" || (!next && outcome === "unavailable")) {
    useSecurityStore.getState().setEnabled(next);
  }
  return outcome;
}
