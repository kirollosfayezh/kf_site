import type { RefObject } from "react";
import { useScene } from "../../motion/gsap";
import h from "../Home.module.css";

/**
 * The home page's scroll scenes (redesign pass 2, "One Live Line"). One
 * gsap.context over the whole page, built after GSAP has lazy-loaded, so the
 * prerendered page paints exactly as before and the scenes take over from the
 * visible layout. Everything here is transform/opacity/clip-path.
 *
 * - every section headline: words rise out of their masks as it enters;
 * - hero: the product mockup tilts back into depth as you scroll away, and
 *   follows the mouse a little on desktop;
 * - services index: names slide in from alternating sides, scrubbed;
 * - process (desktop): the section pins and one timeline walks the cursor
 *   along the line, filling each stage as it passes; phones get a staggered
 *   rise instead;
 * - included: the cells drop into the grid one after another;
 * - founder photo: unmasked from the bottom as it enters;
 * - final call to action: the panel grows out of a cursor-sized pill.
 *
 * Words/cells already on screen when GSAP arrives are left alone — nothing
 * the visitor is looking at ever blinks out and back in.
 */
export function useHomeMotion(ref: RefObject<HTMLElement | null>) {
  useScene(ref, ({ gsap, ScrollTrigger }, root) => {
    const rtl = document.documentElement.dir === "rtl";
    const dir = rtl ? -1 : 1;
    const below = (el: Element) => el.getBoundingClientRect().top > window.innerHeight * 0.92;
    const mm = gsap.matchMedia();

    // Pins first (ScrollTrigger measures triggers below a pin with its spacer).
    mm.add("(min-width: 1101px)", () => {
      const wrap = root.querySelector<HTMLElement>(`.${h.stepsWrap}`);
      const section = wrap?.closest("section");
      if (!wrap || !section) return;
      wrap.classList.add(h.stepsGsap);
      const fill = wrap.querySelector(`.${h.stepsFill}`);
      const head = wrap.querySelector(`.${h.stepsHead}`);
      const steps = gsap.utils.toArray<HTMLElement>(`.${h.step}`, wrap);
      const tl = gsap.timeline({
        defaults: { ease: "none" },
        scrollTrigger: {
          trigger: section,
          start: "top 72px",
          end: () => `+=${Math.round(window.innerHeight * 1.6)}`,
          pin: true,
          scrub: 0.8,
          anticipatePin: 1,
          invalidateOnRefresh: true,
        },
      });
      tl.fromTo(fill, { scaleX: 0 }, { scaleX: 1, duration: 10 }, 0);
      tl.fromTo(head, { xPercent: -100 * dir }, { xPercent: 0, duration: 10 }, 0);
      steps.forEach((step, i) => {
        const at = (10 * i) / (steps.length - 1);
        const no = step.querySelector(`.${h.stepNo}`);
        tl.fromTo(step, { opacity: 0.28, y: 26 }, { opacity: 1, y: 0, duration: 1.2, ease: "power2.out" }, Math.max(0, at - 0.9));
        if (no) tl.fromTo(no, { "--fill": 0 }, { "--fill": 1, duration: 0.5 }, at);
      });
      tl.to({}, { duration: 1.5 });
      return () => wrap.classList.remove(h.stepsGsap);
    });
    mm.add("(max-width: 1100px)", () => {
      gsap.utils.toArray<HTMLElement>(`.${h.step}`, root).forEach((step) => {
        if (!below(step)) return;
        gsap.fromTo(step, { x: -40 * dir, opacity: 0 }, { x: 0, opacity: 1, duration: 0.8, ease: "power3.out", scrollTrigger: { trigger: step, start: "top 88%", once: true } });
      });
    });

    // Headlines: words rise when the headline enters.
    gsap.utils.toArray<HTMLElement>(".kf-split", root).forEach((split) => {
      if (!below(split)) return;
      const words = split.querySelectorAll(".kf-wi");
      gsap.fromTo(words, { yPercent: 110, rotate: 4 * dir }, {
        yPercent: 0, rotate: 0, duration: 0.95, ease: "power4.out", stagger: 0.07,
        scrollTrigger: { trigger: split, start: "top 88%", once: true },
      });
    });

    // Hero mockup: depth on scroll out; a little mouse tilt on desktop.
    const frame = root.querySelector<HTMLElement>(`.${h.heroVideoFrame}`);
    const hero = root.querySelector<HTMLElement>("[data-hero]");
    if (frame && hero) {
      gsap.set(frame, { transformPerspective: 1100, transformOrigin: "50% 100%" });
      gsap.fromTo(frame, { rotateX: 0, scale: 1, y: 0 }, {
        rotateX: 16, scale: 0.88, y: 70, ease: "none",
        scrollTrigger: { trigger: hero, start: "top top", end: "bottom top", scrub: 0.6 },
      });
      mm.add("(hover: hover) and (pointer: fine)", () => {
        const ry = gsap.quickTo(frame, "rotateY", { duration: 0.8, ease: "power3" });
        const move = (e: PointerEvent) => {
          const r = hero.getBoundingClientRect();
          ry(((e.clientX - r.left) / r.width - 0.5) * 10);
        };
        const leave = () => ry(0);
        hero.addEventListener("pointermove", move);
        hero.addEventListener("pointerleave", leave);
        return () => {
          hero.removeEventListener("pointermove", move);
          hero.removeEventListener("pointerleave", leave);
        };
      });
    }

    // Services index: names slide in from alternating sides, scrubbed.
    gsap.utils.toArray<HTMLElement>(`.${h.idxTitle}`, root).forEach((title, i) => {
      const row = title.closest("li");
      if (!row || !below(row)) return;
      const side = (i % 2 ? -1 : 1) * dir;
      const reach = window.innerWidth < 640 ? 56 : 120;
      gsap.fromTo(title, { x: reach * side, opacity: 0.15 }, {
        x: 0, opacity: 1, ease: "none",
        scrollTrigger: { trigger: row, start: "top 98%", end: "top 62%", scrub: 0.6 },
      });
    });

    // Included: cells drop into the grid one after another.
    const cells = gsap.utils.toArray<HTMLElement>(`.${h.includedItem}`, root).filter(below);
    if (cells.length) {
      gsap.fromTo(cells, { y: 60, rotateX: -35, opacity: 0, transformPerspective: 800, transformOrigin: "50% 0%" }, {
        y: 0, rotateX: 0, opacity: 1, duration: 0.9, ease: "power3.out", stagger: { each: 0.07, grid: "auto", from: rtl ? "end" : "start" },
        scrollTrigger: { trigger: cells[0].parentElement, start: "top 82%", once: true },
      });
    }

    // Founder photo: unmasked from the bottom.
    const founder = root.querySelector<HTMLElement>(`.${h.founder}`);
    if (founder && below(founder)) {
      gsap.fromTo(founder, { clipPath: "inset(100% 0% 0% 0% round 24px)" }, {
        clipPath: "inset(0% 0% 0% 0% round 24px)", ease: "none",
        scrollTrigger: { trigger: founder, start: "top 92%", end: "top 45%", scrub: 0.6 },
      });
      const img = founder.querySelector("img");
      if (img) gsap.fromTo(img, { scale: 1.25 }, { scale: 1, ease: "none", scrollTrigger: { trigger: founder, start: "top bottom", end: "bottom top", scrub: true } });
    }

    // Final CTA: the panel grows out of a cursor-sized pill.
    const panel = root.querySelector<HTMLElement>(`.${h.ctaPanel}`);
    if (panel && below(panel)) {
      gsap.fromTo(panel, { clipPath: "inset(46% 42% 46% 42% round 999px)" }, {
        clipPath: "inset(0% 0% 0% 0% round 32px)", ease: "power2.inOut",
        scrollTrigger: { trigger: panel, start: "top 95%", end: "top 40%", scrub: 0.7 },
      });
    }

    ScrollTrigger.refresh();
    return () => mm.revert();
  });
}
