import { Fragment, useRef, type CSSProperties } from "react";
import { Link } from "react-router-dom";
import { useI18n } from "../lib/i18n";
import { pick, metaString } from "../lib/content-helpers";
import { useContentList } from "../hooks/useContent";
import { Reveal } from "../components/Reveal";
import { BalancedGrid } from "../components/BalancedGrid";
import { Testimonials } from "../components/Testimonials";
import { useWhatsAppLink } from "../hooks/useWhatsAppLink";
import { FALLBACK_STEPS as STEPS, FALLBACK_WHY as WHY } from "../lib/fallback-content";
import { useSettings } from "../lib/settings";
import { resolveDirectories, resolveSocial } from "../lib/contact";
import { ABOUT_IDENTITY as ID } from "../lib/brand-copy";
import { SITE } from "../lib/seo";
import { SOCIAL_NAME } from "../components/Footer";
import { MarketAnchor, useMarketLinks } from "./home/HomeGulf";
import { Caret } from "../components/Caret";
import { useScene, type Motion } from "../motion/gsap";
import s from "../styles/sections.module.css";
import ab from "./About.module.css";


const BRAND = "KF Tech Solutions";

/**
 * A headline as word masks (the SplitWords markup: `.kf-w > .kf-wi`), with
 * two additions this page needs:
 * - the brand never breaks across lines: in the Arabic heading the browser
 *   split it as "KF / Tech Solutions" at phone width, so it stays one word,
 *   and `dir="ltr"` keeps the Latin name's own order inside an RTL line;
 * - an optional cursor rides inside the last word's line, so it can never
 *   wrap onto a line of its own.
 * Each word carries its index as `--i` for the CSS stagger. The spaces stay
 * real text, so the heading reads as one ordinary sentence.
 */
function Words({ text, caret = false }: { text: string; caret?: boolean }) {
  // The brand's spaces are swapped for a private-use mark while splitting.
  const nb = BRAND.replace(/ /g, "\uE000");
  const words = text.replaceAll(BRAND, nb).split(/\s+/).filter(Boolean);
  return (
    <span className="kf-split">
      {words.map((w, i) => {
        const last = i === words.length - 1;
        const at = w.indexOf(nb);
        const body =
          at < 0 ? w : (
            <>
              {w.slice(0, at)}
              <span dir="ltr">{BRAND}</span>
              {w.slice(at + nb.length)}
            </>
          );
        return (
          <span key={i} style={last && caret ? { whiteSpace: "nowrap" } : undefined}>
            <span className="kf-w">
              <span className="kf-wi" style={{ "--i": i, whiteSpace: at < 0 ? undefined : "nowrap" } as CSSProperties}>{body}</span>
            </span>
            {last ? (caret ? <Caret /> : null) : " "}
          </span>
        );
      })}
    </span>
  );
}

type Targets = gsap.TweenTarget;
type FromVars = gsap.TweenVars;
type ToVars = gsap.TweenVars;

/**
 * Play once when `trigger` reaches `start`. Only for things that are below
 * the fold when the motion layer arrives: anything already on screen (or
 * scrolled past) is left exactly as it is. The start state is applied just
 * before the element scrolls into view, never earlier, so nothing sits
 * hidden in advance, and the tween ends on the element's natural state.
 */
function onceIn(m: Motion, trigger: Element, targets: Targets, from: FromVars, to: ToVars, start = "top 85%") {
  if (trigger.getBoundingClientRect().top < window.innerHeight) return;
  const tween = m.gsap.fromTo(targets, from, { ...to, paused: true, immediateRender: false });
  m.ScrollTrigger.create({ trigger, start: "top bottom+=160", once: true, onEnter: () => void m.gsap.set(targets, from) });
  m.ScrollTrigger.create({ trigger, start, once: true, onEnter: () => void tween.play() });
}

