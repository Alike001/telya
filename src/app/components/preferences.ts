"use client";

import { useEffect, useState } from "react";

export type Preferences = {
  readonly hideBalances: boolean;
  readonly speakReplies: boolean;
  readonly speakFirst: boolean;
  readonly voiceName: string;
  readonly rate: number;
  readonly anyLanguage: boolean;
};

export const DEFAULT_PREFERENCES: Preferences = {
  hideBalances: false, speakReplies: true, speakFirst: true, voiceName: "", rate: 1, anyLanguage: false,
};
const KEY = "telya.preferences.v1";

/** Device-only comfort settings. Nothing about money or identity is kept here. */
export function parsePreferences(raw: string | null): Preferences {
  try {
    const value = JSON.parse(raw ?? "") as Partial<Record<keyof Preferences, unknown>>;
    return {
      hideBalances: value.hideBalances === true,
      speakReplies: value.speakReplies !== false,
      speakFirst: value.speakFirst !== false,
      voiceName: typeof value.voiceName === "string" ? value.voiceName.slice(0, 120) : "",
      anyLanguage: value.anyLanguage === true,
      rate: value.rate === 0.85 || value.rate === 1.2 ? value.rate : 1,
    };
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

export function readPreferences(): Preferences {
  try { return parsePreferences(window.localStorage.getItem(KEY)); } catch { return DEFAULT_PREFERENCES; }
}

export function usePreferences(): [Preferences, (change: Partial<Preferences>) => void] {
  const [preferences, setPreferences] = useState(DEFAULT_PREFERENCES);
  useEffect(() => {
    const sync = () => setPreferences(readPreferences());
    sync();
    window.addEventListener("telya:preferences", sync);
    return () => window.removeEventListener("telya:preferences", sync);
  }, []);
  return [preferences, (change) => {
    const next = { ...readPreferences(), ...change };
    try { window.localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* keep it for this page only */ }
    setPreferences(next);
    window.dispatchEvent(new Event("telya:preferences"));
  }];
}
