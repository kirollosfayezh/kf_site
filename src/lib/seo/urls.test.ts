import { describe, expect, it } from "vitest";
import { absolute, languageAlternates, localePath, markdownPath, sitePath } from "./urls.ts";

describe("sitePath", () => {
  it("leaves an ordinary path exactly as it is", () => {
    for (const path of ["/", "/services", "/blog/a//b", "/a\\b", "/feed.xml", ""]) expect(sitePath(path)).toBe(path);
  });

  it("turns anything a browser would read as another host back into a path here", () => {
    expect(sitePath("//evil.example/x")).toBe("/evil.example/x");
    expect(sitePath("///evil.example")).toBe("/evil.example");
    expect(sitePath("/\\evil.example")).toBe("/evil.example");
    expect(sitePath("\\\\evil.example")).toBe("/evil.example");
    expect(sitePath("\\/\\/evil.example")).toBe("/evil.example");
  });
});

describe("localePath", () => {
  it("keeps English at the root and prefixes every other language", () => {
    expect(localePath("en", "/services")).toBe("/services");
    expect(localePath("ar", "/services")).toBe("/ar/services");
    expect(localePath("de", "/blog/x")).toBe("/de/blog/x");
  });

  it("maps the homepage to the bare language prefix, with no trailing slash", () => {
    expect(localePath("en", "/")).toBe("/");
    expect(localePath("fr", "/")).toBe("/fr");
  });

  // The language menu builds its links from the address bar: on
  // `https://<site>//evil.example` the English entry was `href="//evil.example"`.
  it("never returns a path a browser would read as another host", () => {
    expect(localePath("en", "//evil.example")).toBe("/evil.example");
    expect(localePath("en", "/\\evil.example/x")).toBe("/evil.example/x");
    expect(localePath("ar", "//evil.example")).toBe("/ar/evil.example");
    expect(localePath("de", "//")).toBe("/de");
  });
});

describe("absolute", () => {
  it("joins an origin and a path", () => {
    expect(absolute("https://kf.test", "/about")).toBe("https://kf.test/about");
    expect(absolute("https://kf.test", "icon.png")).toBe("https://kf.test/icon.png");
  });

  it("passes an absolute URL through untouched", () => {
    expect(absolute("https://kf.test", "https://images.unsplash.com/x")).toBe("https://images.unsplash.com/x");
  });
});

describe("languageAlternates", () => {
  it("lists one URL per language plus x-default pointing at English", () => {
    expect(languageAlternates("https://kf.test", "/services", ["en", "ar"])).toEqual([
      { hreflang: "en", href: "https://kf.test/services" },
      { hreflang: "ar", href: "https://kf.test/ar/services" },
      { hreflang: "x-default", href: "https://kf.test/services" },
    ]);
  });
});

describe("markdownPath", () => {
  it("appends .md to a page and index.md to a directory URL", () => {
    expect(markdownPath("en", "/about")).toBe("/about.md");
    expect(markdownPath("de", "/blog/x")).toBe("/de/blog/x.md");
    expect(markdownPath("en", "/")).toBe("/index.md");
    expect(markdownPath("ar", "/")).toBe("/ar/index.md");
  });
});
