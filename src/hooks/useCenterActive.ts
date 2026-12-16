import { useEffect, useRef } from "react";

/**
 * Touch stand-in for hover. On a phone there is no pointer to rest on a row,
 * so the row crossing the middle of the screen becomes the active one: its
 * `data-active` attribute is set, and the CSS that `:hover` uses on desktop
 * also keys off `[data-active]`.
 *
 * One IntersectionObserver per list with a thin band in the middle of the
 * viewport (rootMargin -45% top and bottom). Lenis fires no scroll events, so
 * an observer is the only reliable way to follow the scroll here anyway.
 * Only runs where hover is not available.
 */
export function useCenterActive<T extends HTMLElement = HTMLElement>(selector: string) {
  const ref = useRef<T | null>(null);
  useEffect(() => {
    const root = ref.current;
    if (!root || typeof IntersectionObserver === "undefined") return;
    if (window.matchMedia("(hover: hover)").matches) return;
    const items = Array.from(root.querySelectorAll<HTMLElement>(selector));
    if (!items.length) return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          for (const it of items) it.toggleAttribute("data-active", it === e.target);
        }
      },
      { rootMargin: "-45% 0px -45% 0px" },
    );
    items.forEach((it) => observer.observe(it));
    return () => observer.disconnect();
  }, [selector]);
  return ref;
}
