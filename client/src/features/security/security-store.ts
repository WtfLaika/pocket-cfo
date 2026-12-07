import * as SecureStore from "expo-secure-store";
import { create } from "zustand";

const ENABLED_KEY = "pocket-cfo-lock-enabled";

function readEnabled() {
  try {
    // Synchronous on purpose: the app must know it is locked before the first frame.
    return SecureStore.getItem(ENABLED_KEY) === "true";
  } catch {
    return false;
  }
}

type SecurityState = {
  /** The user's choice, remembered on this device. */
  enabled: boolean;
  /** Whether the app is currently hidden behind the lock. */
  locked: boolean;
  setEnabled: (enabled: boolean) => void;
  /** Does nothing when the lock is turned off. */
  lock: () => void;
  unlock: () => void;
};

export const useSecurityStore = create<SecurityState>((set, get) => {
  const enabled = readEnabled();
  return {
    enabled,
    locked: enabled,
    setEnabled: (next) => {
      try {
        SecureStore.setItem(ENABLED_KEY, String(next));
      } catch {
        // No secure storage (web): the choice lasts until the app restarts.
      }
      set({ enabled: next, locked: false });
    },
    lock: () => {
      if (get().enabled) set({ locked: true });
    },
    unlock: () => set({ locked: false }),
  };
});
