"use client";

/**
 * ThemeProvider — owns the Light / Dark / System preference, persists it to
 * localStorage under the app's `storageKey`, follows the OS live in System mode,
 * and mirrors the resolved theme onto `<html data-theme>`.
 *
 * <ThemeScript> (./script) already painted the right theme before hydration;
 * this takes over from there.
 */

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import {
  THEME_MEDIA,
  parseThemePref,
  resolveTheme,
  type ResolvedTheme,
  type ThemePref,
} from "./script";

interface ThemeContextValue {
  themePref: ThemePref;
  resolved: ResolvedTheme;
  setThemePref: (next: ThemePref) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

function readStored(storageKey: string): ThemePref {
  try {
    return parseThemePref(localStorage.getItem(storageKey));
  } catch {
    return "system"; // localStorage unavailable
  }
}

function prefersDark(): boolean {
  try {
    return typeof window !== "undefined" && window.matchMedia(THEME_MEDIA).matches;
  } catch {
    return false;
  }
}

export function ThemeProvider({
  storageKey,
  children,
}: {
  storageKey: string;
  children: ReactNode;
}) {
  // SSR must be deterministic: start at 'system' and hydrate from storage in the
  // effect below. The lazy OS read means a System user on a dark OS resolves to
  // 'dark' on the first client render — no intermediate wrong apply.
  const [themePref, setPref] = useState<ThemePref>("system");
  const [sysDark, setSysDark] = useState(prefersDark);
  // Until the stored pref is read, the head script's data-theme is the truth:
  // applying the 'system' placeholder first would flash the wrong theme for a
  // frame whenever the saved choice differs from the OS.
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    setPref(readStored(storageKey));
    setSysDark(prefersDark());
    setHydrated(true);
  }, [storageKey]);

  // Live OS listener for System mode.
  useEffect(() => {
    let m: MediaQueryList;
    try {
      m = window.matchMedia(THEME_MEDIA);
    } catch {
      return;
    }
    const handler = (e: MediaQueryListEvent) => setSysDark(e.matches);
    m.addEventListener("change", handler);
    return () => m.removeEventListener("change", handler);
  }, []);

  const resolved = resolveTheme(themePref, sysDark);

  useEffect(() => {
    if (hydrated) document.documentElement.dataset.theme = resolved;
  }, [hydrated, resolved]);

  const setThemePref = useCallback(
    (next: ThemePref) => {
      setPref(next);
      try {
        localStorage.setItem(storageKey, next);
      } catch {
        /* localStorage unavailable */
      }
    },
    [storageKey],
  );

  return (
    <ThemeContext.Provider value={{ themePref, resolved, setThemePref }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error("useTheme must be used within <ThemeProvider>");
  return ctx;
}
