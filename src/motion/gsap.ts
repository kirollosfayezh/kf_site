import type { RefObject } from "react";
import { useEffect } from "react";
import { activeLenis } from "../lib/smooth-scroll";

/**
 * The GSAP motion layer (Dec 2026 redesign, "One Live Line", pass 2).
 *
 * GSAP + ScrollTrigger are loaded with a dynamic import *after* the page has
 * painted and gone idle, so they never compete with the prerendered first
 * paint (LCP) — every scene below starts from the visible, finished layout
 * and only takes over once the library is here. Nothing loads at all under
 * prefers-reduced-motion.
 *
 * Lenis fires no native scroll events (see smooth-scroll.tsx), so
 * ScrollTrigger is fed from Lenis' own scroll callback.
 */
type Gsap = typeof import("gsap").gsap;
type ST = typeof import("gsap/ScrollTrigger").ScrollTrigger;
export type Motion = { gsap: Gsap; ScrollTrigger: ST };

let loading: Promise<Motion> | null = null;
let hookedLenis: unknown = null;

function hookLenis(m: Motion) {
  const lenis = activeLenis;
  if (!lenis || hookedLenis === lenis) return;
  hookedLenis = lenis;
  lenis.on("scroll", m.ScrollTrigger.update);
}

export function reducedMotion() {
  return typeof window === "undefined" || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function idle(): Promise<void> {
  return new Promise((resolve) => {
    const go = () => ("requestIdleCallback" in window ? requestIdleCallback(() => resolve(), { timeout: 1200 }) : setTimeout(resolve, 200));
    if (document.readyState === "complete") go();
    else window.addEventListener("load", go, { once: true });
  });
}

export function loadMotion(): Promise<Motion> {
  loading ??= idle()
    .then(() => Promise.all([import("gsap"), import("gsap/ScrollTrigger")]))
    .then(([g, s]) => {
      const m: Motion = { gsap: g.gsap, ScrollTrigger: s.ScrollTrigger };
      m.gsap.registerPlugin(m.ScrollTrigger);
      m.ScrollTrigger.config({ ignoreMobileResize: true });
      hookLenis(m);
      window.addEventListener("kf:lenis", () => hookLenis(m));
      // Images, fonts and CMS content change the page height after load.
      document.fonts?.ready.then(() => m.ScrollTrigger.refresh());
      return m;
    });
  return loading;
}

/**
 * Run a scene once GSAP is here, scoped to `ref` with gsap.context and torn
 * down (ctx.revert) on unmount or when `deps` change. `build` may return a
 * cleanup for anything GSAP does not track (listeners, classes).
 */
export function useScene(
  ref: RefObject<HTMLElement | null>,
  build: (m: Motion, root: HTMLElement) => void | (() => void),
  deps: unknown[] = [],
) {
  useEffect(() => {
    if (reducedMotion()) return;
    let dead = false;
    let revert: (() => void) | undefined;
    loadMotion().then((m) => {
      const root = ref.current;
      if (dead || !root) return;
      let extra: void | (() => void);
      const ctx = m.gsap.context(() => {
        extra = build(m, root);
      }, root);
      // Let pins created by this scene re-measure everything below them.
      m.ScrollTrigger.refresh();
      revert = () => {
        if (typeof extra === "function") extra();
        ctx.revert();
      };
    });
    return () => {
      dead = true;
      revert?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}
