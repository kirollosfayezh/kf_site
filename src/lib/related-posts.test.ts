import { describe, expect, it } from "vitest";
import { relatedPosts, type RelatedCard } from "./related-posts.ts";

const TAGS = ["Business Systems", "Web Development", "Mobile", "POS System"];
const WORDS = ["egypt", "pos", "erp", "pricing", "saudi arabia", "online store", "app development", "inventory"];

/** A blog of sixty posts: four categories, a few keywords each. */
const posts: RelatedCard[] = Array.from({ length: 60 }, (_, i) => ({
  id: `id-${i}`,
  slug: `post-${i}`,
  meta: {
    tag: TAGS[i % TAGS.length],
    tags: [WORDS[i % WORDS.length], WORDS[(i * 3 + 1) % WORDS.length], "egypt"],
    // Every fifth post is written in English and Arabic only.
    ...(i % 5 === 0 ? { langs: ["en", "ar"] } : {}),
  },
}));

const slugs = (cards: RelatedCard[]) => cards.map((c) => c.slug);

describe("relatedPosts", () => {
  it("returns six cards, never the post itself", () => {
    for (const post of posts) {
      const picked = relatedPosts(posts, post, "en");
      expect(picked).toHaveLength(6);
      expect(slugs(picked)).not.toContain(post.slug);
      expect(new Set(slugs(picked)).size).toBe(6);
    }
  });

  it("links every post from at least three others", () => {
    const inbound = new Map<string, number>();
    for (const post of posts) {
      for (const card of relatedPosts(posts, post, "en")) inbound.set(card.slug!, (inbound.get(card.slug!) ?? 0) + 1);
    }
    for (const post of posts) expect(inbound.get(post.slug!) ?? 0, post.slug).toBeGreaterThanOrEqual(3);
  });

  it("picks the same six, in the same order, from only the six it picked", () => {
    for (const post of posts) {
      const picked = relatedPosts(posts, post, "en");
      // The prerender ships only these cards; hydration picks from them.
      expect(slugs(relatedPosts(picked, post, "en"))).toEqual(slugs(picked));
      expect(slugs(relatedPosts([...picked].reverse(), post, "en"))).toEqual(slugs(picked));
    }
  });

  it("puts the posts that share the most keywords first", () => {
    const post = { id: "x", slug: "pos-price", meta: { tag: "POS System", tags: ["pos", "pricing", "egypt"] } };
    const twin = { id: "y", slug: "pos-choice", meta: { tag: "POS System", tags: ["pos", "pricing", "egypt"] } };
    expect(relatedPosts([...posts, twin], post, "en")[0].slug).toBe("pos-choice");
  });

  it("matches on the words of the slug and keywords, and ranks the subject above the place", () => {
    const post = { id: "a", slug: "custom-crm-egypt", meta: { tag: "Business Systems", tags: ["custom CRM Egypt", "client portal"] } };
    const sameSubject = { id: "b", slug: "real-estate-crm-dubai", meta: { tag: "Business Systems", tags: ["real estate CRM", "UAE"] } };
    const samePlace = { id: "c", slug: "clinic-management-system-egypt", meta: { tag: "Business Systems", tags: ["clinic", "Egypt"] } };
    const picked = relatedPosts([...posts, samePlace, sameSubject], post, "en");
    expect(picked[0].slug).toBe("real-estate-crm-dubai");
  });

  it("never offers a post that is not written in this language", () => {
    for (const post of posts) {
      for (const card of relatedPosts(posts, post, "de")) {
        expect((card.meta?.langs as string[] | undefined) ?? ["de"]).toContain("de");
      }
    }
  });

  it("returns nothing until the post has loaded", () => {
    expect(relatedPosts(posts, null, "en")).toEqual([]);
    expect(relatedPosts(posts, undefined, "en")).toEqual([]);
  });
});
