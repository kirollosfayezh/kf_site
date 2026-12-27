import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import { useI18n } from "../../lib/i18n";
import { useWhatsAppLink } from "../../hooks/useWhatsAppLink";
import { SITE_ORIGIN } from "../../lib/seo";
import { SocialIcon } from "../../components/SocialIcon";
import { compactCount, getServerSnapshot, getSnapshot, refreshCounts, setLiked, subscribe } from "../../services/reel-likes";
import { clock, posterUrl, prefersLessData, thumbUrl, type Reel } from "./data";
import { isSoundOff, loadReel, loadedSlug, playVideo, releaseVideo, setSoundOff, sharedVideo } from "./player";
import { reelUrl } from "./share";
import { ShareSheet } from "./ShareSheet";
import v from "./ReelViewer.module.css";

/* ------------------------------------------------------------------ icons */

const I = {
  close: <path d="M6 6l12 12M18 6L6 18" />,
  up: <path d="M6 15l6-6 6 6" />,
  down: <path d="M6 9l6 6 6-6" />,
  // Send: a paper plane, as the reels apps draw it.
  share: <path d="M22 3L10.5 13M22 3l-7.6 18.4-3.9-8.4L2 9.6 22 3z" />,
  note: <path d="M9 18V6l11-2v12M9 18a3 3 0 11-6 0 3 3 0 016 0zM20 16a3 3 0 11-6 0 3 3 0 016 0z" />,
  sound: <path d="M4 9v6h4l5 4V5L8 9H4zM16.5 8.5a5 5 0 010 7M19 6a8.5 8.5 0 010 12" />,
  muted: <path d="M4 9v6h4l5 4V5L8 9H4zM17 9.5l5 5M22 9.5l-5 5" />,
  grid: <path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z" />,
  // A browser window with a cursor: "open the site and try it".
  demo: (
    <>
      <rect x="3" y="4" width="18" height="14" rx="2.5" />
      <path d="M3 8.5h18M11 11.5l5 2.2-2.2.8-.8 2.2z" />
    </>
  ),
  contact: <path d="M21 12a8 8 0 01-11.6 7.1L4 20l1-4.6A8 8 0 1121 12zM9 11h6M9 14h4" />,
};

const HEART = "M12 20.6s-7.6-4.5-9.3-9.4C1.5 7.7 3.6 4.4 7 4.4c2 0 3.6 1 5 2.9 1.4-1.9 3-2.9 5-2.9 3.4 0 5.5 3.3 4.3 6.8-1.7 4.9-9.3 9.4-9.3 9.4z";

