import { listedIn, metaString } from "./content-helpers.ts";
import type { Lang } from "./langs.ts";

/** The fields of a blog card this needs. */
export interface RelatedCard {
  id?: string;
  slug?: string;
  meta?: Record<string, unknown>;
}

/** Cards chosen by topic, and cards that keep every article linked. */
const TOPICAL = 3;
const NEIGHBOURS = 3;

const lower = (v: unknown) => (typeof v === "string" ? v.trim().toLowerCase() : "");
const keyOf = (card: RelatedCard) => card.slug || card.id || "";

/** Words every other post has too: sharing one says nothing about the topic. */
const COMMON = new Set([
  "a", "an", "and", "at", "by", "for", "from", "how", "in", "is", "it", "of", "on", "or", "the", "to", "vs", "what", "when", "with", "your",
  "business", "businesses", "companies", "company", "custom", "development", "guide", "management", "software", "system", "systems",
]);
/** Where a post is about. Worth less than its subject: an Egypt post about
 *  clinics is closer to a Saudi post about clinics than to one about Egypt's POS. */
const PLACES = new Set([
  "abu", "arabia", "bahrain", "cairo", "dhabi", "dubai", "egypt", "gcc", "gulf", "jordan", "ksa", "kuwait", "oman", "qatar", "riyadh", "saudi", "uae",
]);

/**
 * The words a post is about, from its slug and its English keywords
 * (`meta.tags`). Whole tags almost never repeat between posts ("custom CRM
 * Egypt" against "real estate CRM"), so the match is on their words.
 */
function topicWords(card: RelatedCard): Set<string> {
  const tags = Array.isArray(card.meta?.tags) ? (card.meta.tags as unknown[]).map(lower) : [];
  const words = [keyOf(card).toLowerCase(), ...tags].join(" ").split(/[^a-z0-9]+/);
  return new Set(words.filter((w) => w.length > 1 && !COMMON.has(w)));
}

/** FNV-1a: a fixed place on a ring for each slug, the same on every build and browser. */
function ring(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/**
 * The six articles shown under a post, in this language.
 *
 * It used to be "the first three posts of the same category", so every post
 * in a category of forty linked to the same three and the other thirty-seven
 * had no link from any article. A page with two internal links is one a
 * search engine finds late and trusts little: two months after publishing,
 * three quarters of the blog was still "discovered, not indexed".
 *
 * Two picks, both a function of the post and the candidate alone:
 *
 * - **Neighbours.** Every slug has a fixed place on a ring. A post links to
 *   the three same-category posts that follow it there, so every post is
 *   linked from the three that precede it. This is what guarantees no article
 *   is left without links.
 * - **By topic.** Then the three posts that share the most subject words with
 *   it (see `topicWords`), with a bonus for the same category.
 *
 * Because neither pick depends on which other cards are in the list, picking
 * again from only the six picked returns the same six in the same order. The
 * prerender relies on that: it ships just these cards in an article's content
 * snapshot instead of every post on the blog, and hydration picks from them.
 *
 * Never the post itself, and never one that is not written in this language
 * (its link would serve English).
 */
export function relatedPosts<T extends RelatedCard>(
  all: readonly T[],
  post: RelatedCard | null | undefined,
  lang: Lang,
): T[] {
  if (!post) return [];
  const self = keyOf(post);
  const origin = ring(self);
  const tag = lower(metaString(post.meta, "tag"));
  const own = topicWords(post);

  const cards = all
    .filter((x) => x.id !== post.id && keyOf(x) !== self && listedIn(x.meta, lang))
    .map((card) => {
      const sameTag = lower(metaString(card.meta, "tag")) === tag;
      let shared = 0;
      for (const word of topicWords(card)) if (own.has(word)) shared += PLACES.has(word) ? 1 : 3;
      return {
        card,
        sameTag,
        score: shared + (sameTag ? 2 : 0),
        // How far round the ring this card sits after the post.
        step: (ring(keyOf(card)) - origin) >>> 0,
        key: keyOf(card),
      };
    });

  const byStep = (a: (typeof cards)[number], b: (typeof cards)[number]) => a.step - b.step || (a.key < b.key ? -1 : 1);

  const inCategory = cards.filter((c) => c.sameTag);
  const neighbours = (inCategory.length >= NEIGHBOURS ? inCategory : cards).slice().sort(byStep).slice(0, NEIGHBOURS);
  const taken = new Set(neighbours.map((c) => c.key));

  const topical = cards
    .filter((c) => !taken.has(c.key))
    .sort((a, b) => b.score - a.score || byStep(a, b))
    .slice(0, TOPICAL);

  return [...topical, ...neighbours].map((c) => c.card);
}
