import { useEffect } from "react";
import { loadMotion, reducedMotion } from "./gsap";
import styles from "./motion.module.css";

/**
 * Touch screens get no hover, so a tap on a link or button answers with a
 * soft gradient ripple under the finger instead.
 */
export function TapRipple() {
  useEffect(() => {
    if (reducedMotion() || !window.matchMedia("(hover: none)").matches) return;
    let dead = false;
    let detach: (() => void) | undefined;
    loadMotion().then(({ gsap }) => {
      if (dead) return;
      const live = new Set<HTMLElement>();
      const onDown = (e: PointerEvent) => {
        if (e.pointerType === "mouse") return;
        if (!(e.target instanceof Element) || !e.target.closest("a, button")) return;
        const dot = document.createElement("span");
        dot.className = styles.ripple;
        dot.setAttribute("aria-hidden", "true");
        dot.style.left = `${e.clientX}px`;
        dot.style.top = `${e.clientY}px`;
        document.body.appendChild(dot);
        live.add(dot);
        gsap.fromTo(
          dot,
          { scale: 0.2, opacity: 0.55 },
          {
            scale: 1.4,
            opacity: 0,
            duration: 0.6,
            ease: "power2.out",
            onComplete: () => {
              dot.remove();
              live.delete(dot);
            },
          },
        );
      };
      document.addEventListener("pointerdown", onDown, { passive: true });
      detach = () => {
        document.removeEventListener("pointerdown", onDown);
        for (const dot of live) {
          gsap.killTweensOf(dot);
          dot.remove();
        }
        live.clear();
      };
    });
    return () => {
      dead = true;
      detach?.();
    };
  }, []);
  return null;
}
