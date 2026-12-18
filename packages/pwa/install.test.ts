import { describe, expect, it } from "vitest";
import {
  initialInstallState,
  installDismissKey,
  isIosInstallable,
  nextInstallState,
  resolveInstallMode,
  runPrompt,
  shouldAutoPrompt,
  type InstallEvent,
} from "./install";

const UA = {
  safari:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1",
  ipadSafari:
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15",
  crios:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1",
  edgios:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 EdgiOS/131.2903.68 Mobile/15E148 Safari/605.1.15",
  fxios:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) FxiOS/133.0 Mobile/15E148 Safari/605.1.15",
  instagram:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 357.0.0.25.101 (iPhone15,2; iOS 18_1; pt_BR; pt; scale=3.00; 1179x2556; 655206126)",
  facebook:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/FBIOS;FBAV/490.0.0.40.107;FBBV/663003434;FBDV/iPhone15,2;FBMD/iPhone;FBSN/iOS;FBSV/18.1;FBSS/3;FBID/phone;FBLC/pt_BR;FBOP/5]",
  gsa:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) GSA/343.0.695551749 Mobile/15E148 Safari/604.1",
  line:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Safari Line/14.19.0",
  wechat:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 MicroMessenger/8.0.53(0x18003531) NetType/WIFI Language/zh_CN",
  mac: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15",
  android:
    "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36",
};

describe("isIosInstallable", () => {
  it.each(["safari", "crios", "edgios", "fxios"] as const)("%s on iPhone can", (k) => {
    expect(isIosInstallable({ userAgent: UA[k], maxTouchPoints: 5 })).toBe(true);
  });
  it("iPadOS by its Mac UA plus touch points", () => {
    expect(isIosInstallable({ userAgent: UA.ipadSafari, maxTouchPoints: 5 })).toBe(true);
  });
  it.each(["instagram", "facebook", "gsa", "line", "wechat"] as const)(
    "%s in-app webview can't",
    (k) => {
      expect(isIosInstallable({ userAgent: UA[k], maxTouchPoints: 5 })).toBe(false);
    },
  );
  it("a real Mac and Android are not iOS", () => {
    expect(isIosInstallable({ userAgent: UA.mac, maxTouchPoints: 0 })).toBe(false);
    expect(isIosInstallable({ userAgent: UA.android, maxTouchPoints: 5 })).toBe(false);
  });
});

describe("install lifecycle", () => {
  const env = { standalone: false, ios: false };
  const run = (...events: InstallEvent[]) =>
    resolveInstallMode({ ...events.reduce(nextInstallState, initialInstallState), ...env });

  it("no event ever: none (desktop with no install path)", () => {
    expect(run()).toBe("none");
  });
  it("captured: prompt", () => {
    expect(run("captured")).toBe("prompt");
  });
  it("captured then consumed (dialog cancelled): manual", () => {
    expect(run("captured", "consumed")).toBe("manual");
  });
  it("a fresh capture after consuming offers the prompt again", () => {
    expect(run("captured", "consumed", "captured")).toBe("prompt");
  });
  it("accepted or appinstalled: installed", () => {
    expect(run("captured", "consumed", "installed")).toBe("installed");
    expect(run("installed")).toBe("installed");
  });
  it("standalone wins; prompt beats iOS steps; iOS beats manual", () => {
    const s = nextInstallState(initialInstallState, "captured");
    expect(resolveInstallMode({ ...s, standalone: true, ios: true })).toBe("installed");
    expect(resolveInstallMode({ ...s, standalone: false, ios: true })).toBe("prompt");
    const spent = nextInstallState(s, "consumed");
    expect(resolveInstallMode({ ...spent, standalone: false, ios: true })).toBe("ios");
  });
});

describe("runPrompt", () => {
  it("resolves the user's choice", async () => {
    const ok = { prompt: async () => {}, userChoice: Promise.resolve({ outcome: "dismissed" as const }) };
    expect(await runPrompt(ok)).toBe("dismissed");
  });
  it("a throwing prompt() is unavailable, not a rejection", async () => {
    const bad = {
      prompt: async () => {
        throw new DOMException("already shown", "InvalidStateError");
      },
      userChoice: new Promise<never>(() => {}),
    };
    expect(await runPrompt(bad)).toBe("unavailable");
  });
});

describe("shouldAutoPrompt", () => {
  it("only prompt/ios, only before dismissal", () => {
    expect(shouldAutoPrompt("prompt", false)).toBe(true);
    expect(shouldAutoPrompt("ios", false)).toBe(true);
    expect(shouldAutoPrompt("prompt", true)).toBe(false);
    expect(shouldAutoPrompt("manual", false)).toBe(false);
    expect(shouldAutoPrompt("installed", false)).toBe(false);
    expect(shouldAutoPrompt("none", false)).toBe(false);
  });
});

it("installDismissKey is per app", () => {
  expect(installDismissKey({ name: "Salis" })).toBe("crivelo-pwa:salis:install-dismissed");
  expect(installDismissKey({ name: "Crivelo Web" })).not.toBe(
    installDismissKey({ name: "Salis" }),
  );
});
