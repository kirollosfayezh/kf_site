import { Link } from "react-router-dom";
import { useI18n } from "../../lib/i18n";
import { HERO_LEDE } from "../../lib/brand-copy";
import h from "../Home.module.css";
import { HomeHeroVideo } from "./HomeHeroVideo";
import { Caret } from "../../components/Caret";

/**
 * The hero headline, translated. The dictionary value carries `\n` for the
 * line breaks and `*word*` for the gradient words, because both differ per
 * language. "Custom software" leads: the h1 is the strongest on-page ranking
 * signal for the service.
 */
function heroHeadline(t: (key: string) => string) {
  const lines = t("Custom software,\nfrom idea to *working product.*").split("\n");
  // A space between the lines: they render as blocks, but search engines and
  // screen readers read the text, and without it Google saw "software,from".
  return lines.flatMap((line, i) => [
    i > 0 ? " " : null,
    <span key={line} className={h.heroLine} style={{ animationDelay: `${80 + i * 90}ms` }}>
      {line.split(/\*([^*]+)\*/).map((part, j, parts) => {
        // The live cursor from the logo ends the claim ("working product_").
        // It is glued to the last word so it never wraps onto a line alone.
        const last = i === lines.length - 1 && j === parts.length - 1 - (parts[parts.length - 1] === "" ? 1 : 0);
        const cut = last ? part.lastIndexOf(" ") + 1 : part.length;
        const body = (
          <>
            {part.slice(0, cut)}
            {last && (
              <span className={h.heroTail}>
                {part.slice(cut)}
                <Caret className={h.heroCaret} />
              </span>
            )}
          </>
        );
        return j % 2 === 1 ? (
          <em key={j} className="gradient-text">
            {body}
          </em>
        ) : (
          <span key={j}>{body}</span>
        );
      })}
    </span>,
  ]);
}

/**
 * The hero: the claim, one line of what we build and two actions on one side,
 * and the looping motion piece on the other. Deliberately short — the
 * promises and numbers that used to crowd it live further down the page.
 */
export function HomeHero() {
  const { t } = useI18n();
  return (
    <section className={h.hero} data-hero>
      <div className={h.heroGlowClip} aria-hidden="true">
        <div className={h.heroGlow} />
      </div>
      <div className={h.heroInner}>
        <div className={h.heroCopy}>
          <span className={`kf-label ${h.heroKicker}`}>
            <span className="kf-dot" aria-hidden="true" />
            {t("OPEN FOR NEW PROJECTS")} <span aria-hidden="true">—</span> {t("WORLDWIDE")}
          </span>
          <h1 className={h.heroTitle}>{heroHeadline(t)}</h1>
          {/* The brand names itself in the first line under the h1, in every
              language: the headline sells the service, this says who sells it. */}
          <p className={h.heroLede}>{t(HERO_LEDE)}</p>
          <div className={h.heroActions}>
            <Link to="/contact" data-track="hero.start-project" className="btn btn-primary">
              {t("Start a project")} <span className="kf-arrow" aria-hidden="true">&rarr;</span>
            </Link>
            <Link to="/projects" data-track="hero.see-the-work" className="btn btn-outline">
              {t("See the work")}
            </Link>
          </div>
        </div>

        <HomeHeroVideo />
      </div>
      {/* As you scroll away, the cursor's line draws across the bottom of the
          hero and hands over to the ribbons below. */}
      <span className={`kf-rail ${h.heroRail}`} aria-hidden="true" />

    </section>
  );
}
