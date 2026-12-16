import { useRef, type CSSProperties, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { useI18n } from "../lib/i18n";
import { pick, metaPoints, pickPlain } from "../lib/content-helpers";
import { useContentList } from "../hooks/useContent";
import { FALLBACK_SERVICES } from "../lib/fallback-content";
import { Reveal } from "../components/Reveal";
import { BalancedGrid } from "../components/BalancedGrid";
import { CheckIcon } from "../components/CheckIcon";
import { ServiceIcon } from "../components/ServiceIcon";
import { MarketAnchor, useMarketLinks } from "./home/HomeGulf";
import { Caret } from "../components/Caret";
import { useCenterActive } from "../hooks/useCenterActive";
import { useScene } from "../motion/gsap";
import s from "../styles/sections.module.css";
import sv from "./Services.module.css";

/* The list as a command menu: on touch screens the card crossing the middle
   of the screen gets `data-active`, the stand-in for hover. Keyed by the item
   list from the caller, so the observer re-attaches when CMS cards replace
   the fallback ones. */
function CommandList({ children }: { children: ReactNode }) {
  const ref = useCenterActive<HTMLDivElement>("article");
  return <div ref={ref}>{children}</div>;
}

/**
 * The h1 as word masks (the SplitWords markup: `.kf-w > .kf-wi`), each word
 * carrying its index as `--i` for the CSS stagger in Services.module.css.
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

export function Services() {
  const { t, lang } = useI18n();
  const services = useContentList("services");
  const markets = useMarketLinks(["saudi-arabia", "uae"]);

  // Empty *and* failed responses both fall back to static copy, so a cold
  // backend never leaves this page blank.
  const items =
    services.data && services.data.length > 0
      ? services.data.map((item) => ({
          key: item.id,
          slug: item.slug,
          title: pick(item.title, lang),
          desc: pick(item.summary ?? item.body, lang),
          media: item.media?.[0],
          points: metaPoints(item.meta),
        }))
      : FALLBACK_SERVICES.map((f) => ({
          key: f.key,
          slug: f.slug ?? f.key,
          title: t(f.title),
          desc: t(f.desc),
          media: f.img,
          points: (f.points ?? []).map((p) => t(p)),
        }));

  // Motion (GSAP, after idle; nothing under reduced motion): each row slides
  // in from alternating sides with a slight turn, scrubbed to the scroll.
  // Rows already on screen when the layer arrives are left where they are.
  // The slot wrapper moves, not the card, so the card's hover lift and the
  // cursor/rail behaviour stay untouched.
  const listRef = useRef<HTMLElement>(null);
  const listKey = items.map((item) => item.key).join("|");
  useScene(
    listRef,
    ({ gsap }, root) => {
      const flip = document.documentElement.dir === "rtl" ? -1 : 1;
      root.querySelectorAll<HTMLElement>(`.${sv.slot}`).forEach((slot, i) => {
        if (slot.getBoundingClientRect().top < window.innerHeight * 0.95) return;
        const side = (i % 2 === 0 ? -1 : 1) * flip;
        gsap.fromTo(
          slot,
          { x: 60 * side, rotate: 2 * side },
          { x: 0, rotate: 0, ease: "none", scrollTrigger: { trigger: slot, start: "top 95%", end: "top 60%", scrub: 0.6 } },
        );
      });
    },
    [listKey],
  );

  return (
    <div>
      <section className={s.pageHero}>
        <div className={s.pageHeroGlow} aria-hidden="true" />
        <div className={s.pageHeroInner}>
          <Reveal>
            <span className={s.eyebrow}>{t("// SERVICES")}</span>
            <h1 className={`${s.pageTitle} ${s.pageTitleLg} ${sv.rise}`} style={{ maxWidth: 800 }}>
              <RiseWords text={t("Software development services that ship real products.")} />
            </h1>
            <p className={s.pageLedeLg}>
              {t(
                "From a single web app to a full business platform, we cover the whole stack — so you get one accountable partner from idea to launch and beyond.",
              )}
            </p>
            {/* Where we work, with the country pages that are published. */}
            <p className={s.lede} style={{ display: "flex", flexWrap: "wrap", alignItems: "baseline", gap: "6px 18px" }}>
              <span>{t("We work with businesses in Egypt, Saudi Arabia, the UAE and beyond.")}</span>
              {markets.map((m) => (
                <MarketAnchor key={m.slug} link={m} className={s.textLink} track={`services.market.${m.slug}`}>
                  {t(m.name)} <span className="kf-arrow" aria-hidden="true">&rarr;</span>
                </MarketAnchor>
              ))}
            </p>
          </Reveal>
        </div>
      </section>

      <section ref={listRef} className={`${s.section} ${sv.stage}`} style={{ paddingTop: 70, paddingBottom: 40 }}>
        <CommandList key={listKey}>
          <BalancedGrid preset="detail" style={{ marginTop: 0 }}>
            {items.map((item, i) => (
              <div key={item.key} className={sv.slot}>
                <Reveal as="article" id={item.slug} className={`${s.svcCard} ${sv.row}`}>
                  <div className={s.svcBody}>
                    {/* An icon, not a stock photo: the work is the picture. */}
                    <div className={s.svcHead}>
                      <span className={s.svcIconBadge}>
                        <ServiceIcon slug={item.slug} />
                      </span>
                      <span className={s.svcNo}>{String(i + 1).padStart(2, "0")}</span>
                    </div>
                    <h2 className={s.svcTitle}>
                      <Link to={`/services/${item.slug}`} style={{ color: "inherit" }} data-track="services.card.title">
                        {item.title}
                      </Link>
                      <Caret still className={sv.caret} />
                    </h2>
                    <p className={s.svcDesc}>{item.desc}</p>
                    {item.points.length > 0 && (
                      <ul className={s.svcPoints}>
                        {item.points.map((pt) => (
                          <li key={pt} className={s.svcPoint}>
                            <CheckIcon size={15} />
                            {pickPlain(pt, lang)}
                          </li>
                        ))}
                      </ul>
                    )}
                    <Link to={`/services/${item.slug}`} className={s.textLink} style={{ marginTop: 18 }} data-track="services.card.more">
                      {t("Learn more")} <span className="kf-arrow" aria-hidden="true">&rarr;</span>
                    </Link>
                  </div>
                  <span className={`kf-rail ${sv.rail}`} aria-hidden="true" />
                </Reveal>
              </div>
            ))}
          </BalancedGrid>
        </CommandList>
      </section>

      <section className={s.finalCta}>
        <div className={s.finalCtaGlow} aria-hidden="true" />
        <Reveal className={s.finalCtaInner}>
          <h2 className={s.finalCtaTitle}>{t("Not sure which service you need?")}</h2>
          <p className={s.finalCtaLede}>
            {t("Tell us the problem you're trying to solve and we'll recommend the right approach.")}
          </p>
          <div className={s.finalCtaActions}>
            <Link to="/contact" className="btn btn-primary">
              {t("Start Your Project")} <span className="kf-arrow" aria-hidden="true">&rarr;</span>
            </Link>
            <Link to="/solutions" className="btn btn-outline">
              {t("See solutions by industry")}
            </Link>
          </div>
        </Reveal>
      </section>
    </div>
  );
}
