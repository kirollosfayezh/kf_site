import { useI18n } from "../../lib/i18n";
import { Reveal } from "../../components/Reveal";
import s from "../../styles/sections.module.css";
import h from "../Home.module.css";
import { STEPS } from "./data";
import { Caret } from "../../components/Caret";
import { SplitWords } from "../../components/SplitWords";
import type { CSSProperties } from "react";

/**
 * Five written stages on one line. On wide screens the line draws itself as
 * the row scrolls up to the middle of the screen, the live cursor rides its
 * leading end, and each stage number fills as the cursor reaches it. All of it
 * runs on a CSS view timeline (`--kfsteps`); without one the row reveals with
 * the line already drawn.
 */
export function HomeProcess() {
  const { t } = useI18n();
  return (
    <section className={s.section} id="process">
      <Reveal className={s.head}>
        <div className={s.headText}>
          <span className="kf-label">{t("How we work")}</span>
          <h2 className={s.h2}>
            <SplitWords text={t("Clear stages. Written prices. No surprises.")} />
          </h2>
        </div>
      </Reveal>
      <Reveal className={h.stepsWrap}>
        <span className={h.stepsTrack} aria-hidden="true">
          <span className={`kf-rail ${h.stepsFill}`} />
          <span className={h.stepsHead}>
            <Caret still className={h.stepsCaret} />
          </span>
        </span>
        <ol className={h.steps}>
          {STEPS.map((step, i) => (
            <li
              key={step.n}
              className={h.step}
              style={{ animationDelay: `${i * 110}ms`, "--at": `${(50 * i) / (STEPS.length - 1)}%` } as CSSProperties}
            >
              <span className={h.stepNo}>{step.n}</span>
              <h3 className={h.stepTitle}>{t(step.title)}</h3>
              <p className={h.stepDesc}>{t(step.desc)}</p>
            </li>
          ))}
        </ol>
      </Reveal>
    </section>
  );
}
