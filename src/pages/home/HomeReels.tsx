import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useI18n } from "../../lib/i18n";
import { Reveal } from "../../components/Reveal";
import { BUILT_AT, reelsAt, type Reel } from "../reels/data";
import { startReel } from "../reels/player";
import { warmReels } from "../reels/preload";
import { ReelTile } from "../reels/ReelTile";
import s from "../../styles/sections.module.css";
import h from "./HomeReels.module.css";

/** How many of the newest reels the strip shows. */
const SHOWN = 8;

/**
 * The newest reels as a strip of still pictures. A tap opens the full-screen
 * feed on that reel, already playing; nothing but the small pictures loads
 * until then.
 */
export function HomeReels() {
  const { t } = useI18n();
  const navigate = useNavigate();
  // Built-time list first (it matches the prerendered HTML), then today's.
  const [now, setNow] = useState(BUILT_AT);
  useEffect(() => setNow(Date.now()), []);
  const reels = useMemo(() => reelsAt(now).slice(0, SHOWN), [now]);

  const open = (reel: Reel) => {
    // Inside the tap, so a phone lets it play with sound.
    startReel(reel);
    navigate(`/reels?v=${reel.slug}`);
  };

  if (!reels.length) return null;
  return (
    <section className={h.wrap} id="reels">
      <Reveal className={h.head}>
        <div>
          <span className={s.eyebrow}>{t("// REELS")}</span>
          <h2 className={h.title}>{t("Watch what we build.")}</h2>
          <p className={h.lede}>{t("Short videos of the websites, apps and systems we design.")}</p>
        </div>
        <Link to="/reels" className={`btn btn-outline ${h.all}`} onPointerEnter={warmReels} onFocus={warmReels} data-track="home.reels.all">
          {t("Watch all reels")} <span className="kf-arrow" aria-hidden="true">&rarr;</span>
        </Link>
      </Reveal>
      <Reveal>
        <ul className={h.row}>
          {reels.map((reel) => (
            <li key={reel.slug} className={h.card}>
              <ReelTile reel={reel} onOpen={open} named track="home.reels.tile" />
            </li>
          ))}
        </ul>
      </Reveal>
    </section>
  );
}
