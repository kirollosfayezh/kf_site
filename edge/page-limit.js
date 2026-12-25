// @ts-check
/**
 * The per-network page limit: 20 pages a day, then a 24-hour block.
 *
 * Why it exists: in December a headless crawler opened ~270 pages one at a
 * time, each as a "new visitor", and the owner asked for a hard limit per IP.
 * Vercel's own firewall cannot express it (its longest rate-limit window is
 * 10 minutes and the Hobby plan has no timed blocks), so the rule lives here,
 * in the Routing Middleware that runs before the CDN.
 *
 * What it counts: full HTML page loads only. Assets never reach this code (the
 * middleware matcher skips any path with a dot), and a person clicking around
 * the site is one page load — the app navigates client-side after that. So 20
 * loads from one address in a day is a crawler, an office, or the owner testing.
 *
 * Three things keep the rule from hurting the business:
 *
 *   1. Search, ads, AI-answer and link-preview crawlers are never counted.
 *      Googlebot alone reads far more than 20 pages a day from one address;
 *      counting it would take the site out of Google within a week.
 *   2. A blocked person can press Continue (a plain form POST, no JavaScript)
 *      and carry on, up to MAX_PASSES times per block window. Crawlers do not
 *      submit forms. Shared addresses are common — Egyptian mobile carriers
 *      put thousands of phones behind one — so a wall with no door would
 *      eventually stop a real customer.
 *   3. Everything fails open: no IP, a cache error or a slow cache all mean
 *      "serve the page".
 *
 * This file is plain JavaScript on purpose. It is deployed by Vercel's
 * builder, not by Vite, and a .js file with one npm import leaves nothing for
 * that builder's TypeScript settings to disagree with.
 */

export const LIMIT = 20;
export const WINDOW_MS = 24 * 60 * 60 * 1000;
export const BLOCK_MS = 24 * 60 * 60 * 1000;
/** Continues a person may use before the block becomes a wall. */
export const MAX_PASSES = 3;
export const PASS_PATH = "/kf-continue";
const WHATSAPP = "https://wa.me/201500099671";

/**
 * Crawlers that are never counted, matched on the User-Agent.
 *
 * A User-Agent can be forged, so this is an allow-list of names, not proof of
 * identity. That is acceptable here: a crawler that lies about being Googlebot
 * only gets what every visitor had before this file existed.
 *
 * The AI names mirror AI_CRAWLERS in build/seo/robots.ts (a test keeps the two
 * in step): robots.txt invites them, so the limiter must not turn them away.
 * `Google-Extended` is a robots.txt token only and never appears as an agent.
 */
const CRAWLERS = new RegExp(
  [
    // Every Google agent carries the word (Googlebot, AdsBot-Google,
    // Google-InspectionTool, GoogleOther…) and no browser's User-Agent does —
    // Chrome's does not say "Google". Lighthouse is PageSpeed Insights.
    "google", "chrome-lighthouse",
    // Other search engines.
    "bingbot", "bingpreview", "adidxbot", "msnbot", "microsoftpreview", "duckduckbot", "applebot",
    "yandex", "petalbot", "yahoo! slurp",
    // AI assistants (see AI_CRAWLERS).
    "gptbot", "oai-searchbot", "chatgpt-user", "claudebot", "claude-user", "claude-searchbot",
    "perplexitybot", "perplexity-user", "ccbot", "cohere-ai", "meta-external", "duckassistbot",
    "mistralai-user", "amazonbot", "youbot",
    // Link previews and ad review on the platforms the company posts to.
    "facebookexternalhit", "facebot", "twitterbot", "linkedinbot", "whatsapp", "telegrambot",
    "slackbot", "discordbot", "pinterest", "snap url preview", "redditbot", "skypeuripreview",
  ]
    .map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    .join("|"),
  "i",
);

/** @param {string | null | undefined} ua */
export function isExemptCrawler(ua) {
  return !!ua && CRAWLERS.test(ua);
}

