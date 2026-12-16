"use client";

/**
 * @crivelo/pwa/install — the "install this app" state, for any Crivelo app.
 *
 * The package owns everything that is the same across apps: platform detection,
 * capturing Chromium's `beforeinstallprompt`, the standalone check, and the
 * persisted "don't auto-invite again" flag. An app supplies only copy and
 * placement: it calls {@link useInstallPrompt} with its `PwaConfig` and renders
 * whatever UI it likes off `mode` / `autoPrompt`.
 *
 * Modes:
 *  - `"installed"` — running standalone (or `appinstalled` fired): never prompt.
 *  - `"prompt"`    — Chromium handed us a `beforeinstallprompt`; `install()` shows it.
 *  - `"ios"`       — iOS/iPadOS has no install event; show Share → Add to Home
 *                    Screen instructions instead. `install()` resolves `"unavailable"`.
 *  - `"none"`      — no install path (desktop Firefox, an already-prompted
 *                    Chromium, the server render): show nothing.
 *
 * SSR: the server snapshot is `mode: "none"` + dismissed, so server HTML and the
 * hydration render show nothing; the real state arrives on the post-hydration
 * render via `useSyncExternalStore`.
 */
import { useCallback, useSyncExternalStore } from "react";
import type { PwaConfig } from "./index";

export type InstallMode = "installed" | "prompt" | "ios" | "none";
export type InstallOutcome = "accepted" | "dismissed" | "unavailable";

/** Not in lib.dom — Chromium-only. */
interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

// ── Pure decision logic (unit-tested) ──────────────────────────────────────

/**
 * iOS / iPadOS, where installing means Share → Add to Home Screen. iPadOS 13+
 * reports a desktop Mac UA, so a "Macintosh" with touch points is an iPad.
 * ponytail: every iOS browser counts (Chrome/Edge on iOS 16.4+ also add to the
 * home screen from their share menu); split by browser if the copy must differ.
 */
export function isIos({
  userAgent,
  maxTouchPoints,
}: {
  userAgent: string;
  maxTouchPoints: number;
}): boolean {
  if (/iPhone|iPad|iPod/.test(userAgent)) return true;
  return /Macintosh/.test(userAgent) && maxTouchPoints > 1;
}

export function resolveInstallMode(env: {
  standalone: boolean;
  installed: boolean;
  canPrompt: boolean;
  ios: boolean;
}): InstallMode {
  if (env.standalone || env.installed) return "installed";
  if (env.canPrompt) return "prompt";
  if (env.ios) return "ios";
  return "none";
}

/** The auto-invite shows once: only where there is a path, and never after dismissal. */
export function shouldAutoPrompt(mode: InstallMode, dismissed: boolean): boolean {
  return !dismissed && (mode === "prompt" || mode === "ios");
}

/** localStorage key for the app's "invite dismissed" flag. */
export function installDismissKey(cfg: Pick<PwaConfig, "name">): string {
  return `crivelo-pwa:${cfg.name.toLowerCase().replace(/\s+/g, "-")}:install-dismissed`;
}

// ── Module-level capture ───────────────────────────────────────────────────
// `beforeinstallprompt` can fire before React mounts, so the listener is
// registered when this module is first evaluated, not in an effect. Import this
// module from a component that loads on every route (e.g. the app shell) so the
// listener is live from first paint.

let deferred: BeforeInstallPromptEvent | null = null;
let installed = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((fn) => fn());

if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault(); // suppress Chromium's mini-infobar; we prompt on demand
    deferred = event as BeforeInstallPromptEvent;
    emit();
  });
  window.addEventListener("appinstalled", () => {
    installed = true;
    deferred = null;
    emit();
  });
}

function subscribe(onChange: () => void): () => void {
  listeners.add(onChange);
  window.addEventListener("storage", onChange);
  return () => {
    listeners.delete(onChange);
    window.removeEventListener("storage", onChange);
  };
}

function getMode(): InstallMode {
  const nav = navigator as Navigator & { standalone?: boolean };
  return resolveInstallMode({
    standalone:
      window.matchMedia("(display-mode: standalone)").matches ||
      nav.standalone === true,
    installed,
    canPrompt: deferred !== null,
    ios: isIos({ userAgent: nav.userAgent, maxTouchPoints: nav.maxTouchPoints }),
  });
}

function readDismissed(key: string): boolean {
  try {
    return window.localStorage.getItem(key) === "1";
  } catch {
    // Storage disabled: treat as dismissed rather than nag on every launch.
    return true;
  }
}

function writeDismissed(key: string): void {
  try {
    window.localStorage.setItem(key, "1");
  } catch {
    // Storage disabled: the in-session hide below still applies.
  }
  sessionDismissed.add(key);
  emit();
}

/** Covers devices that refuse the write — the invite still stays closed this session. */
const sessionDismissed = new Set<string>();

// ── Hook ───────────────────────────────────────────────────────────────────

export interface InstallPrompt {
  mode: InstallMode;
  /** True once, on a device that can install and hasn't dismissed the invite. */
  autoPrompt: boolean;
  /**
   * `"prompt"` mode: shows the native dialog and resolves its outcome.
   * Otherwise resolves `"unavailable"`. Either way the auto-invite is dismissed
   * — a student who answered the native dialog has answered the invite.
   */
  install: () => Promise<InstallOutcome>;
  /** Persist "don't auto-invite again". */
  dismiss: () => void;
}

export function useInstallPrompt(cfg: Pick<PwaConfig, "name">): InstallPrompt {
  const key = installDismissKey(cfg);
  const mode = useSyncExternalStore(subscribe, getMode, () => "none" as const);
  const dismissed = useSyncExternalStore(
    subscribe,
    () => sessionDismissed.has(key) || readDismissed(key),
    () => true,
  );

  const dismiss = useCallback(() => writeDismissed(key), [key]);

  const install = useCallback(async (): Promise<InstallOutcome> => {
    writeDismissed(key);
    const event = deferred;
    if (!event) return "unavailable";
    // A captured event can be prompted exactly once.
    deferred = null;
    emit();
    await event.prompt();
    const { outcome } = await event.userChoice;
    return outcome;
  }, [key]);

  return { mode, autoPrompt: shouldAutoPrompt(mode, dismissed), install, dismiss };
}
