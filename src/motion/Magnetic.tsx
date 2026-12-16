import { useEffect } from "react";
import { loadMotion, reducedMotion, type Motion } from "./gsap";
import { FINE_POINTER } from "./Cursor";

const MAGNETIC = ".btn-primary, .btn-outline, [data-magnetic]";
/** How far outside its box an element keeps following the pointer. */
const REACH = 20;
/** The most an element moves toward the pointer, in px. */
const PULL = 8;

type Pos = { x: number; y: number };
type Active = { el: HTMLElement; pos: Pos; xTo: (v: number) => void; yTo: (v: number) => void };

function disabled(el: HTMLElement): boolean {
  return el.matches(":disabled, [aria-disabled='true']");
}

/**
 * Buttons lean up to 8px toward a nearby mouse and spring back when it leaves.
 *
 * The offset goes on the CSS `translate` property, not `transform`, so it
 * adds to the buttons' own hover lift (`transform: translateY(-2px)`) instead
 * of replacing it. One delegated listener covers buttons rendered later.
 */
function attach({ gsap }: Motion): () => void {
  const positions = new Map<HTMLElement, Pos>();
  let active: Active | null = null;
  let last: PointerEvent | null = null;
  let raf = 0;

  const paint = (el: HTMLElement, pos: Pos) => () => {
    el.style.translate = pos.x || pos.y ? `${pos.x.toFixed(2)}px ${pos.y.toFixed(2)}px` : "";
  };

  const activate = (el: HTMLElement): Active => {
    let pos = positions.get(el);
    if (!pos) {
      pos = { x: 0, y: 0 };
      positions.set(el, pos);
    }
    gsap.killTweensOf(pos);
    const onUpdate = paint(el, pos);
    return {
      el,
      pos,
      xTo: gsap.quickTo(pos, "x", { duration: 0.35, ease: "power3", onUpdate }),
      yTo: gsap.quickTo(pos, "y", { duration: 0.35, ease: "power3", onUpdate }),
    };
  };

  const release = (a: Active) => {
    const { el, pos } = a;
    gsap.to(pos, {
      x: 0,
      y: 0,
      duration: 0.9,
      ease: "elastic.out(1,0.4)",
      overwrite: true,
      onUpdate: paint(el, pos),
      onComplete: () => {
        el.style.translate = "";
        positions.delete(el);
      },
    });
  };

  /** The element's resting box (without the offset it already has). */
  const box = (a: Active) => {
    const r = a.el.getBoundingClientRect();
    const left = r.left - a.pos.x;
    const top = r.top - a.pos.y;
    return { left, top, width: r.width, height: r.height };
  };

  const tick = () => {
    raf = 0;
    const e = last;
    if (!e) return;
    const target = e.target instanceof Element ? e.target : null;
    const hit = target?.closest<HTMLElement>(MAGNETIC) ?? null;

    if (hit && hit !== active?.el && !disabled(hit)) {
      if (active) release(active);
      active = activate(hit);
    }
    if (!active) return;

    const b = box(active);
    const inside =
      e.clientX >= b.left - REACH &&
      e.clientX <= b.left + b.width + REACH &&
      e.clientY >= b.top - REACH &&
      e.clientY <= b.top + b.height + REACH;
    if (!inside || disabled(active.el) || !active.el.isConnected) {
      release(active);
      active = null;
      return;
    }
    const clamp = (v: number) => Math.max(-1, Math.min(1, v));
    const dx = clamp((e.clientX - (b.left + b.width / 2)) / (b.width / 2 + REACH));
    const dy = clamp((e.clientY - (b.top + b.height / 2)) / (b.height / 2 + REACH));
    active.xTo(dx * PULL);
    active.yTo(dy * PULL);
  };

  const onMove = (e: PointerEvent) => {
    if (e.pointerType !== "mouse") return;
    last = e;
    raf ||= requestAnimationFrame(tick);
  };

  const onLeave = (e: MouseEvent) => {
    if (e.relatedTarget || !active) return;
    release(active);
    active = null;
  };

  document.addEventListener("pointermove", onMove, { passive: true });
  document.addEventListener("mouseout", onLeave);
  return () => {
    document.removeEventListener("pointermove", onMove);
    document.removeEventListener("mouseout", onLeave);
    cancelAnimationFrame(raf);
    for (const [el, pos] of positions) {
      gsap.killTweensOf(pos);
      el.style.translate = "";
    }
    positions.clear();
    active = null;
  };
}

/** Mounts the magnetic-button behaviour once for the whole site (desktop only). */
export function Magnetic() {
  useEffect(() => {
    if (reducedMotion() || !window.matchMedia(FINE_POINTER).matches) return;
    let dead = false;
    let detach: (() => void) | undefined;
    loadMotion().then((m) => {
      if (!dead) detach = attach(m);
    });
    return () => {
      dead = true;
      detach?.();
    };
  }, []);
  return null;
}