/**
 * A page path, as opposed to a file: no dot anywhere, and not one of the
 * prefixes the site proxies or serves as assets. The middleware matcher says
 * the same thing; this repeats it so the rule does not depend on how the
 * matcher string is compiled.
 * @param {string} pathname
 */
export function isPagePath(pathname) {
  if (pathname.includes(".")) return false;
  return !/^\/(assets|demo-assets|demos)(\/|$)/.test(pathname);
}

/**
 * The address the count is kept under. IPv4 as is; IPv6 cut to its /64, since
 * one phone or one server owns the whole /64 and can change the rest at will.
 * @param {string | null | undefined} ip
 * @returns {string | null}
 */
export function clientKey(ip) {
  if (!ip) return null;
  const addr = ip.trim().toLowerCase();
  if (!addr) return null;
  if (!addr.includes(":")) return addr;
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(addr);
  if (mapped) return mapped[1];
  const [head, tail] = addr.split("::");
  const left = head ? head.split(":") : [];
  const right = tail ? tail.split(":") : [];
  const groups = addr.includes("::")
    ? [...left, ...Array(Math.max(0, 8 - left.length - right.length)).fill("0"), ...right]
    : left;
  if (groups.length < 4) return addr;
  return `${groups.slice(0, 4).map((g) => g.replace(/^0+(?=.)/, "")).join(":")}::/64`;
}

/**
 * @typedef {object} Rec
 * @property {number} n       Pages counted in the current window.
 * @property {number} t0      When the current window started (ms).
 * @property {number} until   Blocked until (ms); 0 when not blocked.
 * @property {number} passes  Continues used in the current window.
 * @property {string} nonce   Ties a Continue to the block page that offered it.
 */

/**
 * Counts one page load.
 * @param {Rec | null | undefined} rec
 * @param {number} now
 * @param {() => string} newNonce
 * @returns {{ blocked: boolean, justBlocked: boolean, rec: Rec, write: boolean }}
 */
export function countPage(rec, now, newNonce) {
  if (rec && rec.until > now) return { blocked: true, justBlocked: false, rec, write: false };
  /** @type {Rec} */
  const next =
    rec && now - rec.t0 < WINDOW_MS
      ? { ...rec, until: 0 }
      : { n: 0, t0: now, until: 0, passes: 0, nonce: "" };
  next.n += 1;
  if (next.n <= LIMIT) return { blocked: false, justBlocked: false, rec: next, write: true };
  next.until = now + BLOCK_MS;
  next.nonce = newNonce();
  return { blocked: true, justBlocked: true, rec: next, write: true };
}

/**
 * A person pressed Continue. Valid only while blocked, with the nonce the
 * block page carried, and while passes remain.
 * @param {Rec | null | undefined} rec
 * @param {number} now
 * @param {string} nonce
 * @returns {Rec | null} the new record, or null when the Continue is refused
 */
export function applyContinue(rec, now, nonce) {
  if (!rec || rec.until <= now) return null;
  if (!nonce || nonce !== rec.nonce) return null;
  if (rec.passes >= MAX_PASSES) return null;
  // The window restarts here so the next 20 pages have a full day's record
  // behind them; `passes` carries over, which is what makes the fourth block
  // of a day a wall.
  return { n: 0, t0: now, until: 0, passes: rec.passes + 1, nonce: "" };
}

/** Seconds the record must outlive: the block if there is one, else the window. */
/** @param {Rec} rec @param {number} now */
export function ttlSeconds(rec, now) {
  const end = rec.until > now ? rec.until : rec.t0 + WINDOW_MS;
  return Math.max(60, Math.ceil((end - now) / 1000));
}

