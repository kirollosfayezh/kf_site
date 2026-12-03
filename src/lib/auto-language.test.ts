import { afterEach, describe, expect, it, vi } from "vitest";
import { applyAutoLanguage } from "./auto-language.ts";

/** A browser at `url`, recording where it was sent instead of going there. */
function browserAt(url: string, storedLang?: string) {
  const { pathname, search, hash } = /^(?<pathname>[^?#]*)(?<search>\?[^#]*)?(?<hash>#.*)?$/.exec(url)!.groups as Record<string, string | undefined>;
  const store = new Map<string, string>(storedLang ? [["kf-lang", storedLang]] : []);
  const went: string[] = [];
  const tidied: string[] = [];
  const storage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) };
  vi.stubGlobal("localStorage", storage);
  vi.stubGlobal("sessionStorage", storage);
  vi.stubGlobal("document", { referrer: "" });
  vi.stubGlobal("window", {
    // Taken apart by hand: `new URL()` would tidy the very paths under test.
    location: { pathname: pathname ?? "/", search: search ?? "", hash: hash ?? "", href: `https://kf.test${url}`, replace: (to: string) => void went.push(to) },
    history: { replaceState: (_s: unknown, _t: string, to: string) => void tidied.push(to) },
  });
  applyAutoLanguage();
  return { went, tidied, store };
}

/** Where a browser on https://kf.test ends up when sent to `target`. */
const hostOf = (target: string) => new URL(target, "https://kf.test/somewhere/").host;

describe("the legacy ?lang= redirect", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("turns the parameter into the language prefix and keeps the rest of the URL", () => {
    expect(browserAt("/services?lang=ar").went).toEqual(["/ar/services"]);
    expect(browserAt("/?lang=de&utm_source=x#top").went).toEqual(["/de?utm_source=x#top"]);
    expect(browserAt("/ar/services?lang=en&utm_source=x").went).toEqual(["/services?utm_source=x"]);
    expect(browserAt("/ar?lang=fr").went).toEqual(["/fr"]);
  });

  it("only tidies the address bar when the page is already the right one", () => {
    const { went, tidied, store } = browserAt("/ar/services?lang=ar#faq");
    expect(went).toEqual([]);
    expect(tidied).toEqual(["/ar/services#faq"]);
    expect(store.get("kf-lang")).toBe("ar");
  });

  it("never redirects off the site, however the path was dressed up", () => {
    const urls = [
      // Dropping the language prefix used to leave `//evil.example` as the target.
      "/en//evil.example/x?lang=en",
      "/ar//evil.example?lang=en",
      "/ar///evil.example?lang=en",
      "/de/\\evil.example?lang=en",
      "/fr/\\/evil.example?lang=en",
      "//evil.example?lang=en",
      "//evil.example?lang=ar",
      "/\\evil.example?lang=en",
      "//ar//evil.example?lang=en",
      "//en/evil.example?lang=de",
    ];
    for (const url of urls) {
      const { went, tidied } = browserAt(url);
      for (const target of [...went, ...tidied]) {
        expect(target, url).toMatch(/^\/(?![/\\])/);
        expect(hostOf(target), url).toBe("kf.test");
      }
      expect(went.length + tidied.length, url).toBe(1);
    }
    expect(browserAt("/en//evil.example/x?lang=en").went).toEqual(["/evil.example/x"]);
  });
});

describe("the stored language", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("sends an unprefixed URL to the language the visitor picked, and leaves a prefixed one alone", () => {
    expect(browserAt("/services?x=1#a", "de").went).toEqual(["/de/services?x=1#a"]);
    expect(browserAt("/", "ar").went).toEqual(["/ar"]);
    expect(browserAt("/fr/services", "ar").went).toEqual([]);
    expect(browserAt("/services", "en").went).toEqual([]);
    expect(browserAt("/services", "xx").went).toEqual([]);
  });

  it("stays on the site for a path that starts with two slashes", () => {
    const { went } = browserAt("//evil.example/x", "ar");
    expect(went).toEqual(["/ar//evil.example/x"]);
    expect(hostOf(went[0])).toBe("kf.test");
  });
});
