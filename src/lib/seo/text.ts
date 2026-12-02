import type { Lang } from "../langs.ts";
import { translate } from "../dict/index.ts";
import type { ArticleLike, PageSeo } from "./types.ts";

/**
 * Translates a title, description or keyword list through the same dictionary
 * the UI uses, keyed by the exact English string.
 *
 * Per-language URLs on their own are not enough: a German page serving the
 * English `<title>` and description still reads to Google as a near-duplicate
 * of the English one, which is the outcome the hreflang cluster exists to
 * prevent. Falls back to the English text so a missing entry degrades to
 * "untranslated" rather than "empty".
 */
export function tr(text: string, lang: Lang): string;
export function tr(text: string | undefined, lang: Lang): string | undefined;
export function tr(text: string | undefined, lang: Lang): string | undefined {
  if (!text || lang === "en") return text;
  return translate(text, lang);
}

/**
 * The title for one language: an editor's explicit translation first, then the
 * English text (built-in or overridden) through the dictionary.
 *
 * Before per-language overrides existed, any title edited in the dashboard
 * turned every translated page's `<title>` into that English string — the
 * dictionary is keyed by the *built-in* English, so the edited text matched
 * nothing and fell through untranslated.
 */
export function resolveTitle(page: PageSeo, lang: Lang): string {
  return page.titleByLang?.[lang]?.trim() || tr(page.title, lang);
}

export function resolveDesc(page: PageSeo, lang: Lang): string {
  return page.descByLang?.[lang]?.trim() || tr(page.desc, lang);
}

/** Roughly where Google cuts a title or a description in the results. */
const TITLE_MAX = 60;
/** Shorter than this, a cut title says too little to be worth it. */
const TITLE_MIN = 25;
const DESC_MAX = 160;

/**
 * A title that fits the results page (~60 characters; Google cuts the rest).
 * Shortened in the order that loses least meaning:
 *   1. the trailing brand ("| KF Tech Solutions") — Google shows the site
 *      name above the result anyway;
 *   2. a trailing " — label" (case studies: "Lumina Dental: … — Dental site");
 *   3. everything after the headline's colon ("Nearshoring to Egypt: what
 *      buyers should check first" keeps "Nearshoring to Egypt");
 * A headline with no such break is never cut mid-sentence: Google truncates
 * it at a word on its own, which reads better than our guess. Only the
 * <title> and og:title change; the page's own <h1> is untouched.
 */
export function fitTitle(title: string): string {
  return withBrand(shorten(title));
}

/** Short forms of the brand, tried in order, for a title that lost the full one. */
const SHORT_BRANDS = [" | KF Tech", " | KFTech"];

/**
 * Puts the brand back on a title that has none, when a short form still fits.
 *
 * Shortening drops "| KF Tech Solutions" first, which left most case-study and
 * article titles without the company's name at all (the SEO audit counted 257).
 * Nothing is removed here: the brand is only added, and only when the whole
 * title stays within the limit.
 */
function withBrand(t: string): string {
  if (/KF ?Tech/i.test(t)) return t;
  for (const b of SHORT_BRANDS) if (t.length + b.length <= TITLE_MAX) return t + b;
  return t;
}

function shorten(title: string): string {
  if (title.length <= TITLE_MAX) return title;
  const fits = (t: string) => t.length >= TITLE_MIN && t.length <= TITLE_MAX;
  let t = title.match(/^(.*\S)\s+[|—–-]\s+KF Tech[^|—–]*$/)?.[1] ?? title;
  if (t.length <= TITLE_MAX) return t;
  const dash = t.match(/^(.*\S)\s+[—–]\s+[^—–]+$/)?.[1];
  if (dash && dash.length <= TITLE_MAX) return dash;
  if (dash) t = dash;
  // ":" in English/German/Arabic, " :" with a space before it in French.
  const colon = t.match(/^(.+?)\s?[:：]\s/)?.[1];
  return colon && fits(colon) ? colon : t;
}

/**
 * A description that fits the results page: whole sentences where they fit,
 * else cut at a word with an ellipsis. Long card summaries (GenTrack's runs to
 * 280 characters) otherwise end mid-word in the snippet.
 */
export function fitDesc(desc: string): string {
  const d = desc.replace(/\s+/g, " ").trim();
  if (d.length <= DESC_MAX) return d;
  const head = d.slice(0, DESC_MAX);
  const stop = Math.max(...[". ", "! ", "? ", "؟ ", "。"].map((p) => head.lastIndexOf(p)));
  if (stop >= 90) return head.slice(0, stop + 1);
  const space = head.lastIndexOf(" ", DESC_MAX - 1);
  return `${head.slice(0, space > 90 ? space : DESC_MAX - 1).replace(/[,;:—–-]+$/, "")}…`;
}

/** One language of a CMS text, falling back to English, then Arabic. */
export function localized(text: ArticleLike["title"], lang: Lang): string {
  if (!text) return "";
  return text[lang] || text.en || text.ar || "";
}

/**
 * One language of a LocalizedText stored in `meta` — `seoTitle` and
 * `seoDescription` on services, markets, articles and projects — with no
 * cross-language fallback: an empty string means absent, and the caller falls
 * back to the text it derives from the page itself.
 */
export function metaText(item: ArticleLike, key: string, lang: Lang): string {
  const v = item.meta?.[key];
  if (!v || typeof v !== "object") return "";
  const s = (v as Partial<Record<Lang, unknown>>)[lang];
  return typeof s === "string" ? s.trim() : "";
}