/** @param {string} s */
const esc = (s) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const COPY = {
  en: {
    title: "Daily page limit reached",
    h1: "You’ve reached today’s page limit",
    body: "To keep automated crawlers out, we limit how many pages one network can open in a day. Access from your network is paused for 24 hours.",
    ask: "Are you a person? Press Continue and carry on.",
    go: "Continue",
    wall: "This network has used all of today’s continues.",
    wa: "Message us on WhatsApp",
  },
  ar: {
    title: "تم بلوغ الحد اليومي للصفحات",
    h1: "وصلت إلى الحد اليومي للصفحات",
    body: "لمنع الزواحف الآلية، نحدّ من عدد الصفحات التي تُفتح من الشبكة نفسها في اليوم الواحد. تم إيقاف الوصول من شبكتك مؤقتًا لمدة 24 ساعة.",
    ask: "هل أنت شخص حقيقي؟ اضغط «متابعة» لإكمال التصفح.",
    go: "متابعة",
    wall: "استنفدت هذه الشبكة مرات المتابعة المتاحة اليوم.",
    wa: "راسلنا على واتساب",
  },
};

/**
 * The 429 page. Self-contained (no site CSS, fonts or scripts) so it costs a
 * blocked crawler nothing to receive and cannot break with a deploy. The mark
 * is the brand's kf_ logo, drawn exactly as src/components/KfLogo.tsx draws it.
 * @param {{ pathname: string, search?: string, rec: Rec }} o
 */
export function blockPage({ pathname, search = "", rec }) {
  const ar = /^\/ar(\/|$)/.test(pathname);
  const t = ar ? COPY.ar : COPY.en;
  const canContinue = rec.passes < MAX_PASSES;
  const action = canContinue
    ? `<p>${t.ask}</p><form method="post" action="${PASS_PATH}"><input type="hidden" name="nonce" value="${esc(rec.nonce)}"><input type="hidden" name="to" value="${esc(pathname + search)}"><button type="submit">${t.go}</button></form>`
    : `<p>${t.wall}</p>`;
  return `<!doctype html><html lang="${ar ? "ar" : "en"}" dir="${ar ? "rtl" : "ltr"}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${t.title} · KF Tech Solutions</title><style>
:root{--bg:linear-gradient(#fff,#fefefe);--t:#0a0a0d;--t2:#55555f;--b:#e7e7ec}
@media(prefers-color-scheme:dark){:root{--bg:linear-gradient(#0a0a0d,#0b0b0e);--t:#fff;--t2:#a2a2ae;--b:#23232b}}
*{box-sizing:border-box}html,body{height:100%;margin:0}
body{background:var(--bg) fixed;color:var(--t);font:16px/1.6 system-ui,-apple-system,"Segoe UI",Tahoma,Arial,sans-serif;display:grid;place-items:center;padding:24px}
main{max-width:460px;width:100%;text-align:center}svg{height:44px;width:auto;margin-bottom:28px}
h1{font-size:26px;line-height:1.25;margin:0 0 12px;letter-spacing:-.01em}p{color:var(--t2);margin:0 0 20px}
button{font:inherit;font-weight:650;border:0;border-radius:999px;background:var(--t);color:#fff;padding:13px 34px;cursor:pointer;min-height:48px}
@media(prefers-color-scheme:dark){button{color:#0a0a0d}}
button:focus-visible,a:focus-visible{outline:2px solid #fc6d3a;outline-offset:3px}
a{display:inline-block;margin-top:22px;color:var(--t);font-weight:600;text-decoration:underline;text-underline-offset:4px;padding:10px}
form{margin:0}</style></head><body><main>
<svg viewBox="0 0 206 100" role="img" aria-label="KF Tech Solutions"><defs><linearGradient id="g" gradientUnits="userSpaceOnUse" x1="136" y1="90" x2="206" y2="90"><stop offset="0" stop-color="#F80F85"/><stop offset=".5" stop-color="#FC6D3A"/><stop offset="1" stop-color="#FFCA4D"/></linearGradient></defs><g fill="none" stroke-width="20" stroke-linecap="round" stroke-linejoin="round"><g stroke="currentColor"><path d="M10 10 V90"/><path d="M12 70 C24 52 34 42 56 42 H112"/><path d="M23 56 C33 62 41 77 54 90"/><path d="M94 90 V46 Q94 10 128 12"/></g><path d="M146 90 H196" stroke="url(#g)"/></g></svg>
<h1>${t.h1}</h1><p>${t.body}</p>${action}
<a href="${WHATSAPP}" rel="nofollow">${t.wa}</a>
</main></body></html>`;
}

