import { describe, expect, it } from "vitest";
import { AI_CRAWLERS } from "../build/seo/robots.ts";
import {
  BLOCK_MS,
  LIMIT,
  MAX_PASSES,
  PASS_PATH,
  WINDOW_MS,
  blockPage,
  clientKey,
  handle,
  isExemptCrawler,
  isPagePath,
} from "./page-limit.js";
import { config } from "../middleware.js";

const CHROME =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const HOUR = 60 * 60 * 1000;

/** A Runtime Cache stand-in that honours ttl against the test's own clock. */
function fakeCache(clock) {
  const store = new Map();
  return {
    store,
    writes: 0,
    async get(key) {
      const hit = store.get(key);
      if (!hit) return null;
      if (hit.expires <= clock.now) {
        store.delete(key);
        return null;
      }
      return structuredClone(hit.value);
    },
    async set(key, value, o = {}) {
      this.writes++;
      store.set(key, { value: structuredClone(value), expires: clock.now + (o.ttl ?? 0) * 1000 });
    },
  };
}

function world() {
  const clock = { now: Date.UTC(2026, 11, 25, 12) };
  const cache = fakeCache(clock);
  const logs = [];
  let nonces = 0;
  const pending = [];
  const visit = async (path = "/", { ip = "203.0.113.7", ua = CHROME, headers = {}, method = "GET", body } = {}) => {
    const res = await handle(
      new Request(`https://kftechsolutions.dev${path}`, { method, body, headers: { "user-agent": ua, ...headers } }),
      { cache, ip, now: clock.now, defer: (p) => pending.push(p), newNonce: () => `nonce-${++nonces}`, log: (e) => logs.push(e), country: "CN" },
    );
    await Promise.all(pending.splice(0));
    return res;
  };
  const pressContinue = (nonce, to = "/blog", opts = {}) =>
    visit(PASS_PATH, {
      method: "POST",
      body: new URLSearchParams({ nonce, to }).toString(),
      headers: { "content-type": "application/x-www-form-urlencoded" },
      ...opts,
    });
  return { clock, cache, logs, visit, pressContinue };
}

const nonceOf = async (res) => /name="nonce" value="([^"]*)"/.exec(await res.clone().text())?.[1];

describe("the 20-pages-a-day rule", () => {
  it("serves 20 pages, blocks the 21st, and keeps blocking for 24 hours", async () => {
    const w = world();
    for (let i = 1; i <= LIMIT; i++) expect(await w.visit(`/blog/post-${i}`)).toEqual({ pages: i });

    const blocked = await w.visit("/blog/post-21");
    expect(blocked).toBeInstanceOf(Response);
    expect(blocked.status).toBe(429);
    expect(blocked.headers.get("cache-control")).toBe("no-store");
    expect(blocked.headers.get("x-robots-tag")).toBe("noindex");
    expect(Number(blocked.headers.get("retry-after"))).toBe(BLOCK_MS / 1000);
    expect(w.logs).toEqual([expect.objectContaining({ event: "blocked", ip: "203.0.113.7", country: "CN", pages: 21 })]);

    w.clock.now += 23 * HOUR;
    expect((await w.visit("/")).status).toBe(429);
    expect(w.logs).toHaveLength(1); // logged once, when the block began

    w.clock.now += HOUR + 1000;
    expect(await w.visit("/")).toEqual({ pages: 1 });
  });

  it("forgets the count when a day passes without reaching the limit", async () => {
    const w = world();
    for (let i = 1; i <= LIMIT; i++) await w.visit("/");
    w.clock.now += WINDOW_MS + 1000;
    expect(await w.visit("/")).toEqual({ pages: 1 });
  });

  it("counts each address on its own, and an IPv6 network as one", async () => {
    const w = world();
    for (let i = 1; i <= LIMIT; i++) await w.visit("/", { ip: "203.0.113.7" });
    expect(await w.visit("/", { ip: "203.0.113.8" })).toEqual({ pages: 1 });
    expect((await w.visit("/", { ip: "203.0.113.7" })).status).toBe(429);

    for (let i = 1; i <= LIMIT; i++) await w.visit("/", { ip: `2a02:cb0:12:ab::${i.toString(16)}` });
    expect((await w.visit("/", { ip: "2a02:cb0:12:ab:ffff::1" })).status).toBe(429);
    expect(await w.visit("/", { ip: "2a02:cb0:12:ac::1" })).toEqual({ pages: 1 });
  });

  it("does not write to the cache while blocked", async () => {
    const w = world();
    for (let i = 0; i <= LIMIT; i++) await w.visit("/");
    const writes = w.cache.writes;
    for (let i = 0; i < 50; i++) await w.visit("/");
    expect(w.cache.writes).toBe(writes);
  });
});

