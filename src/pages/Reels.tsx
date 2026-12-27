import { Suspense, useEffect, useMemo, useState, type CSSProperties } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useI18n } from "../lib/i18n";
import { useSettings } from "../lib/settings";
import { resolveSocial, type SocialKey } from "../lib/contact";
import { useHydrated } from "../hooks/useHydrated";
import { useWhatsAppLink } from "../hooks/useWhatsAppLink";
import { Reveal } from "../components/Reveal";
import { Caret } from "../components/Caret";
import { SocialIcon } from "../components/SocialIcon";
import { SOCIAL_NAME } from "../components/Footer";
import { lazyWithReload } from "../lib/chunk-reload";
import { BUILT_AT, filterReels, posterUrl, reelsAt, type Reel, type ReelFilter } from "./reels/data";
import { startReel } from "./reels/player";
import { loadViewer } from "./reels/preload";
import { ReelTile } from "./reels/ReelTile";
import s from "../styles/sections.module.css";
import r from "./Reels.module.css";

/**
 * /reels opens straight into the full-screen feed, one reel per screen, the
 * way a reels tab does. `?v=<slug>` names the reel on screen (so it can be
 * shared and Back works); `?view=all` shows every reel as a grid instead.
 *
 * The page underneath the feed is that grid, so the address has real content
 * for search engines and for a browser with scripts off.
 *
 * The player is its own chunk; until it arrives a still "cover" shows the
 * reel's picture in the same place, so nothing jumps when it takes over.
 */
const ReelViewer = lazyWithReload(() => loadViewer().then((m) => ({ default: m.ReelViewer })));

/** Where the reels are posted first, in the order the buttons show. */
const FOLLOW: SocialKey[] = ["instagram", "tiktok", "facebook"];

const FILTERS: { key: ReelFilter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "ar", label: "Arabic" },
  { key: "en", label: "English" },
];

/**
 * Runs while the page's HTML is still being read, before the first paint.
 * The HTML was built for plain /reels, so its cover shows the newest reel; a
 * shared link (`?v=`) swaps in that reel's picture at once, and `?view=all`
 * hides the cover, instead of flashing the wrong thing until the app starts.
 */
const COVER_SCRIPT =
  '(function(){try{var q=new URLSearchParams(location.search),c=document.getElementById("kf-reel-cover");if(!c)return;if(q.get("view")==="all"){c.hidden=true;return}var v=q.get("v"),i=c.querySelector("img");if(v&&i&&/^[a-z0-9-]{1,80}$/.test(v)){var o=i.getAttribute("src");i.onerror=function(){i.onerror=null;i.src=o};i.src="/reel-media/"+v+"-720.webp"}}catch(e){}})()';

/**
 * The h1 as word masks (the SplitWords markup: `.kf-w > .kf-wi`), each word
 * carrying its index as `--i` for the CSS stagger in Reels.module.css.
 * The cursor rides inside the last word's line so it never wraps alone.
 */
function RiseWords({ text }: { text: string }) {
  const words = text.split(/\s+/).filter(Boolean);
  return (
    <span className="kf-split">
      {words.map((w, i) => {
        const last = i === words.length - 1;
        return (
          <span key={i} style={last ? { whiteSpace: "nowrap" } : undefined}>
            <span className="kf-w">
              <span className="kf-wi" style={{ "--i": i } as CSSProperties}>{w}</span>
            </span>
            {last ? <Caret /> : " "}
          </span>
        );
      })}
    </span>
  );
}

