import manifest from "./manifest.json" with { type: "json" };

/**
 * The reels on /reels. The list and its media are made by
 * `build/make-reels.mjs` from the finished social videos; this file only
 * reads the manifest that script writes.
 *
 * Titles and descriptions are stored in English and reach the page through
 * `t()`, like every other string: the translations live in `lib/dict`.
 */
export interface Reel {
  id: string;
  slug: string;
  /** The language of the voice-over, not of the page. */
  lang: "ar" | "en";
  kind: "reel" | "ad";
  title: string;
  desc: string;
  /** When the reel went out on social; it is not shown here before then. */
  publishAt: string;
  /** Set on a video that carries a dated offer: hidden once it has passed. */
  until?: string;
  /** Whole seconds. */
  duration: number;
  bytes: number;
  /** The video's file name in the bucket, `<slug>-<hash of its bytes>.mp4`. */
  file: string;
  /** The thumbnail's average colour, shown while it loads. */
  bg: string;
  /** A page where the visitor can try the site the reel shows. */
  demo?: string;
}

export const ALL_REELS = manifest.items as Reel[];

/**
 * The moment the first render is pinned to. The prerendered HTML and the
 * browser's first pass must list the same reels or hydration fails, and
 * "now" differs between the build machine and a visitor's phone. Both use
 * this, then the page moves to the real time once it has mounted.
 */
export const BUILT_AT = Date.parse(manifest.builtAt);

/** The reels that are out, and not yet withdrawn, at `now`. Newest first. */
export function reelsAt(now: number, items: Reel[] = ALL_REELS): Reel[] {
  return items.filter((r) => Date.parse(r.publishAt) <= now && (!r.until || Date.parse(r.until) >= now));
}

export type ReelFilter = "all" | Reel["lang"];

export function filterReels(items: Reel[], filter: ReelFilter): Reel[] {
  return filter === "all" ? items : items.filter((r) => r.lang === filter);
}

/**
 * Where the videos are served from. On the live site that is Cloudflare R2
 * (traffic there is free, and the videos stay out of the site's repository and
 * its hosting allowance); the dev server plays the local copies that
 * `build/make-reels.mjs` writes. `VITE_REEL_VIDEO_BASE` overrides both.
 * `import.meta.env` is undefined under plain Node (the build scripts import
 * this file), hence the `?.`.
 */
export const VIDEO_BASE = (
  import.meta.env?.VITE_REEL_VIDEO_BASE?.trim() ||
  (import.meta.env?.DEV ? "/reel-media" : "https://media.kftechsolutions.dev/reels")
).replace(/\/+$/, "");

/** The local copy keeps its plain name; the bucket's carries the hash (see `build/make-reels.mjs`). */
export const videoUrl = (r: Reel) => (VIDEO_BASE === "/reel-media" ? `/reel-media/${r.slug}.mp4` : `${VIDEO_BASE}/${r.file}`);
/** 360×640, for the grid. */
export const thumbUrl = (r: Reel) => `/reel-media/${r.slug}-360.webp`;
/** 720×1280, for the player before the video starts. */
export const posterUrl = (r: Reel) => `/reel-media/${r.slug}-720.webp`;

/** `39` → `0:39`, `71` → `1:11`. */
export function clock(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/**
 * Whether the visitor has asked their browser to save data, or is on a
 * connection where a 2 MB video is a real cost. The player then waits for a
 * tap on every reel instead of starting the next one by itself.
 */
export function prefersLessData(): boolean {
  if (typeof navigator === "undefined") return false;
  const c = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
  return Boolean(c?.saveData) || c?.effectiveType === "slow-2g" || c?.effectiveType === "2g";
}
