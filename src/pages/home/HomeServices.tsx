import { Link } from "react-router-dom";
import { useI18n } from "../../lib/i18n";
import { pick } from "../../lib/content-helpers";
import { FALLBACK_SERVICES } from "../../lib/fallback-content";
import { Reveal } from "../../components/Reveal";
import { Caret } from "../../components/Caret";
import { useCenterActive } from "../../hooks/useCenterActive";
import { useReveal } from "../../hooks/useReveal";
import s from "../../styles/sections.module.css";
import h from "../Home.module.css";
import { SplitWords } from "../../components/SplitWords";
import type { ContentItem } from "../../services/api-types";

/**
 * What the studio builds, as an index: each service name set large, one line
 * of what it is, and the way in. The live cursor parks after the name of the
 * row you point at (on a phone: the row crossing the middle of the screen),
 * and the row's rule draws in under it. Replaces eight identical icon cards.
 */
export function HomeServices({ services }: { services: ContentItem[] | null }) {
  const { t, lang } = useI18n();
  const activeRef = useCenterActive<HTMLOListElement>("li");
  const revealRef = useReveal<HTMLOListElement>();
  const listRef = (el: HTMLOListElement | null) => {
    activeRef.current = el;
    revealRef.current = el;
  };
  const items =
    services && services.length > 0
      ? services.slice(0, 8).map((item) => ({
          key: item.id,
          slug: item.slug || item.id,
          title: pick(item.title, lang),
          desc: pick(item.summary, lang),
        }))
      : FALLBACK_SERVICES.map((f) => ({ key: f.key, slug: f.slug ?? f.key, title: t(f.title), desc: t(f.desc) }));
  return (
    <section className={s.section} id="services">
      <Reveal className={s.head}>
        <div className={s.headText}>
          <span className="kf-label">{t("What we build")}</span>
          <h2 className={s.h2}>
            <SplitWords text={t("Software for how your business actually runs.")} />
          </h2>
        </div>
        <Link to="/services" className={s.viewAll}>
          {t("View all services")} <span className="kf-arrow" aria-hidden="true">&rarr;</span>
        </Link>
      </Reveal>
      <ol className={`kf-reveal ${h.idx}`} ref={listRef}>
        {items.map((item, i) => (
          <li key={item.key} className={h.idxItem} style={{ animationDelay: `${i * 60}ms` }}>
            <Link to={`/services/${item.slug}`} className={h.idxRow}>
              <span className={h.idxNo}>{String(i + 1).padStart(2, "0")}</span>
              <h3 className={h.idxTitle}>
                {item.title}
                <Caret still className={h.idxCaret} />
              </h3>
              <p className={h.idxDesc}>{item.desc}</p>
              <span className={`kf-arrow ${h.idxArrow}`} aria-hidden="true">&rarr;</span>
              <span className={`kf-rail ${h.idxRule}`} aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
}
