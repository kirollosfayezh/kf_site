import { useEffect, useRef, useState } from "react";
import { useI18n } from "../lib/i18n";
import { loadMotion, reducedMotion, type Motion } from "./gsap";
import styles from "./motion.module.css";

/** A real mouse with hover: the only place a pointer-following cursor makes sense. */
export const FINE_POINTER = "(hover: hover) and (pointer: fine)";

const INTERACTIVE = "a, button, [role=button]";
const FIELDS = "input, textarea, select, [contenteditable=''], [contenteditable='true']";

/** The short label for a hovered control, untranslated ("" = just the ring). */
function labelFor(target: Element, hit: Element): string {
  const custom = target.closest("[data-cursor]");
  if (custom) return custom.getAttribute("data-cursor") ?? "";
  if (hit instanceof HTMLAnchorElement && hit.href && /^https?:$/.test(hit.protocol)) {
    const otherPage = hit.origin !== window.location.origin || hit.pathname !== window.location.pathname;
    if (otherPage) return "Open";
  }
  return "";
}

/**
 * The logo's gradient "_" as a cursor companion (desktop only). It trails the
 * native arrow — which stays visible — and grows into a small label chip over
 * links, or a ring over other controls. Fields hide it.
 */
export function Cursor() {
  const { t } = useI18n();
  const tRef = useRef(t);
  const rootRef = useRef<HTMLDivElement>(null);
  const labelRef = useRef<HTMLSpanElement>(null);
  const [motion, setMotion] = useState<Motion | null>(null);

  useEffect(() => {
    tRef.current = t;
  }, [t]);

  useEffect(() => {
    if (reducedMotion() || !window.matchMedia(FINE_POINTER).matches) return;
    let dead = false;
    loadMotion().then((m) => {
      if (!dead) setMotion(m);
    });
    return () => {
      dead = true;
    };
  }, []);

  useEffect(() => {
    const root = rootRef.current;
    const label = labelRef.current;
    if (!motion || !root || !label) return;
    const { gsap } = motion;

    const xTo = gsap.quickTo(root, "x", { duration: 0.35, ease: "power3" });
    const yTo = gsap.quickTo(root, "y", { duration: 0.35, ease: "power3" });
    let placed = false;
    let lastTarget: Element | null = null;

    const setState = (state: "idle" | "ring" | "label", text = "") => {
      if (root.dataset.state !== state) root.dataset.state = state;
      if (state === "label" && label.textContent !== text) label.textContent = text;
    };

    const show = (on: boolean) => {
      const v = on ? "false" : "true";
      if (root.dataset.hidden !== v) root.dataset.hidden = v;
    };

    const read = (target: Element) => {
      lastTarget = target;
      if (target.closest(FIELDS)) {
        show(false);
        setState("idle");
        return;
      }
      show(placed);
      const hit = target.closest(INTERACTIVE);
      if (!hit) return setState("idle");
      const key = labelFor(target, hit);
      if (key) setState("label", tRef.current(key));
      else setState("ring");
    };

    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      if (!placed) {
        placed = true;
        xTo(e.clientX, e.clientX);
        yTo(e.clientY, e.clientY);
      } else {
        xTo(e.clientX);
        yTo(e.clientY);
      }
      const target = e.target instanceof Element ? e.target : null;
      if (target && target !== lastTarget) read(target);
      else if (target && !target.closest(FIELDS)) show(true);
    };

    const onOver = (e: PointerEvent) => {
      if (e.pointerType === "mouse" && e.target instanceof Element) read(e.target);
    };

    const onOut = (e: MouseEvent) => {
      if (!e.relatedTarget) show(false);
    };
    const onBlur = () => show(false);
    // A route change can swap the element under a still pointer.
    const onClick = () => {
      lastTarget = null;
    };

    document.addEventListener("pointermove", onMove, { passive: true });
    document.addEventListener("pointerover", onOver, { passive: true });
    document.addEventListener("mouseout", onOut);
    document.addEventListener("click", onClick, true);
    window.addEventListener("blur", onBlur);
    return () => {
      document.removeEventListener("pointermove", onMove);
      document.removeEventListener("pointerover", onOver);
      document.removeEventListener("mouseout", onOut);
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("blur", onBlur);
      gsap.killTweensOf(root);
    };
  }, [motion]);

  if (!motion) return null;
  return (
    <div ref={rootRef} className={styles.cursor} aria-hidden="true" data-state="idle" data-hidden="true">
      <span className={styles.pill} />
      <span className={styles.ring} />
      <span className={styles.chip}>
        <span ref={labelRef} />
      </span>
    </div>
  );
}
