import { afterEach, describe, expect, it, vi } from "vitest";

/**
 * A minimal browser on `path`, and whatever was sent to the API. Each test
 * loads a fresh module: the queue and the session live in module state.
 *
 * Both transports are captured: a keepalive fetch while the page is open, and
 * sendBeacon as it closes (see `send` in analytics.ts).
 */
async function visit(path: string, search = "") {
  const sent: Promise<string>[] = [];
  const storage = () => {
    const store = new Map<string, string>();
    return {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    };
  };
  vi.stubGlobal("localStorage", storage());
  vi.stubGlobal("sessionStorage", storage());
  vi.stubGlobal("navigator", { sendBeacon: (_url: string, body: Blob) => (sent.push(body.text()), true) });
  vi.stubGlobal("fetch", (_url: string, init: { body: string }) => (sent.push(Promise.resolve(init.body)), Promise.resolve(new Response(null))));
  vi.stubGlobal("document", { referrer: "https://kftechsolutions.dev/q/8f3kA-_z", documentElement: { lang: "en" }, visibilityState: "visible" });
  vi.stubGlobal("addEventListener", () => {});
  vi.stubGlobal("window", {
    location: { pathname: path, search, host: "kftechsolutions.dev" },
    screen: { width: 390, height: 844 },
    innerWidth: 390,
    setTimeout: () => 0,
    clearTimeout: () => {},
  });
  vi.resetModules();
  const analytics = await import("./analytics.ts");
  /** Everything queued so far, as the API receives it. */
  const flushed = async () => {
    // A consent event is sent straight away, and takes the queue with it.
    analytics.trackConsent("granted", "banner");
    const batches = await Promise.all(sent);
    return { raw: batches.join("\n"), events: batches.flatMap((b) => (JSON.parse(b) as { events: Record<string, unknown>[] }).events) };
  };
  return { analytics, flushed };
}

describe("first-party analytics on a private quote link", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("counts the page view and the clicks, without the token anywhere in what is sent", async () => {
    const { analytics, flushed } = await visit("/ar/q/8f3kA-_z", "?utm_source=whatsapp");
    // The router's path has the language prefix stripped; the address bar's has it on.
    analytics.trackPageview("/q/8f3kA-_z");
    analytics.trackClick("quote.accept-open");
    analytics.trackConversionEvent("quote_accepted");
    const { raw, events } = await flushed();

    expect(raw).not.toContain("8f3kA-_z");
    expect(events.map((e) => [e.type, e.path])).toEqual([
      ["session", "/ar/q/:token"],
      ["pageview", "/q/:token"],
      ["click", "/ar/q/:token"],
      ["conversion", "/ar/q/:token"],
      ["consent", "/ar/q/:token"],
    ]);
    expect(events[0].touch).toEqual({ landingPath: "/ar/q/:token", utmSource: "whatsapp" });
  });

  it("records every other page exactly as before", async () => {
    const { analytics, flushed } = await visit("/ar/services/pos");
    analytics.trackPageview("/services/pos");
    analytics.trackClick("hero.start-project");
    const { events } = await flushed();
    expect(events.map((e) => [e.type, e.path])).toEqual([
      ["session", "/ar/services/pos"],
      ["pageview", "/services/pos"],
      ["click", "/ar/services/pos"],
      ["consent", "/ar/services/pos"],
    ]);
  });
});