describe("what is never counted", () => {
  it.each([
    ["Googlebot", "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)"],
    ["Google Ads", "AdsBot-Google (+http://www.google.com/adsbot.html)"],
    ["PageSpeed", `${CHROME} Chrome-Lighthouse`],
    ["Bing", "Mozilla/5.0 (compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm)"],
    ["ChatGPT search", "Mozilla/5.0 AppleWebKit/537.36; compatible; OAI-SearchBot/1.0"],
    ["Facebook previews", "facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)"],
    ["WhatsApp previews", "WhatsApp/2.23.20.0 A"],
  ])("%s", async (_name, ua) => {
    const w = world();
    for (let i = 0; i < LIMIT * 3; i++) expect(await w.visit("/", { ua })).toBeNull();
    expect(w.cache.writes).toBe(0);
  });

  it("every assistant robots.txt invites", () => {
    for (const name of AI_CRAWLERS) expect(isExemptCrawler(`Mozilla/5.0 (compatible; ${name}/1.0)`), name).toBe(true);
  });

  it("an ordinary browser is not mistaken for a crawler", () => {
    for (const ua of [
      CHROME,
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1",
      "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36",
      "Mozilla/5.0 (Linux; Android 14; SM-A546B Build/UP1A; wv) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/489.0.0.66.81;]",
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Instagram 357.0.0.25.101",
      "",
      null,
    ])
      expect(isExemptCrawler(ua), String(ua)).toBe(false);
  });

  it("files, proxied demos, other methods, prefetches and requests with no address", async () => {
    const w = world();
    for (const path of ["/assets/index-abc.js", "/robots.txt", "/sitemap.xml", "/about.md", "/favicon.ico", "/demos/cafe", "/demo-assets/x"])
      expect(isPagePath(path), path).toBe(false);
    for (const path of ["/", "/ar", "/blog/software-companies-in-egypt", "/fr/services/custom-software", "/q/abc123"])
      expect(isPagePath(path), path).toBe(true);

    for (let i = 0; i < LIMIT * 2; i++) {
      expect(await w.visit("/robots.txt")).toBeNull();
      expect(await w.visit("/", { method: "HEAD" })).toBeNull();
      expect(await w.visit("/", { headers: { "sec-purpose": "prefetch;anonymous-client-ip" } })).toBeNull();
      expect(await w.visit("/", { ip: null })).toBeNull();
    }
    expect(w.cache.writes).toBe(0);
  });

  it("the matcher Vercel compiles agrees with isPagePath", () => {
    // Vercel anchors each matcher; these two are plain regular expressions.
    const res = config.matcher.map((m) => new RegExp(`^${m}$`));
    const matches = (p) => res.some((r) => r.test(p));
    for (const p of ["/", "/ar", "/blog/x", "/de/services/iot-solutions", "/q/abc", PASS_PATH]) expect(matches(p), p).toBe(true);
    for (const p of ["/assets/a.js", "/robots.txt", "/about.md", "/demos/cafe", "/demo-assets/a/b", "/blog/x.html", "/og/default.png"])
      expect(matches(p), p).toBe(false);
  });
});

