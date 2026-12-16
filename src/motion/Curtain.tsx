import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import KfLogo from "../components/KfLogo";
import { isLang } from "../lib/langs";
import { loadMotion, reducedMotion, type Motion } from "./gsap";
import styles from "./motion.module.css";

/** The current language prefix — the router's basename ("" for English). */
function currentBase(): string {
  const first = window.location.pathname.split("/").filter(Boolean)[0];
  return isLang(first) && first !== "en" ? `/${first}` : "";
}

/**
 * The router path a click on this link should go to, or null when the click
 * is not a plain same-site page change the curtain may take over.
 */
function routeOf(e: MouseEvent): string | null {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return null;
  const a = e.target instanceof Element ? e.target.closest("a") : null;
  if (!(a instanceof HTMLAnchorElement) || !a.hasAttribute("href")) return null;
  if (a.target && a.target !== "_self") return null;
  // Downloads, other-language links (a full load by design, see Nav), opt-outs.
  if (a.hasAttribute("download") || a.hasAttribute("hreflang") || a.hasAttribute("data-no-curtain")) return null;
  if (/(^|\s)external(\s|$)/.test(a.rel)) return null;

  const url = new URL(a.href, window.location.href);
  if (url.origin !== window.location.origin || !/^https?:$/.test(url.protocol)) return null;
  // Same page (a #hash on it, or the page itself): nothing to transition.
  if (url.pathname === window.location.pathname && url.search === window.location.search) return null;
  // Files and the sandboxed demo pages are not router routes.
  if (/\.[a-z0-9]{2,5}$/i.test(url.pathname) || /^\/(?:[a-z]{2}\/)?(demos|api)\//.test(url.pathname)) return null;

  const base = currentBase();
  let path = url.pathname;
  if (base) {
    if (path !== base && !path.startsWith(`${base}/`)) return null; // another language
    path = path.slice(base.length) || "/";
  } else if (isLang(path.split("/").filter(Boolean)[0])) {
    return null; // another language
  }
  return path + url.search + url.hash;
}

/**
 * The page transition: an Ink panel wipes up over the page, the kf_ mark
 * appears with its cursor blinking once, the route changes underneath, and
 * the panel lifts away. Plain navigation under reduced motion, and until
 * GSAP has loaded.
 *
 * Clicks are caught in the capture phase so a router <Link> sees the default
 * already prevented and leaves the navigation to the curtain (its own onClick,
 * e.g. the mobile menu's close, still runs). The decision is taken after the
 * event has finished dispatching: if any handler on the way called
 * preventDefault() itself, that handler owns the click and the curtain stays
 * out of it.
 */
export function Curtain() {
  const navigate = useNavigate();
  const navRef = useRef(navigate);
  const panelRef = useRef<HTMLDivElement>(null);
  const [motion, setMotion] = useState<Motion | null>(null);

  useEffect(() => {
    navRef.current = navigate;
  }, [navigate]);

  useEffect(() => {
    if (reducedMotion()) return;
    let dead = false;
    loadMotion().then((m) => {
      if (!dead) setMotion(m);
    });
    return () => {
      dead = true;
    };
  }, []);

  useEffect(() => {
    const panel = panelRef.current;
    if (!motion || !panel) return;
    const { gsap } = motion;
    const logo = panel.querySelector<SVGElement>(`.${styles.curtainLogo}`);
    const caret = panel.querySelector<SVGPathElement>('path[stroke^="url"]');
    let tl: ReturnType<typeof gsap.timeline> | null = null;
    let busy = false;
    let pending = 0;

    const reset = () => {
      gsap.set(panel, { visibility: "hidden", clipPath: "inset(100% 0% 0% 0%)" });
      busy = false;
    };

    const play = (to: string) => {
      busy = true;
      const touch = window.matchMedia("(hover: none)").matches;
      const d = touch ? { in: 0.35, hold: 0.08, out: 0.4 } : { in: 0.45, hold: 0.12, out: 0.5 };
      tl?.kill();
      tl = gsap
        .timeline({ onComplete: reset })
        .set(panel, { visibility: "visible", clipPath: "inset(100% 0% 0% 0%)" })
        .set(logo, { opacity: 0, y: 10 })
        .set(caret, { opacity: 1 })
        .to(panel, { clipPath: "inset(0% 0% 0% 0%)", duration: d.in, ease: "power4.inOut" }, 0)
        .to(logo, { opacity: 1, y: 0, duration: d.in * 0.55, ease: "power3.out" }, d.in * 0.4)
        // The "_" blinks once, like the logo's cursor.
        .to(caret, { opacity: 0, duration: 0.09, repeat: 1, yoyo: true, ease: "steps(1)" }, d.in * 0.7)
        .add(() => navRef.current(to), d.in)
        .to(logo, { opacity: 0, y: -10, duration: d.out * 0.45, ease: "power2.in" }, d.in + d.hold)
        .to(panel, { clipPath: "inset(0% 0% 100% 0%)", duration: d.out, ease: "power4.inOut" }, d.in + d.hold);
    };

    const onClick = (e: MouseEvent) => {
      if (busy) {
        // A second link click mid-transition: swallow it, one change at a time.
        if (e.target instanceof Element && e.target.closest("a[href]") && routeOf(e)) e.preventDefault();
        return;
      }
      const to = routeOf(e);
      if (!to) return;
      e.preventDefault();
      // Record whether anyone else on the way also prevents the default.
      let claimed = false;
      Object.defineProperty(e, "preventDefault", {
        configurable: true,
        value: () => {
          claimed = true;
        },
      });
      window.clearTimeout(pending);
      pending = window.setTimeout(() => {
        if (!claimed && !busy) play(to);
      }, 0);
    };

    document.addEventListener("click", onClick, true);
    return () => {
      document.removeEventListener("click", onClick, true);
      window.clearTimeout(pending);
      tl?.kill();
      reset();
    };
  }, [motion]);

  if (!motion) return null;
  return (
    <div ref={panelRef} className={styles.curtain} aria-hidden="true">
      <KfLogo className={styles.curtainLogo} variant="lockup" height={40} />
    </div>
  );
}