export function About() {
  const { t, lang } = useI18n();
  const waLink = useWhatsAppLink();
  const sections = useContentList("aboutSections");
  // Settings are primed into the prerender, so the build and the browser list
  // the same profiles.
  const settings = useSettings();
  const social = resolveSocial(settings?.social);
  // Directory profiles (Clutch, The Manifest…): the one place a visitor and a
  // crawler see them as links from our own site.
  const directories = resolveDirectories(settings?.brand?.profiles, SITE.extraSameAs);
  const markets = useMarketLinks();

  // `aboutSections` is the source for both blocks below, grouped by `meta.tag`.
  // It used to be rendered as a third, standalone list of prose blocks, which
  // duplicated every card on the page and added ~1800px the original has not.
  const cms = sections.data ?? [];
  const why = cms.filter((x) => metaString(x.meta, "tag") === "why");
  const steps = cms.filter((x) => metaString(x.meta, "tag") === "process");

  const whyItems = why.length > 0
    ? why.map((x) => ({ key: x.id, title: pick(x.title, lang), desc: pick(x.body ?? x.summary, lang) }))
    : WHY.map((w) => ({ key: w.title, title: t(w.title), desc: t(w.desc) }));

  const stepItems = steps.length > 0
    ? steps.map((x, i) => ({ key: x.id, n: String(i + 1).padStart(2, "0"), title: pick(x.title, lang), desc: pick(x.body ?? x.summary, lang) }))
    : STEPS.map((st) => ({ key: st.n, n: st.n, title: t(st.title), desc: t(st.desc) }));

  // Motion (GSAP, after idle; nothing under reduced motion): section
  // headings rise word by word, the card grids pop in, and on phones the
  // founder photo wipes open as it scrolls in.
  const rootRef = useRef<HTMLDivElement>(null);
  useScene(
    rootRef,
    (m, root) => {
      root.querySelectorAll<HTMLElement>("[data-words]").forEach((h) =>
        onceIn(m, h, h.querySelectorAll(".kf-wi"), { yPercent: 110 }, { yPercent: 0, duration: 0.9, stagger: 0.06, ease: "power4.out", clearProps: "transform" }),
      );
      root.querySelectorAll<HTMLElement>(`.${ab.pop}`).forEach((grid) =>
        onceIn(
          m,
          grid,
          grid.children,
          { opacity: 0, scale: 0.94, y: 18 },
          { opacity: 1, scale: 1, y: 0, duration: 0.7, stagger: 0.08, ease: "power3.out", clearProps: "opacity,transform" },
          "top 88%",
        ),
      );
      const photo = root.querySelector<HTMLElement>("[data-founder-photo]");
      if (photo && photo.getBoundingClientRect().top > window.innerHeight) {
        m.gsap.fromTo(
          photo,
          { clipPath: "inset(100% 0% 0% 0%)" },
          { clipPath: "inset(0% 0% 0% 0%)", ease: "none", scrollTrigger: { trigger: photo, start: "top 95%", end: "top 45%", scrub: 0.6 } },
        );
      }
    },
    [lang, whyItems.length, stepItems.length],
  );

  return (
    <div ref={rootRef}>
      <section className={s.pageHero}>
        <div className={s.pageHeroGlow} aria-hidden="true" />
        <div className={`${s.pageHeroInner} ${s.heroSplit}`}>
          <Reveal>
            <span className={s.eyebrowPink}>{t("// ABOUT")}</span>
            <h1 className={`${s.pageTitle} ${s.pageTitleMd} ${ab.rise}`}>
              <Words text={t("We don't just write code. We build products.")} caret />
            </h1>
            <p className={s.pageLede}>
              {t(
                "KF Tech Solutions is a software studio based in Cairo, partnering with businesses to turn ideas into working products — from understanding the problem to engineering the system and supporting it after launch.",
              )}
            </p>
          </Reveal>
          {/* The founder portrait and workspace strip from the original export. */}
          {/* `#founder` is the Person node's @id: the article bylines and the
              structured data land on the face it describes. */}
          <Reveal className={s.portraitCol} id="founder">
            <div className={s.portraitGlow} aria-hidden="true" />
            <img
              className={s.portrait}
              src="/founder-800.jpg"
              srcSet="/founder-480.jpg 480w, /founder-800.jpg 800w, /founder.jpg 1402w"
              sizes="(max-width: 900px) calc(100vw - 32px), 560px"
              alt={t("Kirollos Fayez, founder of KF Tech Solutions")}
              width={1402}
              height={1122}
              loading="lazy"
              decoding="async"
              data-founder-photo
            />
            <div className={s.portraitCaption}>{t("Kirollos Fayez \u00B7 Founder")}</div>
          </Reveal>
        </div>
      </section>

      {/* Which "KF Tech" this is, in words a reader and an assistant can both
          quote: assistants were answering the brand with a same-named company.
          Every Latin-only value gets its own direction, or an Arabic page
          reorders "KF Tech · KFTech" and the domain's dots. */}
      <section className={s.sectionAlt}>
        <div className={s.section}>
          <Reveal style={{ maxWidth: 760 }}>
            <span className={s.eyebrow}>{t(ID.eyebrow)}</span>
            <h2 className={`${s.h2sm} ${ab.words}`} data-words>
              <Words text={t(ID.heading)} />
            </h2>
            <p className={s.lede}>{t(ID.intro)}</p>
            <p className={s.lede}>{t(ID.notAffiliated)}</p>
            <dl className={ab.facts}>
              <div className={ab.fact}>
                <dt className={`${s.caseFactLabel} ${ab.label}`}>{t(ID.fullName)}</dt>
                <dd className={ab.value} dir="ltr">{SITE.name}</dd>
              </div>
              <div className={ab.fact}>
                <dt className={`${s.caseFactLabel} ${ab.label}`}>{t(ID.alsoKnownAs)}</dt>
                <dd className={ab.value} dir="auto">{t(ID.aliases)}</dd>
              </div>
              <div className={ab.fact}>
                <dt className={`${s.caseFactLabel} ${ab.label}`}>{t(ID.founded)}</dt>
                <dd className={ab.value}>2020</dd>
              </div>
              <div className={ab.fact}>
                <dt className={`${s.caseFactLabel} ${ab.label}`}>{t(ID.founder)}</dt>
                <dd className={`${ab.value} ${ab.plain}`}>
                  {t(ID.founderName)} · {t(ID.founderRole)} ·{" "}
                  <a href={SITE.founderSameAs[0]} target="_blank" rel="me noopener noreferrer" data-track="about.identity.founder-github">
                    GitHub
                  </a>
                </dd>
              </div>
              <div className={ab.fact}>
                <dt className={`${s.caseFactLabel} ${ab.label}`}>{t(ID.basedIn)}</dt>
                <dd className={ab.value}>{t(ID.city)}</dd>
              </div>
              <div className={ab.fact}>
                <dt className={`${s.caseFactLabel} ${ab.label}`}>{t(ID.website)}</dt>
                <dd className={`${ab.value} ${ab.accent}`} dir="ltr">
                  <Link to="/">kftechsolutions.dev</Link>
                </dd>
              </div>
              <div className={`${ab.fact} ${ab.factMedia}`}>
                <dt className={`${s.caseFactLabel} ${ab.label}`}>{t(ID.logo)}</dt>
                <dd className={ab.value}>
                  <img className={ab.logo} src={SITE.logo} alt={t(ID.logoAlt)} width={56} height={56} loading="lazy" decoding="async" />
                </dd>
              </div>
              <div className={ab.fact}>
                <dt className={`${s.caseFactLabel} ${ab.label}`}>{t(ID.profiles)}</dt>
                {/* A quiet row of plain links: the brand colour only on hover
                    and focus. The spaces between them are real text, so the
                    list still reads as separate names. */}
                <dd className={`${ab.value} ${ab.plain} ${ab.links}`}>
                  {social.map((p, i) => (
                    <Fragment key={p.key}>
                      {i > 0 && " "}
                      <a href={p.href} target="_blank" rel="noopener noreferrer" data-track={`about.identity.${p.key}`}>
                        {SOCIAL_NAME[p.key]}
                      </a>
                    </Fragment>
                  ))}
                  {directories.map((d) => (
                    <Fragment key={d.href}>
                      {" "}
                      <a href={d.href} target="_blank" rel="noopener noreferrer" data-track={`about.identity.${d.name.toLowerCase().replace(/\s+/g, "-")}`}>
                        {d.name}
                      </a>
                    </Fragment>
                  ))}
                </dd>
              </div>
            </dl>
          </Reveal>
        </div>
      </section>

      {/* How a client outside Egypt works with us: the process, the shared
          week and hours, the one public price, and who owns what. Facts we
          can show — no office, client or certificate we do not have. */}
      <section className={s.sectionAlt}>
        <div className={s.section}>
          <Reveal style={{ maxWidth: 760 }}>
            <span className={s.eyebrow}>{t("// WORKING ABROAD")}</span>
            <h2 className={`${s.h2sm} ${ab.words}`} data-words>
              <Words text={t("Working with clients abroad.")} />
            </h2>
            <p className={s.lede}>
              {t("Projects run remotely from Cairo: calls in Arabic or English, a working build to review every one to two weeks, and written updates in between.")}
            </p>
            <dl className={ab.facts}>
              <div className={ab.fact}>
                <dt className={`${s.caseFactLabel} ${ab.label}`}>{t("Working week")}</dt>
                <dd className={ab.value}>{t("Sunday to Thursday, Cairo time — the same working week as Saudi Arabia")}</dd>
              </div>
              <div className={ab.fact}>
                <dt className={`${s.caseFactLabel} ${ab.label}`}>{t("Time difference")}</dt>
                <dd className={ab.value}>
                  {t("On Riyadh time from late April to late October, one hour behind it in winter; one to two hours behind the UAE")}
                </dd>
              </div>
              <div className={ab.fact}>
                <dt className={`${s.caseFactLabel} ${ab.label}`}>{t("Pricing")}</dt>
                <dd className={ab.value}>
                  {t("Projects start from $200 (about SAR 750 / AED 735); final price depends on scope, with a fixed written quote after a free call.")}
                </dd>
              </div>
              <div className={ab.fact}>
                <dt className={`${s.caseFactLabel} ${ab.label}`}>{t("Ownership")}</dt>
                <dd className={ab.value}>
                  {t("You own the code and the store, cloud and domain accounts; we deploy to the provider and region you choose.")}
                </dd>
              </div>
              {markets.length > 0 && (
                <div className={ab.fact}>
                  <dt className={`${s.caseFactLabel} ${ab.label}`}>{t("Markets")}</dt>
                  <dd className={ab.value}>
                    {markets.map((m, i) => (
                      <span key={m.slug}>
                        {i > 0 && " · "}
                        <MarketAnchor link={m} track={`about.abroad.${m.slug}`}>
                          {t(m.name)}
                        </MarketAnchor>
                      </span>
                    ))}
                  </dd>
                </div>
              )}
            </dl>
          </Reveal>
        </div>
      </section>

      <section className={s.sectionAlt}>
        <div className={s.section}>
          <Reveal style={{ maxWidth: 640 }}>
            <span className={s.eyebrow}>{t("// WHY KF TECH")}</span>
            <h2 className={`${s.h2sm} ${ab.words}`} data-words>
              <Words text={t("A partner, not just a developer.")} />
            </h2>
          </Reveal>
          {/* Plain elements, not Reveal: the scene below brings these in, and
              Reveal's CSS animation would override its transforms. */}
          <BalancedGrid preset="cards" className={ab.pop}>
            {whyItems.map((w) => (
              <div key={w.key} className={s.whyCard}>
                <span className={s.whyIcon}>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--brand-text)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M20 6L9 17l-5-5" />
                  </svg>
                </span>
                <div>
                  <h3 className={s.whyTitle}>{w.title}</h3>
                  <p className={s.whyDesc}>{w.desc}</p>
                </div>
              </div>
            ))}
          </BalancedGrid>
        </div>
      </section>

      <section className={s.section}>
        <Reveal style={{ maxWidth: 640 }}>
          <span className={s.eyebrowPink}>{t("// PROCESS")}</span>
          <h2 className={`${s.h2sm} ${ab.words}`} data-words>
              <Words text={t("From idea to launch.")} />
            </h2>
        </Reveal>
        <BalancedGrid preset="steps" className={ab.pop}>
          {stepItems.map((st) => (
            <div key={st.key}>
              <div className={s.stepBar} />
              <div className={s.stepNum}>{st.n}</div>
              <h3 className={s.stepTitle}>{st.title}</h3>
              <p className={s.stepDesc}>{st.desc}</p>
            </div>
          ))}
        </BalancedGrid>
      </section>

      <Testimonials limit={6} />

      <section className={s.finalCta}>
        <div className={s.finalCtaGlow} aria-hidden="true" />
        <Reveal className={s.finalCtaInner}>
          <h2 className={s.finalCtaTitle}>{t("Let's build something real.")}</h2>
          <div className={s.finalCtaActions}>
            <Link to="/contact" className="btn btn-primary" data-track="about.final.start-project">
              {t("Start a project")} <span className="kf-arrow" aria-hidden="true">&rarr;</span>
            </Link>
            <a href={waLink} target="_blank" rel="noopener noreferrer" className="btn btn-outline" data-track="about.final.whatsapp">
              {t("WhatsApp us")}
            </a>
          </div>
        </Reveal>
      </section>
    </div>
  );
}
