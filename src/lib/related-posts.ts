import { listedIn, metaString } from "./content-helpers.ts";
import type { Lang } from "./langs.ts";

/** The fields of a blog card this needs. */
export interface RelatedCard {
  id?: string;
  slug?: string;
  meta?: Record<string, unknown>;
}

/**
 * The three articles shown under a post: same category first, newest
 * otherwise — never the post itself, and never one that is not written in this
 * language (its link would serve English).
 *
 * Shared by the Article page and the build-time prerender. The prerender keeps
 * only these cards in an article's content snapshot instead of every post on
 * the blog (~64 kB per page); hydration picks the same three from them, and
 * the full list is revalidated from the API on load anyway.
 */
export function relatedPosts<T extends RelatedCard>(
  all: readonly T[],
  post: RelatedCard | null | undefined,
  lang: Lang,
): T[] {
  const tag = metaString(post?.meta, "tag");
  const items = all.filter((x) => x.id !== post?.id && x.slug !== post?.slug && listedIn(x.meta, lang));
  const sameTag = items.filter((x) => metaString(x.meta, "tag") === tag);
  return (sameTag.length ? sameTag : items).slice(0, 3);
}
