import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Link } from "react-router-dom";
import c from "./IndustryHelix.module.css";

/**
 * The home page's industries (Restaurants, Real Estate, …) as cards on a
 * ribbon wound round a helix, turning slowly; once the ribbon reaches the
 * middle of the screen it untwists and the cards land as an ordinary grid
 * the visitor can read and tap. Scrolling back up winds them up again.
 *
 * - **No JS animation loop.** One CSS rotation spins the helix on the
 *   compositor. Unrolling is CSS transitions: every card's transform has the
 *   same list of functions in both states, so the browser interpolates each
 *   one. One IntersectionObserver decides open or closed (Lenis fires no
 *   scroll events), so a mouse wheel and a finger behave the same.
 * - **Each industry appears twice on the ribbon** so it is long enough to
 *   read as a helix; the second copy is decorative (`aria-hidden`, no link)
 *   and fades into its twin's place in the grid.
 * - **The text is the real content.** Titles, descriptions and links are in
 *   the prerendered HTML as a list, as before; the box has a fixed height per
 *   breakpoint, so nothing moves when the script sizes the cards (CLS).
 * - Keyboard focus opens the grid; "reduce motion" shows the grid straight
 *   away, without the spin.
 */

export type Industry = { key: string; title: string; desc: string };

/** Cards per turn of the helix. */
const PER_TURN = 6;
/** One full turn, in seconds; must match the helixSpin animation. */
const SPIN_S = 44;
/** Longest unroll transition (1s + stagger), in ms. */
const SETTLE_MS = 1350;
/** Must match the CSS: three columns at these widths, two otherwise. */
const THREE_COLS = "(min-width: 1101px), (min-width: 640px) and (max-width: 960px)";

/** The rotateY angle, in degrees, that a computed transform holds. */
function rotateYOf(el: Element): number {
  const t = getComputedStyle(el).transform;
  if (!t || t === "none") return 0;
  const m = new DOMMatrix(t);
  return (Math.atan2(-m.m13, m.m11) * 180) / Math.PI;
}

