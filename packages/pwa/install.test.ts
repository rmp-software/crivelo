import { describe, expect, it } from "vitest";
import {
  installDismissKey,
  isIos,
  resolveInstallMode,
  shouldAutoPrompt,
} from "./install";

const IPHONE =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";
const MAC =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15";
const ANDROID =
  "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";

describe("isIos", () => {
  it("detects iPhone", () => {
    expect(isIos({ userAgent: IPHONE, maxTouchPoints: 5 })).toBe(true);
  });
  it("detects iPadOS by its Mac UA plus touch points", () => {
    expect(isIos({ userAgent: MAC, maxTouchPoints: 5 })).toBe(true);
  });
  it("leaves a real Mac and Android alone", () => {
    expect(isIos({ userAgent: MAC, maxTouchPoints: 0 })).toBe(false);
    expect(isIos({ userAgent: ANDROID, maxTouchPoints: 5 })).toBe(false);
  });
});

describe("resolveInstallMode", () => {
  const base = { standalone: false, installed: false, canPrompt: false, ios: false };
  it("standalone or installed wins over everything", () => {
    expect(
      resolveInstallMode({ ...base, standalone: true, canPrompt: true, ios: true }),
    ).toBe("installed");
    expect(resolveInstallMode({ ...base, installed: true, canPrompt: true })).toBe(
      "installed",
    );
  });
  it("a captured prompt beats iOS instructions", () => {
    expect(resolveInstallMode({ ...base, canPrompt: true, ios: true })).toBe("prompt");
  });
  it("iOS without a prompt gets instructions; otherwise none", () => {
    expect(resolveInstallMode({ ...base, ios: true })).toBe("ios");
    expect(resolveInstallMode(base)).toBe("none");
  });
});

describe("shouldAutoPrompt", () => {
  it("only on an install path, only before dismissal", () => {
    expect(shouldAutoPrompt("prompt", false)).toBe(true);
    expect(shouldAutoPrompt("ios", false)).toBe(true);
    expect(shouldAutoPrompt("prompt", true)).toBe(false);
    expect(shouldAutoPrompt("installed", false)).toBe(false);
    expect(shouldAutoPrompt("none", false)).toBe(false);
  });
});

it("installDismissKey is per app", () => {
  expect(installDismissKey({ name: "Salis" })).toBe(
    "crivelo-pwa:salis:install-dismissed",
  );
  expect(installDismissKey({ name: "Crivelo Web" })).not.toBe(
    installDismissKey({ name: "Salis" }),
  );
});