function Heart({ on, size = 24 }: { on: boolean; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill={on ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true">
      <path d={HEART} />
    </svg>
  );
}

/** How close together two taps on the video count as a double tap. */
const DOUBLE_TAP_MS = 300;

function Icon({ d, size = 22 }: { d: ReactNode; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {d}
    </svg>
  );
}

/* ----------------------------------------------------------------- viewer */

type Status = "idle" | "loading" | "playing" | "paused" | "error";

interface Props {
  reels: Reel[];
  slug: string;
  /** The reel on screen changed (a swipe, a key, a button). */
  onChange: (slug: string) => void;
  /** Leave the reels. */
  onClose: () => void;
  /** Show every reel as a grid instead. */
  onBrowse: () => void;
  /** The viewer is on screen (whatever stood in for it can go). */
  onReady?: () => void;
  /** The account these reels are posted on; "Follow" opens it. */
  profile?: string;
}

/** `https://www.instagram.com/kf__techsolutions/` → `kf__techsolutions`. */
const handleOf = (url: string) => url.replace(/[?#].*$/, "").replace(/\/+$/, "").split("/").pop()?.replace(/^@/, "") ?? "";

export function ReelViewer({ reels, slug, onChange, onClose, onBrowse, onReady, profile }: Props) {
  const { t, dir } = useI18n();
  const rtl = dir === "rtl";
  const first = Math.max(0, reels.findIndex((r) => r.slug === slug));
  const [index, setIndex] = useState(first);
  const reel = reels[index] ?? reels[0];
  // Opened by a tap, the video is already playing; opened from a link it is not.
  const [status, setStatus] = useState<Status>(() => (loadedSlug() === reel.slug ? "loading" : "idle"));
  const [muted, setMuted] = useState(isSoundOff);
  const [sharing, setSharing] = useState(false);
  /** On a phone the caption is one line until it is tapped. */
  const [capOpen, setCapOpen] = useState(false);
  /** Where the last double tap landed, for the heart that pops there. */
  const [burst, setBurst] = useState<{ x: number; y: number; n: number } | null>(null);
  const likes = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const liked = likes.liked.has(reel.slug);
  const likeCount = likes.counts[reel.slug] ?? 0;

  const rootRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const slots = useRef<(HTMLDivElement | null)[]>([]);
  const lineRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const lastTap = useRef(0);
  const pauseSoon = useRef(0);
  /** Once the visitor has played one reel, the next ones start by themselves. */
  const started = useRef(status !== "idle");
  const live = useRef({ index, reel });
  live.current = { index, reel };

  const waLink = useWhatsAppLink(t(reel.title));

  /* The page behind: no scroll, no focus. */
  useEffect(() => {
    const root = document.documentElement;
    const prev = root.style.overflow;
    root.style.overflow = "hidden";
    const before = document.activeElement as HTMLElement | null;
    closeRef.current?.focus({ preventScroll: true });
    onReady?.();
    return () => {
      root.style.overflow = prev;
      before?.focus?.({ preventScroll: true });
      releaseVideo();
    };
  }, []);

  /* Every reel's like total, in one request, the first time a reel is opened. */
  useEffect(() => {
    void refreshCounts();
  }, []);

  /* Start on the reel that was asked for, before the first paint. */
  useLayoutEffect(() => {
    const track = trackRef.current;
    if (track) track.scrollTop = first * track.clientHeight;
    // Only on mount: afterwards the track's own scroll position is the truth.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* Which slide is on screen. */
  useEffect(() => {
    const track = trackRef.current;
    if (!track || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          const i = Number((e.target as HTMLElement).dataset.i);
          if (!Number.isNaN(i)) setIndex(i);
        }
      },
      { root: track, threshold: 0.6 },
    );
    track.querySelectorAll<HTMLElement>("[data-i]").forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [reels]);

  /* The address follows the reel, so a copied link opens the same one. */
  useEffect(() => {
    if (reel.slug !== slug) onChange(reel.slug);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reel.slug]);

  /* Hand the video to the slide on screen. */
  useEffect(() => {
    const el = sharedVideo();
    el.className = v.video;
    const slot = slots.current[index];
    if (!slot) return;
    if (el.dataset.slug === reel.slug) {
      slot.appendChild(el);
      return;
    }
    // Moving on. The reel that was playing stops now, and so does its download.
    el.pause();
    setStatus("idle");
    setCapOpen(false);
    if (!started.current || prefersLessData()) {
      if (el.dataset.slug) releaseVideo();
      return;
    }
    // …and the next starts once the swipe has settled, so flicking past five
    // reels does not start five downloads.
    const id = window.setTimeout(() => {
      loadReel(el, reel);
      slot.appendChild(el);
      setStatus("loading");
      void playVideo(el).then((ok) => {
        if (!ok && live.current.reel.slug === reel.slug) setStatus("idle");
      });
    }, 280);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index]);

  /* What the video is doing. */
  useEffect(() => {
    const el = sharedVideo();
    const mine = () => el.dataset.slug === live.current.reel.slug;
    const onPlaying = () => {
      if (!mine()) return;
      el.setAttribute("data-on", "");
      setStatus("playing");
    };
    const onWaiting = () => mine() && !el.paused && setStatus("loading");
    const onPause = () => mine() && setStatus("paused");
    const onError = () => mine() && el.getAttribute("src") && setStatus("error");
    const onVolume = () => setMuted(el.muted);
    el.addEventListener("playing", onPlaying);
    el.addEventListener("waiting", onWaiting);
    el.addEventListener("pause", onPause);
    el.addEventListener("error", onError);
    el.addEventListener("volumechange", onVolume);
    // Already playing by the time the viewer mounted (the tap started it).
    if (mine() && !el.paused && el.readyState >= 3) onPlaying();
    setMuted(el.muted || isSoundOff());
    const onHide = () => document.hidden && !el.paused && el.pause();
    document.addEventListener("visibilitychange", onHide);
    return () => {
      el.removeEventListener("playing", onPlaying);
      el.removeEventListener("waiting", onWaiting);
      el.removeEventListener("pause", onPause);
      el.removeEventListener("error", onError);
      el.removeEventListener("volumechange", onVolume);
      document.removeEventListener("visibilitychange", onHide);
    };
  }, []);

  /* The live line: how far through the reel, drawn every frame while it plays. */
  useEffect(() => {
    const line = lineRef.current;
    if (!line) return;
    const el = sharedVideo();
    const draw = () => {
      const p = el.dataset.slug === live.current.reel.slug && el.duration ? el.currentTime / el.duration : 0;
      line.style.setProperty("--p", p.toFixed(4));
    };
    draw();
    if (status !== "playing") return;
    let raf = requestAnimationFrame(function tick() {
      draw();
      raf = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(raf);
  }, [status, index]);

  const playNow = useCallback(() => {
    const el = sharedVideo();
    const { index: i, reel: r } = live.current;
    started.current = true;
    loadReel(el, r);
    el.className = v.video;
    slots.current[i]?.appendChild(el);
    setStatus("loading");
    void playVideo(el).then((ok) => {
      if (!ok) setStatus("idle");
    });
  }, []);

  const toggle = useCallback(() => {
    const el = sharedVideo();
    if (el.dataset.slug !== live.current.reel.slug || el.error) playNow();
    else if (el.paused) void playVideo(el);
    else el.pause();
  }, [playNow]);

  const toggleSound = useCallback(() => {
    const off = !sharedVideo().muted;
    setSoundOff(off);
    setMuted(off);
  }, []);

  const go = useCallback(
    (step: number) => {
      const track = trackRef.current;
      if (!track) return;
      const next = Math.min(reels.length - 1, Math.max(0, live.current.index + step));
      const calm = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
      track.scrollTo({ top: next * track.clientHeight, behavior: calm ? "auto" : "smooth" });
    },
    [reels.length],
  );

  const seekBy = useCallback((seconds: number) => {
    const el = sharedVideo();
    if (el.dataset.slug !== live.current.reel.slug || !el.duration) return;
    el.currentTime = Math.min(el.duration - 0.1, Math.max(0, el.currentTime + seconds));
  }, []);

  const seekTo = (e: ReactPointerEvent<HTMLDivElement>) => {
    const el = sharedVideo();
    if (el.dataset.slug !== reel.slug || !el.duration) return;
    const box = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - box.left) / box.width;
    el.currentTime = Math.min(0.999, Math.max(0, rtl ? 1 - x : x)) * el.duration;
  };

  /* A tap on the video plays or pauses; two quick taps like it. Playing has
     to start inside the tap (phones allow sound only then), so only the pause
     waits to see whether a second tap is coming. */
  const onFrameTap = (e: ReactMouseEvent<HTMLDivElement>) => {
    const now = performance.now();
    if (now - lastTap.current < DOUBLE_TAP_MS) {
      lastTap.current = 0;
      window.clearTimeout(pauseSoon.current);
      setLiked(live.current.reel.slug, true);
      const box = (e.target as HTMLElement).closest(`.${v.frame}`)?.getBoundingClientRect();
      if (box) setBurst({ x: e.clientX - box.left, y: e.clientY - box.top, n: now });
      return;
    }
    lastTap.current = now;
    const el = sharedVideo();
    if (el.dataset.slug === live.current.reel.slug && !el.paused && !el.error) {
      pauseSoon.current = window.setTimeout(() => el.pause(), DOUBLE_TAP_MS);
    } else toggle();
  };

  useEffect(() => () => window.clearTimeout(pauseSoon.current), []);

  // A shared link always points at the real site, except while testing locally.
  const shareUrl = () =>
    reelUrl(/^(localhost|127\.|\[::1\])/.test(window.location.hostname) || !SITE_ORIGIN ? window.location.origin : SITE_ORIGIN, window.location.pathname, reel.slug);

  const onKey = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const typing = (e.target as HTMLElement).closest("a, button");
    switch (e.key) {
      case "Escape":
        if (sharing) setSharing(false);
        else onClose();
        break;
      case "l":
        setLiked(reel.slug);
        break;
      case "ArrowDown":
      case "PageDown":
      case "j":
        go(1);
        break;
      case "ArrowUp":
      case "PageUp":
      case "k":
        go(-1);
        break;
      case "ArrowRight":
        seekBy(rtl ? -5 : 5);
        break;
      case "ArrowLeft":
        seekBy(rtl ? 5 : -5);
        break;
      case "m":
        toggleSound();
        break;
      case " ":
        // Space on a focused button is that button's own press.
        if (typing) return;
        toggle();
        break;
      case "Tab": {
        // Keep focus inside the viewer.
        const scope = (sharing && rootRef.current?.querySelector<HTMLElement>("[data-share]")) || rootRef.current;
        const items = scope?.querySelectorAll<HTMLElement>("a[href], button:not([disabled]), input");
        if (!items?.length) return;
        const firstEl = items[0];
        const lastEl = items[items.length - 1];
        if (e.shiftKey && document.activeElement === firstEl) lastEl.focus();
        else if (!e.shiftKey && document.activeElement === lastEl) firstEl.focus();
        else return;
        break;
      }
      default:
        return;
    }
    e.preventDefault();
  };

  const busy = status === "loading";
  const label = status === "playing" ? t("Pause") : t("Play");

  const title = t(reel.title);
  const cta = reel.demo ? (reel.demo.startsWith("/demos/") ? "demo" : "demos") : "contact";
  const handle = (profile && handleOf(profile)) || "kftechsolutions";
  const soundLabel = muted ? t("Turn sound on") : t("Turn sound off");

  return createPortal(
    <div
      ref={rootRef}
      className={v.viewer}
      role="dialog"
      aria-modal="true"
      aria-label={t("Reels")}
      onKeyDown={onKey}
      // The feed scrolls natively; the page's smooth scroll must not take the wheel.
      data-lenis-prevent
    >
      <div
        ref={trackRef}
        className={v.track}
        onClick={(e) => {
          if ((e.target as HTMLElement).closest(`.${v.frame}`)) onFrameTap(e);
        }}
      >
        {reels.map((r, i) => {
          const near = Math.abs(i - index) <= 1;
          return (
            <section key={r.slug} className={v.slide} data-i={i} aria-hidden={i !== index}>
              <div
                className={v.frame}
                style={{ backgroundColor: r.bg, backgroundImage: near ? `url(${thumbUrl(r)})` : undefined }}
                data-cursor={i === index ? label : undefined}
              >
                {near && <img className={v.poster} src={posterUrl(r)} alt="" width={720} height={1280} decoding="async" />}
                <div
                  className={v.slot}
                  ref={(el) => {
                    slots.current[i] = el;
                  }}
                />
              </div>
            </section>
          );
        })}
      </div>

      {/* One set of controls, for the reel on screen. */}
      <div className={v.chrome} data-open={capOpen || undefined}>
        <div className={v.top}>
          <div className={v.topSide}>
            <button ref={closeRef} type="button" className={v.round} onClick={onClose} aria-label={t("Close")} data-cursor={t("Close")}>
              <Icon d={I.close} />
            </button>
            <span className={v.brand}>{t("Reels")}</span>
          </div>
          <div className={v.topSide}>
            <button type="button" className={`${v.round} ${v.onPhone}`} onClick={toggleSound} aria-label={soundLabel} aria-pressed={!muted}>
              <Icon d={muted ? I.muted : I.sound} />
            </button>
            <button type="button" className={v.round} onClick={onBrowse} aria-label={t("All reels")} title={t("All reels")} data-track="reels.viewer.all">
              <Icon d={I.grid} size={20} />
            </button>
          </div>
        </div>

        <div className={v.stage}>
          {status !== "playing" && (
            <button
              type="button"
              className={`${v.big} ${busy ? v.bigBusy : ""}`}
              onClick={toggle}
              aria-label={status === "error" ? t("Try again") : t("Play")}
              aria-busy={busy}
            >
              {busy ? <span className={v.spinner} aria-hidden="true" /> : <svg width="30" height="30" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.5v13a1 1 0 001.5.86l10.5-6.5a1 1 0 000-1.72L9.5 4.64A1 1 0 008 5.5z" /></svg>}
            </button>
          )}
          {status === "error" && <p className={v.error} role="alert">{t("This video could not load. Check your connection and try again.")}</p>}

          {burst && (
            <span key={burst.n} className={v.burst} style={{ left: burst.x, top: burst.y }} onAnimationEnd={() => setBurst(null)} aria-hidden="true">
              <Heart on size={96} />
            </span>
          )}

          <button type="button" className={`${v.soundIn} ${v.onWide}`} onClick={toggleSound} aria-label={soundLabel} aria-pressed={!muted}>
            <Icon d={muted ? I.muted : I.sound} size={16} />
          </button>

          <div className={v.scrim} aria-hidden="true" />

          <div className={v.line} ref={lineRef} onPointerDown={seekTo} aria-hidden="true">
            <span className={v.lineFill} />
          </div>
        </div>

        {/* The column of actions: on the video's edge on a phone, beside it on a wide screen. */}
        <div className={v.rail}>
          <div className={v.railItem}>
            <button
              type="button"
              className={`${v.railBtn} ${liked ? v.liked : ""}`}
              onClick={() => setLiked(reel.slug)}
              aria-label={liked ? t("Unlike") : t("Like")}
              aria-pressed={liked}
              data-track="reels.like"
            >
              <span key={String(liked)} className={v.heart}>
                <Heart on={liked} size={28} />
              </span>
            </button>
            <span className={v.railText} dir="ltr" aria-live="polite">
              {likeCount > 0 ? compactCount(likeCount) : ""}
            </span>
          </div>
          <div className={v.railItem}>
            <a href={waLink} target="_blank" rel="noopener noreferrer" className={v.railBtn} aria-label={t("WhatsApp us")} title={t("WhatsApp us")} data-track="reels.viewer.whatsapp">
              <SocialIcon name="WhatsApp" size={27} />
            </a>
          </div>
          <div className={v.railItem}>
            <button type="button" className={v.railBtn} onClick={() => setSharing(true)} aria-label={t("Share")} title={t("Share")} aria-haspopup="dialog" data-track="reels.share.open">
              <Icon d={I.share} size={27} />
            </button>
          </div>
          <div className={v.railItem}>
            {cta === "demo" ? (
              // A demo is its own document, served outside the app.
              <a href={reel.demo} className={`${v.railBtn} ${v.railCta}`} aria-label={t("Try the live demo")} title={t("Try the live demo")} data-track="reels.viewer.demo">
                <Icon d={I.demo} size={20} />
              </a>
            ) : cta === "demos" ? (
              <Link to={reel.demo!} className={`${v.railBtn} ${v.railCta}`} aria-label={t("Try our concept demos")} title={t("Try our concept demos")} data-track="reels.viewer.demos">
                <Icon d={I.demo} size={20} />
              </Link>
            ) : (
              <Link to="/contact" className={`${v.railBtn} ${v.railCta}`} aria-label={t("Start Your Project")} title={t("Start Your Project")} data-track="reels.viewer.start-project">
                <Icon d={I.contact} size={20} />
              </Link>
            )}
            <span className={v.railText}>{cta === "contact" ? t("Contact") : t("Demo")}</span>
          </div>
        </div>

        {/* On the video's lower corner: who posted it, one line of caption, the voice-over. */}
        <div className={v.cap} key={reel.slug}>
          <div className={v.who}>
            <img className={v.avatar} src="/favicon.svg" alt="" width={32} height={32} />
            <span className={v.handle} dir="ltr">{handle}</span>
            {profile && (
              <a className={v.follow} href={profile} target="_blank" rel="noopener noreferrer" data-track="reels.viewer.follow">
                {t("Follow")}
              </a>
            )}
          </div>
          <h2 className={v.title}>
            <button type="button" className={v.capLine} onClick={() => setCapOpen((o) => !o)} aria-expanded={capOpen}>
              <span className={v.titleText}>{title}</span>
              <span className={v.more}>{capOpen ? t("less") : t("more")}</span>
            </button>
          </h2>
          <div className={v.capBody}>
            <p className={v.desc}>{t(reel.desc)}</p>
            <div className={v.actions}>
              {cta === "demo" ? (
                <a href={reel.demo} className="btn btn-primary" data-track="reels.viewer.demo">
                  {t("Try the live demo")} <span className="kf-arrow" aria-hidden="true">&rarr;</span>
                </a>
              ) : cta === "demos" ? (
                <Link to={reel.demo!} className="btn btn-primary" data-track="reels.viewer.demos">
                  {t("Try our concept demos")} <span className="kf-arrow" aria-hidden="true">&rarr;</span>
                </Link>
              ) : (
                <Link to="/contact" className="btn btn-primary" data-track="reels.viewer.start-project">
                  {t("Start Your Project")} <span className="kf-arrow" aria-hidden="true">&rarr;</span>
                </Link>
              )}
              <a href={waLink} target="_blank" rel="noopener noreferrer" className={`btn btn-outline ${v.wa}`} data-track="reels.viewer.whatsapp">
                {t("WhatsApp us")}
              </a>
            </div>
          </div>
          <p className={v.meta}>
            <span className={v.note} aria-hidden="true"><Icon d={I.note} size={12} /></span>
            <span>{reel.lang === "ar" ? t("Arabic voice-over") : t("English voice-over")}</span>
            {reel.kind === "reel" && <span>{t("Concept demo")}</span>}
            <span className={v.time}><bdi dir="ltr">{clock(reel.duration)}</bdi></span>
          </p>
        </div>

        <div className={v.steps}>
          <button type="button" className={v.round} onClick={() => go(-1)} disabled={index === 0} aria-label={t("Previous reel")}>
            <Icon d={I.up} />
          </button>
          <button type="button" className={v.round} onClick={() => go(1)} disabled={index === reels.length - 1} aria-label={t("Next reel")}>
            <Icon d={I.down} />
          </button>
        </div>
      </div>

      {sharing && <ShareSheet reel={reel} url={shareUrl()} onClose={() => setSharing(false)} />}
    </div>,
    document.body,
  );
}