describe("Continue: the door for a person", () => {
  it("unblocks with the page's own nonce and sends the person back where they were", async () => {
    const w = world();
    for (let i = 0; i < LIMIT; i++) await w.visit("/");
    const blocked = await w.visit("/ar/blog/x?utm_source=fb");
    const html = await blocked.clone().text();
    expect(html).toContain('dir="rtl"');
    expect(html).toContain('name="to" value="/ar/blog/x?utm_source=fb"');

    const res = await w.pressContinue(await nonceOf(blocked), "/ar/blog/x?utm_source=fb");
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe("/ar/blog/x?utm_source=fb");
    expect(await w.visit("/ar/blog/x")).toEqual({ pages: 1 });
    expect(w.logs.at(-1)).toEqual(expect.objectContaining({ event: "continued", passes: 1 }));
  });

  it("refuses a wrong or missing nonce, and another address's nonce", async () => {
    const w = world();
    for (let i = 0; i <= LIMIT; i++) await w.visit("/");
    for (let i = 0; i <= LIMIT; i++) await w.visit("/", { ip: "198.51.100.1" });
    const other = await nonceOf(await w.visit("/", { ip: "198.51.100.1" }));

    for (const nonce of ["", "guess", other]) {
      expect((await w.pressContinue(nonce)).status).toBe(303);
      expect((await w.visit("/")).status).toBe(429);
    }
  });

  it("does nothing for an address that is not blocked", async () => {
    const w = world();
    await w.visit("/");
    await w.pressContinue("anything");
    expect(await w.visit("/")).toEqual({ pages: 2 });
  });

  it(`becomes a wall after ${MAX_PASSES} continues in a day`, async () => {
    const w = world();
    let last;
    for (let round = 0; round <= MAX_PASSES; round++) {
      for (let i = 0; i < LIMIT; i++) expect(await w.visit("/")).toEqual({ pages: i + 1 });
      last = await w.visit("/");
      expect(last.status).toBe(429);
      if (round < MAX_PASSES) await w.pressContinue(await nonceOf(last));
    }
    const html = await last.text();
    expect(html).not.toContain("<form");
    expect(html).toContain("wa.me/201500099671");
    await w.pressContinue("nonce-4");
    expect((await w.visit("/")).status).toBe(429);

    w.clock.now += BLOCK_MS + 1000;
    expect(await w.visit("/")).toEqual({ pages: 1 });
  });

  it("only ever redirects inside the site", async () => {
    const w = world();
    for (const to of ["//evil.example", "/\\evil.example", "https://evil.example", "javascript:alert(1)", ""])
      expect((await w.pressContinue("x", to)).headers.get("location"), to).toBe("/");
  });
});

describe("failing open", () => {
  it("serves the page when the cache throws or hangs", async () => {
    const req = () => new Request("https://kftechsolutions.dev/", { headers: { "user-agent": CHROME } });
    const base = { ip: "203.0.113.7", now: Date.now() };
    await expect(handle(req(), { ...base, cache: { get: async () => { throw new Error("down"); }, set: async () => {} } })).rejects.toThrow("down");
    await expect(handle(req(), { ...base, cache: { get: () => new Promise(() => {}), set: async () => {} } })).rejects.toThrow("cache timeout");
    // middleware.js turns both rejections into next(); see its try/catch.
  });

  it("a Continue still redirects when the cache is unreachable", async () => {
    const res = await handle(
      new Request(`https://kftechsolutions.dev${PASS_PATH}`, { method: "POST", body: "nonce=a&to=/services" }),
      { ip: "203.0.113.7", now: Date.now(), cache: { get: async () => { throw new Error("down"); }, set: async () => {} } },
    );
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe("/services");
  });
});

describe("the address the count is kept under", () => {
  it.each([
    ["197.48.1.9", "197.48.1.9"],
    ["::ffff:41.33.1.2", "41.33.1.2"],
    ["2A02:0CB0:1234:00ab:1:2:3:4", "2a02:cb0:1234:ab::/64"],
    ["2a02:cb0::1", "2a02:cb0:0:0::/64"],
    ["", null],
    [undefined, null],
  ])("%s → %s", (ip, key) => expect(clientKey(ip)).toBe(key));
});

describe("the block page", () => {
  it("is self-contained, escapes what it echoes, and speaks the page's language", () => {
    const rec = { n: 21, t0: 0, until: 1, passes: 0, nonce: 'a"b' };
    const en = blockPage({ pathname: "/blog/x", search: '?q="><script>alert(1)</script>', rec });
    expect(en).toContain('lang="en" dir="ltr"');
    expect(en).not.toContain("<script");
    expect(en).not.toMatch(/(src|href)="(?!https:\/\/wa\.me\/)/); // no site CSS, fonts or scripts
    expect(en).toContain('value="a&#34;b"');
    expect(blockPage({ pathname: "/ar", rec })).toContain("متابعة");
    expect(blockPage({ pathname: "/arabic-guide", rec })).toContain('lang="en"');
  });
});
