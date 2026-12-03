import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { classify } from "./catalog.ts";
import { CONSENT_CHANGED_EVENT, needsConsent, readConsent } from "./consent.ts";

describe("classify", () => {
  it("files reaching out as a contact and every other click as a CTA", () => {
    for (const label of ["footer.whatsapp", "contact.email", "nav.phone", "whatsapp", "chat.launcher"]) {
      expect(classify(label)).toBe("contact");
    }
    for (const label of ["hero.start-project", "whatsapp.banner", "chat.launcher.extra", "contact.submit"]) {
      expect(classify(label)).toBe("cta");
    }
  });
});

/** A minimal browser: storage, Do Not Track, and the event target the tags use. */
function fakeBrowser({ stored, dnt }: { stored?: string; dnt?: string } = {}) {
  const store = new Map<string, string>(stored ? [["kf-consent", stored]] : []);
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
  });
  vi.stubGlobal("navigator", { doNotTrack: dnt, userAgent: "test" });
  vi.stubGlobal("window", new EventTarget());
  return store;
}

describe("needsConsent", () => {
  const tagged = { consentMode: true, metaPixelId: " 123 " };

  beforeEach(() => fakeBrowser());
  afterEach(() => vi.unstubAllGlobals());

  it("asks only when consent mode is on and a tag is actually configured", () => {
    expect(needsConsent(tagged)).toBe(true);
    expect(needsConsent({ ...tagged, consentMode: false })).toBe(false);
    expect(needsConsent({ consentMode: true, metaPixelId: "   " })).toBe(false);
    expect(needsConsent(undefined)).toBe(false);
  });

  it("does not ask again once the visitor has decided either way", () => {
    fakeBrowser({ stored: "denied" });
    expect(needsConsent(tagged)).toBe(false);
    fakeBrowser({ stored: "granted" });
    expect(needsConsent(tagged)).toBe(false);
  });

  it("does not ask under Do Not Track, unless the site opted out of honouring it", () => {
    fakeBrowser({ dnt: "1" });
    expect(needsConsent(tagged)).toBe(false);
    expect(needsConsent({ ...tagged, respectDnt: false })).toBe(true);
  });

  it("treats unreadable storage as no decision rather than throwing", () => {
    vi.stubGlobal("localStorage", {
      getItem: () => {
        throw new Error("SecurityError");
      },
    });
    expect(readConsent()).toBeNull();
    expect(needsConsent(tagged)).toBe(true);
  });
});

describe("setConsent", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("stores the decision and announces it on window", async () => {
    const store = fakeBrowser();
    const { setConsent } = await import("./index.ts");
    const seen: unknown[] = [];
    (window as unknown as EventTarget).addEventListener(CONSENT_CHANGED_EVENT, (e) => seen.push((e as CustomEvent).detail));
    setConsent("denied");
    expect(store.get("kf-consent")).toBe("denied");
    expect(seen).toEqual(["denied"]);
  });
});

describe("the data layer", () => {
  /** A fresh module per test: `initPixels` keeps its settings in module state. */
  async function boot(settings: Parameters<typeof import("./index.ts").initPixels>[0], dnt?: string) {
    fakeBrowser({ dnt });
    const win = window as unknown as EventTarget & { location?: { pathname: string }; dataLayer?: unknown[] };
    win.location = { pathname: "/contact" };
    vi.resetModules();
    const pixels = await import("./index.ts");
    pixels.initPixels(settings);
    return { pixels, layer: () => win.dataLayer ?? [] };
  }

  afterEach(() => vi.unstubAllGlobals());

  it("publishes clicks with their semantic event and raw label, loading no tag when none is configured", async () => {
    // No `document` exists here, so a loader injecting a script would throw.
    const { pixels, layer } = await boot({});
    pixels.pixelEvent("footer.whatsapp");
    pixels.pixelPageview("/contact");
    expect(layer()).toEqual([
      { event: "kf_contact", kf_label: "footer.whatsapp", page_path: "/contact" },
      { event: "kf_pageview", page_path: "/contact" },
    ]);
  });

  it("reports a conversion with its value and id, unless its dashboard switch is off", async () => {
    const { pixels, layer } = await boot({ events: { lead: false } });
    pixels.pixelConversion("lead");
    pixels.pixelConversion("booking", { value: 500, currency: "EGP", id: "B-1" });
    expect(layer()).toEqual([
      { event: "kf_conversion", kf_kind: "booking", page_path: "/contact", value: 500, currency: "EGP", transaction_id: "B-1" },
    ]);
  });

  it("publishes nothing at all under Do Not Track", async () => {
    const { pixels, layer } = await boot({}, "1");
    pixels.pixelEvent("hero.start-project");
    pixels.pixelConversion("lead");
    expect(layer()).toEqual([]);
  });

  it("declares Google's consent as denied before anything else when consent mode is on", async () => {
    const { layer } = await boot({ consentMode: true, gtmId: "GTM-TEST" });
    const calls = layer().map((entry) => Array.from(entry as ArrayLike<unknown>));
    expect(calls[0][0]).toBe("js");
    expect(calls[1]).toEqual(["consent", "default", expect.objectContaining({ ad_storage: "denied", analytics_storage: "denied" })]);
    // Held: the container is not requested until the visitor accepts.
    expect(calls).toHaveLength(2);
  });
});