export function IndustryHelix({ items }: { items: Industry[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const spinRef = useRef<HTMLUListElement>(null);
  const midRef = useRef<HTMLSpanElement>(null);
  const cardRefs = useRef<(HTMLElement | null)[]>([]);
  const [near, setNear] = useState(false);
  const [onScreen, setOnScreen] = useState(false);
  const [scrolledTo, setScrolledTo] = useState(false);
  const [focused, setFocused] = useState(false);
  const [still, setStill] = useState(false);
  const open = scrolledTo || focused || still;

  // Each industry twice: the ribbon needs ~10 cards to read as a helix. The
  // decorative second copies are only added once the section is near, so the
  // first load hydrates five cards, not ten.
  const n = items.length;
  const ribbon = near ? [...items, ...items] : items;
  const total = 2 * n;

  // IntersectionObservers, not a scroll listener: Lenis scrolls the page
  // without firing native scroll events.
  useEffect(() => {
    const el = ref.current;
    const midPoint = midRef.current;
    if (!el || !midPoint) return;
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    setStill(!!reduce?.matches);
    if (typeof IntersectionObserver === "undefined") {
      setNear(true);
      setScrolledTo(true);
      return;
    }
    const nearBy = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) {
          setNear(true);
          nearBy.disconnect();
        }
      },
      { rootMargin: "600px 0px" },
    );
    const seen = new IntersectionObserver(([e]) => setOnScreen(e.isIntersecting));
    // Open once the middle of the ribbon has risen past the middle of the
    // screen (and stay open above it), so it is seen turning first on every
    // screen size; wound up again when scrolled back below that line.
    const mid = new IntersectionObserver(([e]) => setScrolledTo(e.isIntersecting || e.boundingClientRect.bottom < 0), {
      rootMargin: "0px 0px -45% 0px",
    });
    nearBy.observe(el);
    seen.observe(el);
    mid.observe(midPoint);
    return () => {
      nearBy.disconnect();
      seen.disconnect();
      mid.disconnect();
    };
  }, []);

  // Card size, helix geometry and grid slots, from the stage's size.
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const three = window.matchMedia(THREE_COLS);
    const place = () => {
      const W = el.clientWidth;
      const H = el.clientHeight;
      if (!W || !H) return;
      const cols = three.matches ? 3 : 2;
      const rows = Math.ceil(n / cols);
      const gap = cols === 3 ? 14 : 10;
      const w = (W - (cols - 1) * gap) / cols;
      const h = (H - (rows - 1) * gap) / rows;
      // Six cards a turn: the radius that makes neighbours meet, the rise
      // per card, and the skew that joins their edges into one ribbon.
      const radius = w / (2 * Math.sin(Math.PI / PER_TURN));
      const rise = (h * 1.3) / PER_TURN;
      const skew = (Math.atan2(rise, w) * 180) / Math.PI;
      const span = (total - 1) * rise + h;
      const k = Math.min(0.92, (H * 0.9) / (span + 40), (W * 0.92) / (2 * radius + w * 0.6));
      const rtl = getComputedStyle(el).direction === "rtl";
      const set = (name: string, v: string) => el.style.setProperty(name, v);
      set("--w", `${w.toFixed(1)}px`);
      set("--h", `${h.toFixed(1)}px`);
      set("--radius", `${radius.toFixed(1)}px`);
      set("--rise", `${rise.toFixed(1)}px`);
      set("--skew", `${skew.toFixed(2)}deg`);
      set("--k", k.toFixed(3));
      cardRefs.current.forEach((card, i) => {
        if (!card) return;
        const slot = i % n;
        const row = Math.floor(slot / cols);
        const inRow = Math.min(cols, n - row * cols);
        let col = slot % cols;
        if (rtl) col = inRow - 1 - col;
        const x = (col - (inRow - 1) / 2) * (w + gap);
        const y = (row - (rows - 1) / 2) * (h + gap);
        card.style.setProperty("--gx", `${x.toFixed(1)}px`);
        card.style.setProperty("--gy", `${y.toFixed(1)}px`);
      });
    };
    const ro = new ResizeObserver(place);
    ro.observe(el);
    three.addEventListener?.("change", place);
    place();
    return () => {
      ro.disconnect();
      three.removeEventListener?.("change", place);
    };
  }, [n, total, near]);

  // Open: freeze the spin where it is, then let every card turn the shortest
  // way to face front while the helix untwists. Close: the reverse, then
  // resume the spin from the very angle it stopped at.
  useEffect(() => {
    const el = ref.current;
    const spin = spinRef.current;
    if (!el || !spin) return;
    if (open) {
      let at = el.dataset.freeze !== undefined ? parseFloat(el.style.getPropertyValue("--spin-at")) || 0 : rotateYOf(spin);
      if (at > 0) at -= 360;
      el.style.setProperty("--spin-at", `${at.toFixed(2)}deg`);
      cardRefs.current.forEach((card, i) => {
        const a = (i * 360) / PER_TURN;
        card?.style.setProperty("--a-open", `${Math.round((a + at) / 360) * 360}deg`);
      });
      el.dataset.freeze = "";
      void el.offsetWidth; // commit the frozen angle before transitioning away from it
      el.dataset.open = "";
      return;
    }
    if (el.dataset.open === undefined) return;
    delete el.dataset.open;
    const at = parseFloat(el.style.getPropertyValue("--spin-at")) || 0;
    const t = window.setTimeout(() => {
      // Pick the spin up where it froze: a negative delay seeks the animation.
      spin.style.animationDelay = `${((at / 360) * SPIN_S).toFixed(2)}s`;
      delete el.dataset.freeze;
    }, SETTLE_MS);
    return () => window.clearTimeout(t);
  }, [open]);

  return (
    <div
      ref={ref}
      className={c.stage}
      data-near={near ? "" : undefined}
      data-run={near && onScreen ? "" : undefined}
      onFocus={() => setFocused(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setFocused(false);
      }}
    >
      <span ref={midRef} className={c.mid} aria-hidden="true" />
      <div className={c.view}>
        <div className={c.fit}>
          <div className={c.tilt}>
            <ul ref={spinRef} className={c.spin}>
              {ribbon.map((item, i) => {
                const twin = i >= n;
                const style = {
                  "--a": `${((i * 360) / PER_TURN).toFixed(3)}deg`,
                  // Centred on the full ribbon's middle: positive i rises.
                  "--i": i - (total - 1) / 2,
                  "--d": `${(i % n) * 60}ms`,
                } as CSSProperties;
                const front = (
                  <span className={c.face}>
                    <span className={c.num}>{String((i % n) + 1).padStart(2, "0")}</span>
                    <b className={c.title}>{item.title}</b>
                    <span className={c.desc}>{item.desc}</span>
                    <span className={`kf-arrow ${c.arrow}`} aria-hidden="true">&rarr;</span>
                  </span>
                );
                const back = (
                  <span className={`${c.face} ${c.back}`} aria-hidden="true">
                    <b className={c.title}>{item.title}</b>
                  </span>
                );
                return (
                  <li
                    key={`${item.key}-${twin ? 2 : 1}`}
                    className={`${c.slot} ${twin ? c.twin : ""}`}
                    aria-hidden={twin ? "true" : undefined}
                  >
                    {twin ? (
                      <span
                        ref={(node) => {
                          cardRefs.current[i] = node;
                        }}
                        className={c.card}
                        style={style}
                      >
                        {front}
                        {back}
                      </span>
                    ) : (
                      <Link
                        ref={(node) => {
                          cardRefs.current[i] = node;
                        }}
                        to="/solutions"
                        className={c.card}
                        style={style}
                        data-track="home.industries.card"
                      >
                        {front}
                        {back}
                      </Link>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
