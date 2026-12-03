import { describe, expect, it } from "vitest";
import { isPrivatePath, redactPath } from "./private-path.ts";

describe("isPrivatePath", () => {
  it("recognises a quote link, with or without a language prefix", () => {
    for (const path of ["/q/8f3kA-_z", "/ar/q/8f3kA-_z", "/de/q/x", "/fr/q/x", "/en/q/x"]) {
      expect(isPrivatePath(path), path).toBe(true);
    }
  });

  it("matches the way the router does: any case, and whatever follows the token", () => {
    for (const path of ["/Q/8f3k", "/AR/q/8f3k", "/q/8f3k/", "/q/8f3k/print", "/q/8f3k?x=1"]) {
      expect(isPrivatePath(path), path).toBe(true);
    }
  });

  it("leaves every public page alone", () => {
    for (const path of ["/", "/q", "/q/", "/ar/q/", "/quote", "/qa/x", "/blog/q/x", "/services/q", "/xx/q/abc", "/ar", ""]) {
      expect(isPrivatePath(path), path).toBe(false);
    }
  });
});

describe("redactPath", () => {
  it("takes the token out and keeps the language prefix", () => {
    expect(redactPath("/q/8f3kA-_z")).toBe("/q/:token");
    expect(redactPath("/ar/q/8f3kA-_z")).toBe("/ar/q/:token");
    expect(redactPath("/DE/Q/8f3kA-_z")).toBe("/de/q/:token");
  });

  it("keeps nothing that was appended to the token", () => {
    expect(redactPath("/q/8f3k/print")).toBe("/q/:token");
    expect(redactPath("/fr/q/8f3k?ref=8f3k#8f3k")).toBe("/fr/q/:token");
  });

  it("returns a public path untouched", () => {
    for (const path of ["/", "/contact", "/ar/services/pos", "/q/", "/blog/q/x"]) {
      expect(redactPath(path)).toBe(path);
    }
  });
});