describe("which tags load", () => {
  afterEach(() => {
    vi.doUnmock("./loaders.ts");
    vi.unstubAllGlobals();
  });

  // The agency's container was published empty for weeks while the site's own
  // ids were switched off by it, so nothing was measured. Both must run.
  it("loads the site's own ids alongside a Tag Manager container", async () => {
    fakeBrowser({ stored: "granted" });
    const calls: string[] = [];
    vi.resetModules();
    vi.doMock("./loaders.ts", async (original) => {
      const real = await original<typeof import("./loaders.ts")>();
      const spy = (name: string) => (id: string) => void calls.push(`${name}:${id}`);
      return {
        ...real,
        ensureGtag: () => {},
        loadGtm: spy("gtm"),
        loadGoogleAnalytics: spy("ga4"),
        loadTikTok: spy("tiktok"),
        loadSnapchat: spy("snap"),
      };
    });
    (window as unknown as { gtag: () => void }).gtag = () => {};
    const pixels = await import("./index.ts");
    pixels.initPixels({
      consentMode: true,
      gtmId: "GTM-TEST",
      googleAnalyticsId: "G-TEST",
      tiktokPixelId: "TT1",
      snapchatPixelId: "SC1",
    });
    expect(calls).toEqual(["gtm:GTM-TEST", "ga4:G-TEST", "tiktok:TT1", "snap:SC1"]);
  });
});

describe("a private quote link", () => {
  afterEach(() => {
    vi.doUnmock("./loaders.ts");
    vi.unstubAllGlobals();
  });

  /** A returning visitor who accepted cookies, arriving on `path` — the case in which every tag would load at once. */
  async function arriveOn(path: string) {
    fakeBrowser({ stored: "granted" });
    const win = window as unknown as EventTarget & { location: { pathname: string }; dataLayer?: unknown[]; gtag: () => void };
    win.location = { pathname: path };
    win.gtag = () => {};
    const requested: string[] = [];
    vi.resetModules();
    vi.doMock("./loaders.ts", async (original) => {
      const real = await original<typeof import("./loaders.ts")>();
      const spy = (name: string) => (id: string) => void requested.push(`${name}:${id}`);
      return { ...real, ensureGtag: () => {}, loadGtm: spy("gtm"), loadGoogleAnalytics: spy("ga4"), loadMetaPixel: spy("meta") };
    });
    const pixels = await import("./index.ts");
    pixels.initPixels({ consentMode: true, gtmId: "GTM-TEST", googleAnalyticsId: "G-TEST", metaPixelId: "M1" });
    return { pixels, requested, win, layer: () => win.dataLayer ?? [] };
  }

  it("requests no tag and publishes nothing on a quote page, in any language", async () => {
    for (const path of ["/q/8f3kA-_z", "/ar/q/8f3kA-_z", "/Q/8f3kA-_z"]) {
      const { pixels, requested, layer } = await arriveOn(path);
      pixels.pixelPageview(path);
      pixels.pixelEvent("quote.accept-open");
      pixels.pixelConversion("quote_accepted", { value: 500, currency: "EGP", id: "Q-1" });
      expect(requested, path).toEqual([]);
      expect(layer(), path).toEqual([]);
    }
  });

  it("stays silent for the rest of that page load, so Back to the quote finds no tag running", async () => {
    const { pixels, requested, win, layer } = await arriveOn("/de/q/8f3kA-_z");
    win.location.pathname = "/de/contact";
    pixels.pixelPageview("/contact");
    // Accepting cookies is the other thing that loads every tag.
    pixels.setConsent("granted");
    expect(requested).toEqual([]);
    expect(layer()).toEqual([]);
  });

  it("is told nothing about a quote opened after the tags had loaded", async () => {
    const { pixels, requested, win, layer } = await arriveOn("/contact");
    expect(requested).toEqual(["gtm:GTM-TEST", "ga4:G-TEST", "meta:M1"]);
    win.location.pathname = "/q/8f3kA-_z";
    pixels.pixelPageview("/q/8f3kA-_z");
    pixels.pixelEvent("quote.accept-open");
    pixels.pixelConversion("quote_accepted", { value: 500, currency: "EGP", id: "Q-1" });
    expect(layer()).toEqual([]);
  });

  it("leaves a public page that merely resembles one alone", async () => {
    const { pixels, requested, layer } = await arriveOn("/blog/q/a");
    pixels.pixelPageview("/blog/q/a");
    expect(requested).toEqual(["gtm:GTM-TEST", "ga4:G-TEST", "meta:M1"]);
    expect(layer()).toEqual([{ event: "kf_pageview", page_path: "/blog/q/a" }]);
  });
});