export function Reels() {
  const { t } = useI18n();
  const settings = useSettings();
  const hydrated = useHydrated();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const waLink = useWhatsAppLink();

  // The first render lists what was out when the page was built (so it matches
  // the prerendered HTML); a moment later, what is out now.
  const [now, setNow] = useState(BUILT_AT);
  useEffect(() => setNow(Date.now()), []);
  const reels = useMemo(() => reelsAt(now), [now]);

  // The address decides what is on screen. Until the page has taken over it
  // renders exactly what the build did: the feed's cover.
  const browsing = hydrated && params.get("view") === "all";
  const slug = hydrated ? params.get("v") : null;

  /* ---- The grid ---- */
  const [filter, setFilter] = useState<ReelFilter>("all");
  const shown = useMemo(() => filterReels(reels, filter), [reels, filter]);
  const counts = useMemo(
    () => ({ all: reels.length, ar: filterReels(reels, "ar").length, en: filterReels(reels, "en").length }),
    [reels],
  );

  const social = useMemo(() => {
    const all = resolveSocial(settings?.social);
    return FOLLOW.flatMap((key) => all.filter((x) => x.key === key));
  }, [settings]);

  /* ---- The feed ---- */
  // What the feed plays through: everything, or the grid's filter when it was
  // opened from a tile there.
  const [feedFilter, setFeedFilter] = useState<ReelFilter>("all");
  const filtered = useMemo(() => filterReels(reels, feedFilter), [reels, feedFilter]);
  const feed = filtered.length && (!slug || filtered.some((x) => x.slug === slug)) ? filtered : reels;
  const current = (slug && feed.find((x) => x.slug === slug)) || feed[0];
  const inFeed = !browsing && !!current;
  const [viewerUp, setViewerUp] = useState(false);
  useEffect(() => {
    if (!inFeed) setViewerUp(false);
  }, [inFeed]);

  const openFromGrid = (reel: Reel) => {
    setFeedFilter(filter);
    setParams({ v: reel.slug });
    // Inside the tap, so a phone lets it play with sound. The viewer's code
    // may still be on its way; the video starts regardless.
    startReel(reel);
  };

  /** Leaving the reels: back to wherever the visitor was, or home if they arrived here. */
  const leave = () => {
    const idx = (window.history.state as { idx?: number } | null)?.idx ?? 0;
    if (idx > 0) navigate(-1);
    else navigate("/");
  };

  return (
    <div>
      {/* The feed's stand-in. Decoration only: the viewer is the real thing. */}
      {(!hydrated || (inFeed && !viewerUp)) && current && (
        <div id="kf-reel-cover" className={r.cover} aria-hidden="true">
          <div className={r.coverFrame} style={{ backgroundColor: current.bg }}>
            <img className={r.coverImg} src={posterUrl(current)} alt="" width={720} height={1280} fetchPriority="high" decoding="async" suppressHydrationWarning />
            <span className={r.coverPlay}>
              <svg width="30" height="30" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.5v13a1 1 0 001.5.86l10.5-6.5a1 1 0 000-1.72L9.5 4.64A1 1 0 008 5.5z" /></svg>
            </span>
          </div>
        </div>
      )}
      {!hydrated && (
        <>
          <script dangerouslySetInnerHTML={{ __html: COVER_SCRIPT }} />
          <noscript>
            <style>{"#kf-reel-cover{display:none}"}</style>
          </noscript>
        </>
      )}

      <section className={s.pageHero}>
        <div className={s.pageHeroGlow} aria-hidden="true" />
        <div className={s.pageHeroInner}>
          <Reveal>
            <span className={s.eyebrow}>{t("// REELS")}</span>
            <h1 className={`${s.pageTitle} ${s.pageTitleLg} ${r.rise}`} style={{ maxWidth: 800 }}>
              <RiseWords text={t("Watch what we build.")} />
            </h1>
            <p className={s.pageLedeLg}>
              {t("Short videos of the websites, apps and systems we design. Tap one to watch it, then try the demo yourself.")}
            </p>
            {social.length > 0 && (
              <div className={r.follow}>
                <span className={r.followLabel}>{t("Follow us")}</span>
                {social.map((x) => (
                  <a key={x.key} href={x.href} target="_blank" rel="noopener noreferrer" className={r.followBtn} data-track={`reels.follow.${x.key}`}>
                    <SocialIcon name={SOCIAL_NAME[x.key]} size={16} />
                    {SOCIAL_NAME[x.key]}
                  </a>
                ))}
              </div>
            )}
          </Reveal>
        </div>
      </section>

      <section className={`${s.section} ${r.wall}`}>
        <div className={r.bar}>
          <div className={r.filters} role="group" aria-label={t("Voice-over language")}>
            {FILTERS.map((f) => (
              <button
                key={f.key}
                type="button"
                className={r.chip}
                aria-pressed={filter === f.key}
                onClick={() => setFilter(f.key)}
                data-track={`reels.filter.${f.key}`}
              >
                {t(f.label)} <span className={r.chipCount} dir="ltr">{counts[f.key]}</span>
              </button>
            ))}
          </div>
          <p className={r.note}>
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M5 12.5l4.5 4.5L19 7.5" />
            </svg>
            {t("Light on your data: only small pictures load here. A video loads when you play it (2 to 3 MB).")}
          </p>
        </div>

        <ul className={r.grid}>
          {shown.map((reel, i) => (
            <li key={reel.slug} className={r.cell}>
              {/* Behind the feed nobody sees the grid, so its pictures wait. */}
              <ReelTile reel={reel} eager={i < 3} picture={browsing} onOpen={openFromGrid} />
            </li>
          ))}
        </ul>
      </section>

      <section className={s.finalCta}>
        <div className={s.finalCtaGlow} aria-hidden="true" />
        <Reveal className={s.finalCtaInner}>
          <h2 className={s.finalCtaTitle}>{t("Your project could be next.")}</h2>
          <p className={s.finalCtaLede}>{t("Tell us what you're building and we'll turn it into a real, working product.")}</p>
          <div className={s.finalCtaActions}>
            <Link to="/contact" className="btn btn-primary" data-track="reels.final.start-project">
              {t("Start Your Project")} <span className="kf-arrow" aria-hidden="true">&rarr;</span>
            </Link>
            <a href={waLink} target="_blank" rel="noopener noreferrer" className="btn btn-outline" data-track="reels.final.whatsapp">
              {t("WhatsApp us")}
            </a>
          </div>
        </Reveal>
      </section>

      {/* Real time is known one render after mount; the feed waits for it so a
          reel published since the build is there to be opened. */}
      {hydrated && inFeed && now !== BUILT_AT && (
        <Suspense fallback={null}>
          <ReelViewer
            reels={feed}
            slug={current.slug}
            onChange={(next) => setParams({ v: next }, { replace: true })}
            onClose={leave}
            onBrowse={() => navigate({ search: "?view=all" })}
            onReady={() => setViewerUp(true)}
            profile={social.find((x) => x.key === "instagram")?.href}
          />
        </Suspense>
      )}
    </div>
  );
}
