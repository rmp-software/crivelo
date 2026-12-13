import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { entryKey, goToFragment, previousIs } from "./use-hash";

describe("entryKey / previousIs", () => {
  const base = "https://salis.test/receitas/minha#edit=x";

  it("keys an entry by path + search + hash", () => {
    expect(entryKey("#id=x", base)).toBe("/receitas/minha#id=x");
    expect(entryKey("/receitas", base)).toBe("/receitas");
    expect(entryKey("https://salis.test/receitas/a?b=1#c", base)).toBe("/receitas/a?b=1#c");
  });

  it("trusts only a stamp from this session naming this exact entry", () => {
    const state = { salis_prev: { session: "s1", href: "/receitas/minha#id=x" } };
    expect(previousIs(state, "/receitas/minha#id=x", "s1")).toBe(true);
    // A stamp from before a reload.
    expect(previousIs(state, "/receitas/minha#id=x", "s0")).toBe(false);
    // Same fragment, another route.
    expect(previousIs(state, "/receitas/outra#id=x", "s1")).toBe(false);
    expect(previousIs(null, "/receitas", "s1")).toBe(false);
    expect(previousIs({ __NA: true }, "/receitas", "s1")).toBe(false);
  });
});

/** A minimal same-document history: enough to watch goToFragment push or pop. */
function fakeWindow(start: string, state: unknown = null) {
  const entries: { url: URL; state: unknown }[] = [{ url: new URL(start), state }];
  let index = 0;
  const history = {
    get state() {
      return entries[index].state;
    },
    pushState(next: unknown, _: string, url?: string) {
      entries.splice(index + 1);
      entries.push({ url: new URL(url ?? entries[index].url.href, entries[index].url), state: next });
      index++;
    },
    replaceState(next: unknown, _: string, url?: string) {
      entries[index] = { url: new URL(url ?? entries[index].url.href, entries[index].url), state: next };
    },
    back() {
      index = Math.max(0, index - 1);
    },
  };
  const win = {
    history,
    get location() {
      return entries[index].url;
    },
    dispatchEvent() {
      return true;
    },
  };
  return { win, stack: () => entries.slice(0, index + 1).map((entry) => entry.url.hash) };
}

describe("goToFragment", () => {
  const original = { window: globalThis.window, HashChangeEvent: globalThis.HashChangeEvent };
  beforeEach(() => {
    globalThis.HashChangeEvent ??= class extends Event {} as unknown as typeof HashChangeEvent;
  });
  afterEach(() => {
    globalThis.window = original.window;
  });

  it("pops back to the view the builder was opened from (Salvar / Cancelar)", () => {
    const { win, stack } = fakeWindow("https://salis.test/receitas/minha#id=x");
    globalThis.window = win as unknown as Window & typeof globalThis;
    goToFragment("#edit=x");
    expect(stack()).toEqual(["#id=x", "#edit=x"]);
    goToFragment("#id=x", { replace: true });
    expect(stack()).toEqual(["#id=x"]);
  });

  it("pushes when the previous-entry stamp predates this session (a reload)", () => {
    const { win, stack } = fakeWindow("https://salis.test/receitas/minha#edit=x", {
      salis_prev: { session: "before-reload", href: "/receitas/minha#id=x" },
    });
    globalThis.window = win as unknown as Window & typeof globalThis;
    goToFragment("#id=x");
    expect(stack()).toEqual(["#edit=x", "#id=x"]);
  });

  it("replace keeps the stamp, so the next step back still pops", () => {
    const { win, stack } = fakeWindow("https://salis.test/receitas/minha#id=x");
    globalThis.window = win as unknown as Window & typeof globalThis;
    goToFragment("#preparo=x");
    goToFragment("#preparo=y", { replace: true });
    expect(stack()).toEqual(["#id=x", "#preparo=y"]);
    goToFragment("#id=x");
    expect(stack()).toEqual(["#id=x"]);
  });
});
