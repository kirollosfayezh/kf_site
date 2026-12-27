import { describe, expect, it } from "vitest";
import ar from "../../lib/dict/ar.json";
import de from "../../lib/dict/de.json";
import fr from "../../lib/dict/fr.json";
import { ALL_REELS, clock, filterReels, posterUrl, reelsAt, thumbUrl, VIDEO_BASE, videoUrl } from "./data";
import { reelUrl, shareLink, shareTargets } from "./share";

const at = (iso: string) => Date.parse(iso);

describe("reel files", () => {
  it("serves the video from the video host and the pictures from the site", () => {
    const reel = ALL_REELS[0];
    // Tests run in dev mode: the local copies.
    expect(VIDEO_BASE).toBe("/reel-media");
    expect(videoUrl(reel)).toBe(`/reel-media/${reel.slug}.mp4`);
    // The pictures are needed for the first paint, so they ship with the site.
    expect(thumbUrl(reel)).toBe(`/reel-media/${reel.slug}-360.webp`);
    expect(posterUrl(reel)).toBe(`/reel-media/${reel.slug}-720.webp`);
  });
});

describe("reels list", () => {
  it("shows a reel from its publish time, newest first", () => {
    const early = reelsAt(at("2026-12-10T00:00:00Z"));
    const late = reelsAt(at("2026-12-28T00:00:00Z"));
    expect(early.length).toBeGreaterThan(0);
    expect(late.length).toBeGreaterThan(early.length);
    expect(late.every((r) => at(r.publishAt) <= at("2026-12-28T00:00:00Z"))).toBe(true);
    const times = late.map((r) => at(r.publishAt));
    expect(times).toEqual([...times].sort((a, b) => b - a));
  });

  it("takes a reel down after its end date (the year-end discount ads)", () => {
    const ads = ALL_REELS.filter((r) => r.until);
    expect(ads.length).toBe(2);
    const december = reelsAt(at("2026-12-30T00:00:00Z")).map((r) => r.slug);
    const january = reelsAt(at("2027-01-02T00:00:00Z")).map((r) => r.slug);
    for (const ad of ads) {
      expect(december).toContain(ad.slug);
      expect(january).not.toContain(ad.slug);
    }
  });

  it("filters by voice-over language", () => {
    const all = reelsAt(at("2027-01-02T00:00:00Z"));
    expect(filterReels(all, "ar").every((r) => r.lang === "ar")).toBe(true);
    expect(filterReels(all, "ar").length + filterReels(all, "en").length).toBe(all.length);
  });

  it("has every title and description in Arabic, German and French", () => {
    const missing = ALL_REELS.flatMap((r) => [r.title, r.desc]).filter(
      (key) => ![ar, de, fr].every((d: Record<string, string>) => d[key]?.trim()),
    );
    expect(missing).toEqual([]);
  });

  it("gives every reel a unique, link-safe address", () => {
    const slugs = ALL_REELS.map((r) => r.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    expect(slugs.every((s) => /^[a-z0-9]+(-[a-z0-9]+)*$/.test(s))).toBe(true);
  });

  it("formats a length as minutes and seconds", () => {
    expect([5, 39, 60, 71.4].map(clock)).toEqual(["0:05", "0:39", "1:00", "1:11"]);
  });
});

describe("sharing a reel", () => {
  const url = reelUrl("https://kftechsolutions.dev/", "/ar/reels", "law-firm-website");

  it("builds the address of one reel on the page the visitor is on", () => {
    expect(url).toBe("https://kftechsolutions.dev/ar/reels?v=law-firm-website");
    expect(reelUrl("http://localhost:5273", "/reels/", "a-b")).toBe("http://localhost:5273/reels?v=a-b");
  });

  it("puts the encoded address into every app's own share link", () => {
    const enc = encodeURIComponent(url);
    for (const target of shareTargets(true)) {
      const link = shareLink(target, url, "A title & more");
      expect(link, target).toContain(target === "whatsapp" || target === "email" ? encodeURIComponent(url) : enc);
      expect(link, target).not.toContain(" ");
    }
    expect(shareLink("whatsapp", url, "Hi")).toBe(`https://wa.me/?text=${encodeURIComponent(`Hi\n${url}`)}`);
    expect(shareLink("snapchat", url, "Hi")).toBe(`https://www.snapchat.com/share?link=${enc}`);
    expect(shareLink("telegram", url, "A & B")).toBe(`https://t.me/share/url?url=${enc}&text=A%20%26%20B`);
  });

  it("offers Messenger only where its app can open", () => {
    expect(shareTargets(true)).toContain("messenger");
    expect(shareTargets(false)).not.toContain("messenger");
    expect(shareTargets(false)[0]).toBe("whatsapp");
  });
});
