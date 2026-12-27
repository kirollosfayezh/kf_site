import { useI18n } from "../../lib/i18n";
import { clock, thumbUrl, type Reel } from "./data";
import { warmReels } from "./preload";
import c from "./ReelTile.module.css";

interface Props {
  reel: Reel;
  onOpen: (reel: Reel) => void;
  /** Load the picture at once (the first few on screen) rather than as it nears the screen. */
  eager?: boolean;
  /** False draws the tile without its picture (a grid nobody is looking at yet). */
  picture?: boolean;
  /** Show the title at every size (wider cards). */
  named?: boolean;
  track?: string;
}

/** One reel as a tile. A thumbnail, never the video: nothing heavier loads until a tap. */
export function ReelTile({ reel, onOpen, eager = false, picture = true, named = false, track = "reels.tile" }: Props) {
  const { t } = useI18n();
  const title = t(reel.title);
  return (
    <button
      type="button"
      className={`${c.tile} ${named ? c.named : ""}`}
      style={{ backgroundColor: reel.bg }}
      onClick={() => onOpen(reel)}
      onPointerEnter={warmReels}
      onTouchStart={warmReels}
      onFocus={warmReels}
      aria-label={`${t("Play")}: ${title}`}
      data-cursor={t("Play")}
      data-track={track}
    >
      {picture && <img className={c.thumb} src={thumbUrl(reel)} alt="" width={360} height={640} loading={eager ? "eager" : "lazy"} decoding="async" />}
      <span className={c.shade} aria-hidden="true" />
      <span className={c.play} aria-hidden="true">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
          <path d="M8 5.5v13a1 1 0 001.5.86l10.5-6.5a1 1 0 000-1.72L9.5 4.64A1 1 0 008 5.5z" />
        </svg>
      </span>
      <span className={c.badge} aria-hidden="true">{reel.lang === "ar" ? "AR" : "EN"}</span>
      <span className={c.foot} aria-hidden="true">
        <span className={c.name}>{title}</span>
        <span className={c.dur} dir="ltr">{clock(reel.duration)}</span>
      </span>
      <span className={c.live} aria-hidden="true" />
    </button>
  );
}
