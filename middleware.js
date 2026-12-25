// @ts-check
/**
 * Vercel Routing Middleware: the per-network page limit (20 pages a day, then
 * a 24-hour block). The rule and its reasons are in edge/page-limit.js; this
 * file only connects it to Vercel — the visitor's address, the Runtime Cache
 * that holds the counts, and "carry on to the static page".
 *
 * It runs before the CDN for page paths only. Anything that goes wrong here
 * must never cost a visitor the page, so every failure ends in `next()`.
 */
import { geolocation, getCache, ipAddress, next, waitUntil } from "@vercel/functions";
import { handle } from "./edge/page-limit.js";

export const config = {
  runtime: "nodejs",
  // Page paths only: nothing with a dot (every asset, robots.txt, the sitemap,
  // the .md twins), and not the folders that are assets or proxied demos.
  matcher: ["/", "/((?!assets/|demo-assets/|demos/|.*\\.).*)"],
};

/** @param {Request} request */
export default async function middleware(request) {
  try {
    const result = await handle(request, {
      // Counts live under a hash of the address, in this project's namespace
      // (on the Hobby plan every project of the team shares one cache).
      cache: getCache({ namespace: "kf-page-limit" }),
      ip: ipAddress(request),
      now: Date.now(),
      defer: (p) => waitUntil(p.catch(() => {})),
      country: geolocation(request).country,
      // One line per block, readable in Vercel → Logs: the only place the
      // address of a blocked crawler is written down.
      log: (event) => console.warn(JSON.stringify({ kf: "page-limit", ...event })),
    });
    if (result instanceof Response) return result;
    return result ? next({ headers: { "x-kf-pages": String(result.pages) } }) : next();
  } catch (err) {
    console.error("page-limit failed open:", err);
    return next();
  }
}
