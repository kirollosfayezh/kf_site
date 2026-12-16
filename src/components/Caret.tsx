import { useEffect, useRef } from "react";

/**
 * The live cursor: the gradient "_" from the kf_ logo, used as the site's
 * motion system (Dec 2026, concept "One Live Line"). In the logo story the
 * cursor means "the product is live, and we are still here".
 *
 * Sized in em, so it scales with whatever text it follows, and placed inline
 * after the last glyph, so in Arabic it lands on the left with no extra work.
 *
 * - default: blinks three times when it first appears, then stays solid;
 * - `live`: keeps blinking, but only while it is on screen (one shared
 *   IntersectionObserver toggles `data-on`), so off-screen cursors cost nothing;
 * - `still`: never blinks (e.g. a cursor that is part of a static lockup).
 *
 * Decorative only (aria-hidden). Under reduced motion every cursor is solid.
 */
let io: IntersectionObserver | null = null;
function watch(el: HTMLElement) {
  io ??= new IntersectionObserver((entries) => {
    for (const e of entries) (e.target as HTMLElement).toggleAttribute("data-on", e.isIntersecting);
  });
  io.observe(el);
  return () => io?.unobserve(el);
}

export function Caret({ live = false, still = false, className = "" }: { live?: boolean; still?: boolean; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!live || !ref.current || typeof IntersectionObserver === "undefined") return;
    return watch(ref.current);
  }, [live]);
  const mode = still ? "kf-caret--still" : live ? "kf-caret--live" : "kf-caret--blink";
  return <span ref={ref} className={`kf-caret ${mode} ${className}`} aria-hidden="true" />;
}
