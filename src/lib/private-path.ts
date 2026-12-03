import { LANGS } from "./langs.ts";

/**
 * Pages whose address is itself the key to them.
 *
 * A client's quote lives at `/q/<token>` (`/ar/q/<token>` in Arabic), and
 * whoever holds that address can open the quote. So the address must not
 * travel: not to the marketing tags, which report the URL of every page they
 * run on, and not into our own analytics, where it would be stored as a page
 * path for anyone reading the numbers to open.
 *
 * Free of React and the DOM, so the tag gate (`lib/pixels`), the first-party
 * beacon (`services/analytics`) and the tests all put the same question to
 * the same pattern.
 */

// With or without the language prefix: the router hands out paths with the
// prefix stripped, `window.location` has it on. Case-insensitive because the
// router's own matching is — `/Q/<token>` opens the quote too. Everything
// after `/q/` counts as the secret, so nothing appended to it survives.
const PRIVATE = new RegExp(`^(/(?:${LANGS.join("|")}))?/q/[^/?#].*$`, "i");

/** Whether `path` is a private link — a page no third party may be told about. */
export function isPrivatePath(path: string): boolean {
  return PRIVATE.test(path);
}

/**
 * `path` as it may be recorded: a private link keeps its shape and loses its
 * token (`/ar/q/8f3k…` → `/ar/q/:token`), so the page view still counts as "a
 * quote was opened". Every other path comes back untouched.
 */
export function redactPath(path: string): string {
  return path.replace(PRIVATE, (_match, prefix: string | undefined) => `${(prefix ?? "").toLowerCase()}/q/:token`);
}