/**
 * A cache call that cannot hold a page up: the page is worth more than the count.
 * @param {Promise<any>} p @param {number} ms
 */
function within(p, ms) {
  /** @type {ReturnType<typeof setTimeout> | undefined} */
  let timer;
  const late = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error("page-limit: cache timeout")), ms);
  });
  return Promise.race([p, late]).finally(() => clearTimeout(timer));
}

/**
 * @typedef {object} Deps
 * @property {{ get(key: string): Promise<any>, set(key: string, value: any, o?: { ttl?: number, name?: string }): Promise<any> }} cache
 * @property {string | null | undefined} ip
 * @property {number} now
 * @property {(p: Promise<any>) => void} [defer]  Runs a write after the response (waitUntil).
 * @property {() => string} [newNonce]
 * @property {(event: object) => void} [log]
 * @property {string} [country]
 */

/**
 * The whole decision for one request.
 * @param {Request} request
 * @param {Deps} deps
 * @returns {Promise<Response | { pages: number } | null>}
 *   a Response to send as is (block page, or the answer to a Continue);
 *   `{ pages }` to serve the page, with the count so far; null to serve it uncounted.
 */
export async function handle(request, deps) {
  const url = new URL(request.url);
  const { cache, now } = deps;
  const defer = deps.defer ?? ((p) => void p.catch(() => {}));
  const newNonce = deps.newNonce ?? (() => globalThis.crypto.randomUUID());
  const key = clientKey(deps.ip);

  if (request.method === "POST" && url.pathname === PASS_PATH) {
    let nonce = "";
    let to = "/";
    try {
      const form = new URLSearchParams(await request.text());
      nonce = form.get("nonce") ?? "";
      const back = form.get("to") ?? "/";
      // Same-site paths only: "//host" and "/\host" are how a redirect leaves.
      if (/^\/(?![/\\])/.test(back)) to = back;
    } catch {
      /* an unreadable body is simply a refused Continue */
    }
    if (key) {
      try {
        const rec = await within(cache.get(key), 400);
        const passed = applyContinue(rec, now, nonce);
        if (passed) {
          await within(cache.set(key, passed, { ttl: ttlSeconds(passed, now), name: "page-limit" }), 400);
          deps.log?.({ event: "continued", ip: deps.ip, country: deps.country, passes: passed.passes });
        }
      } catch {
        /* cache unreachable: the redirect below lands on whatever the limiter then decides */
      }
    }
    return new Response(null, { status: 303, headers: { location: to, "cache-control": "no-store" } });
  }

  if (request.method !== "GET" || !isPagePath(url.pathname)) return null;
  const ua = request.headers.get("user-agent");
  if (!key || isExemptCrawler(ua)) return null;
  // A browser fetching a page ahead of time is not someone opening it, and
  // search-result prefetches for many people leave from the same few addresses.
  if (/prefetch|prerender/i.test(request.headers.get("sec-purpose") ?? request.headers.get("purpose") ?? "")) return null;

  const before = await within(cache.get(key), 400);
  const { blocked, justBlocked, rec, write } = countPage(before, now, newNonce);
  if (write) defer(cache.set(key, rec, { ttl: ttlSeconds(rec, now), name: "page-limit" }));
  if (!blocked) return { pages: rec.n };
  if (justBlocked) {
    deps.log?.({ event: "blocked", ip: deps.ip, country: deps.country, pages: rec.n, passes: rec.passes, ua: (ua ?? "").slice(0, 160), path: url.pathname });
  }
  return new Response(blockPage({ pathname: url.pathname, search: url.search, rec }), {
    status: 429,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
      "retry-after": String(Math.max(1, Math.ceil((rec.until - now) / 1000))),
      "x-robots-tag": "noindex",
      "x-kf-pages": "blocked",
    },
  });
}
