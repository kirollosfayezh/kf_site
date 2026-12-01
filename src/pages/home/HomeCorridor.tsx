import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import c from "./HomeCorridor.module.css";

/**
 * Our delivered projects' real screens, flying past the viewer in two rows
 * angled towards the centre, behind the "Selected work" heading.
 *
 * Adapted from the "Endless" corridor (21st.dev), with three changes:
 *
 * - **No GSAP.** The motion is one CSS keyframe per plane, offset by a negative
 *   delay. GSAP (and three.js) were uninstalled on 4 Nov 2026 with the intro
 *   the owner found laggy; this adds no script to download and runs on the
 *   compositor.
 * - **Our own screenshots**, 640px copies in public/hero/ (9–36 kB each),
 *   instead of the demo's stock pictures.
 * - **Costs nothing until it is near.** The images are only requested once the
 *   band is within 600px of the screen (until then the browser skips the
 *   band entirely: `content-visibility: auto`, and the planes have no
 *   animation), the planes are paused while it is off-screen, a phone gets 6 planes instead of 12, and with "reduce motion"
 *   the planes hold still. The prerendered HTML carries no images at all, so
 *   the band cannot become the page's LCP or shift its layout (fixed height).
 *
 * Purely decorative: the planes are `aria-hidden` and have empty `alt`. The
 * heading and the "View all projects" link passed in as `children` sit on top
 * as ordinary, crawlable content.
 */

type Shot = { src: string; shape: "wide" | "tall" };

/** Alternating wide (desktop) and tall (phone) screens, so each side mixes both. */
const SHOTS: Shot[] = [
  { src: "/hero/solana-red-sea-640.webp", shape: "wide" },
  { src: "/hero/gentrack-mobile-360.webp", shape: "tall" },
  { src: "/hero/egypt-eta-640.webp", shape: "wide" },
  { src: "/hero/alkhameesi-mobile-360.webp", shape: "tall" },
  { src: "/hero/gentrack-640.webp", shape: "wide" },
  { src: "/hero/horus-desktop-640.webp", shape: "wide" },
  { src: "/hero/alkhameesi-640.webp", shape: "wide" },
  { src: "/hero/solana-red-sea-mobile-360.webp", shape: "tall" },
  { src: "/hero/smart-balance-640.webp", shape: "wide" },
  { src: "/hero/eltayib-mobile-360.webp", shape: "tall" },
  { src: "/hero/eltayib-desktop-640.webp", shape: "wide" },
  { src: "/hero/random-audit-640.webp", shape: "wide" },
];

/** One trip from far to past the viewer, in seconds. */
const DURATION = 18;
/** Planes kept on a phone: the first six, re-spaced over the same trip. */
const PHONE_PLANES = 6;

export function HomeCorridor({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  const [onScreen, setOnScreen] = useState(false);

  // An IntersectionObserver, not a scroll listener: Lenis scrolls the page
  // without firing native scroll events.
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const nearObs = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) {
          setNear(true);
          nearObs.disconnect();
        }
      },
      { rootMargin: "600px 0px" },
    );
    const seenObs = new IntersectionObserver(([e]) => setOnScreen(e.isIntersecting), { threshold: 0 });
    nearObs.observe(el);
    seenObs.observe(el);
    return () => {
      nearObs.disconnect();
      seenObs.disconnect();
    };
  }, []);

  return (
    <div ref={ref} className={c.band} data-near={near ? "" : undefined} data-run={onScreen && near ? "" : undefined}>
      <div className={c.scene} aria-hidden="true">
        <div className={c.world}>
          {SHOTS.map((shot, i) => (
            <div
              key={shot.src}
              className={`${c.plane} ${shot.shape === "tall" ? c.tall : c.wide}`}
              style={
                {
                  "--side": i % 2 === 0 ? -1 : 1,
                  "--delay": `${(-(i / SHOTS.length) * DURATION).toFixed(2)}s`,
                  "--delay-phone": i < PHONE_PLANES ? `${(-(i / PHONE_PLANES) * DURATION).toFixed(2)}s` : "0s",
                  "--duration": `${DURATION}s`,
                } as CSSProperties
              }
            >
              {near && <img src={shot.src} alt="" loading="lazy" decoding="async" draggable={false} />}
            </div>
          ))}
        </div>
      </div>
      <div className={c.content}>{children}</div>
    </div>
  );
}
