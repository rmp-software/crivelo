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
 *  - `"manual"`    — the browser fired the event this session but it was spent
 *                    (the student cancelled the native dialog). Chromium won't
 *                    re-prompt on demand, so point at the browser menu instead.
 *                    Never reached on a browser that never fired the event.
 *  - `"ios"`       — iOS/iPadOS browser that can Add to Home Screen; show Share
 *                    instructions. `install()` resolves `"unavailable"`.
 *  - `"none"`      — no install path (desktop Firefox, iOS in-app webviews, the
 *                    server render): show nothing.
 *
 * SSR: the server snapshot is `mode: "none"` + dismissed, so server HTML and the
 * hydration render show nothing; the real state arrives on the post-hydration
 * render via `useSyncExternalStore`.
 */
import { useCallback, useSyncExternalStore } from "react";
import type { PwaConfig } from "./index";

export type InstallMode = "installed" | "prompt" | "manual" | "ios" | "none";
export type InstallOutcome = "accepted" | "dismissed" | "unavailable";

/** Not in lib.dom — Chromium-only. */
export interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

// ── Pure decision logic (unit-tested) ──────────────────────────────────────

/** In-app webviews: they render pages but cannot add to the home screen. */
const IN_APP = /FBAN|FBAV|FBIOS|Instagram|WhatsApp|\bLine\/|GSA\/|Gmail|Snapchat|MicroMessenger/;

/**
 * An iOS/iPadOS browser that can Add to Home Screen. iPadOS 13+ reports a
 * desktop Mac UA, so a "Macintosh" with touch points is an iPad. Safari and the
 * real third-party browsers (CriOS / EdgiOS / FxiOS — all carry "Safari/") can;
 * in-app webviews can't.
 * ponytail: UA-token list for in-app webviews; a webview that mimics Safari's UA
 * exactly (SFSafariViewController) is indistinguishable and still gets the steps.
 */
export function isIosInstallable({
  userAgent,
  maxTouchPoints,
}: {
  userAgent: string;
  maxTouchPoints: number;
}): boolean {
  const ios =
    /iPhone|iPad|iPod/.test(userAgent) ||
    (/Macintosh/.test(userAgent) && maxTouchPoints > 1);
  return ios && userAgent.includes("Safari/") && !IN_APP.test(userAgent);
}

/** What the session has seen of the install lifecycle. */
export interface InstallState {
  /** A `beforeinstallprompt` is captured and unspent. */
  canPrompt: boolean;
  /** One fired this session — the browser supports install. */
  seen: boolean;
  installed: boolean;
}

export type InstallEvent = "captured" | "consumed" | "installed";

export const initialInstallState: InstallState = {
  canPrompt: false,
  seen: false,
  installed: false,
};

export function nextInstallState(s: InstallState, e: InstallEvent): InstallState {
  switch (e) {
    case "captured":
      return { ...s, canPrompt: true, seen: true };
    case "consumed":
      return { ...s, canPrompt: false };
    case "installed":
      return { ...s, canPrompt: false, installed: true };
  }
}

export function resolveInstallMode(
  s: InstallState & { standalone: boolean; ios: boolean },
): InstallMode {
  if (s.standalone || s.installed) return "installed";
  if (s.canPrompt) return "prompt";
  if (s.ios) return "ios";
  if (s.seen) return "manual";
  return "none";
}

/** The auto-invite shows once: only where one tap installs or steps apply, never after dismissal. */
export function shouldAutoPrompt(mode: InstallMode, dismissed: boolean): boolean {
  return !dismissed && (mode === "prompt" || mode === "ios");
}

/** localStorage key for the app's "invite dismissed" flag. */
export function installDismissKey(cfg: Pick<PwaConfig, "name">): string {
  return `crivelo-pwa:${cfg.name.toLowerCase().replace(/\s+/g, "-")}:install-dismissed`;
}

/** Show the native dialog; a browser that throws (already shown, gesture lost) is "unavailable". */
export async function runPrompt(
  event: Pick<BeforeInstallPromptEvent, "prompt" | "userChoice">,
): Promise<InstallOutcome> {
  try {
    await event.prompt();
    return (await event.userChoice).outcome;
  } catch {
    return "unavailable";
  }
}

// ── Module-level capture ───────────────────────────────────────────────────
// `beforeinstallprompt` can fire before React mounts, so the listener is
// registered when this module is first evaluated, not in an effect. Import this
// module from a component that loads on every route (e.g. the app shell) so the
// listener is live from first paint.

let deferred: BeforeInstallPromptEvent | null = null;
let state = initialInstallState;
const listeners = new Set<() => void>();
const dispatch = (e: InstallEvent) => {
  state = nextInstallState(state, e);
  listeners.forEach((fn) => fn());
};

if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault(); // suppress Chromium's mini-infobar; we prompt on demand
    deferred = event as BeforeInstallPromptEvent;
    dispatch("captured");
  });
  window.addEventListener("appinstalled", () => {
    deferred = null;
    dispatch("installed");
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
    ...state,
    standalone:
      window.matchMedia("(display-mode: standalone)").matches ||
      nav.standalone === true,
    ios: isIosInstallable({
      userAgent: nav.userAgent,
      maxTouchPoints: nav.maxTouchPoints,
    }),
  });
}

/** Covers devices that refuse the write — the invite still stays closed this session. */
const sessionDismissed = new Set<string>();

function readDismissed(key: string): boolean {
  if (sessionDismissed.has(key)) return true;
  try {
    return window.localStorage.getItem(key) === "1";
  } catch {
    // Storage disabled: treat as dismissed rather than nag on every launch.
    return true;
  }
}

function writeDismissed(key: string): void {
  if (sessionDismissed.has(key)) return;
  sessionDismissed.add(key);
  try {
    window.localStorage.setItem(key, "1");
  } catch {
    // Storage disabled: the in-session set above still applies.
  }
  listeners.forEach((fn) => fn());
}

// ── Hook ───────────────────────────────────────────────────────────────────

export interface InstallPrompt {
  mode: InstallMode;
  /** True on a device that can install and hasn't dismissed the invite. */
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
    () => readDismissed(key),
    () => true,
  );

  const dismiss = useCallback(() => writeDismissed(key), [key]);

  const install = useCallback(async (): Promise<InstallOutcome> => {
    writeDismissed(key);
    const event = deferred;
    if (!event) return "unavailable";
    // A captured event can be prompted exactly once.
    deferred = null;
    dispatch("consumed");
    const outcome = await runPrompt(event);
    // Don't wait for `appinstalled` to stop offering the install.
    if (outcome === "accepted") dispatch("installed");
    return outcome;
  }, [key]);

  return { mode, autoPrompt: shouldAutoPrompt(mode, dismissed), install, dismiss };
}
