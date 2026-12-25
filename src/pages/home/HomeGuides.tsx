import { Link } from "react-router-dom";
import { useI18n } from "../../lib/i18n";
import { Reveal } from "../../components/Reveal";
import s from "../../styles/sections.module.css";
import g from "./HomeGuides.module.css";
import { guidesIn } from "./guides";

/**
 * A slim band of links to the guides people search for, each with the
 * searched phrase as its text. See `guides.ts` for why the homepage has it.
 */
export function HomeGuides() {
  const { t, lang } = useI18n();
  const guides = guidesIn(lang);
  return (
    <section className={g.wrap} id="guides">
      <Reveal className={g.band}>
        <div className={g.head}>
          <span className="kf-label">{t("Insights")}</span>
          <h2 className={g.title}>{t("Straight answers before you start")}</h2>
          <p className={g.lede}>{t("Costs, choices and what to check, written by the team that builds these systems.")}</p>
          <Link to="/blog" className={s.textLink} data-track="home.guides.all" style={{ marginTop: 18 }}>
            {t("All guides")} <span className="kf-arrow" aria-hidden="true">&rarr;</span>
          </Link>
        </div>
        <ul className={g.list}>
          {guides.map((guide, i) => (
            <li key={guide.slug}>
              <Link to={`/blog/${guide.slug}`} className={g.row} data-track={`home.guides.${guide.slug}`}>
                <span className={g.no} aria-hidden="true">{String(i + 1).padStart(2, "0")}</span>
                <span className={g.name}>{t(guide.title)}</span>
                <span className={`kf-arrow ${g.go}`} aria-hidden="true">&rarr;</span>
              </Link>
            </li>
          ))}
        </ul>
      </Reveal>
    </section>
  );
}
