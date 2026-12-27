import { useEffect, useRef, useState, type ReactNode } from "react";
import { useI18n } from "../../lib/i18n";
import { SocialIcon } from "../../components/SocialIcon";
import { thumbUrl, type Reel } from "./data";
import { SHARE_NAME, shareLink, shareTargets, type ShareTarget } from "./share";
import v from "./ReelViewer.module.css";

/** Marks the footer's icon set does not have. Same grid, same single colour. */
const messenger = (
  <path d="M12 2C6.36 2 2 6.13 2 11.7c0 2.91 1.2 5.43 3.14 7.17.16.15.26.35.27.57l.05 1.78a.8.8 0 0 0 1.12.71l1.99-.88a.8.8 0 0 1 .53-.04c.91.25 1.88.38 2.9.38 5.64 0 10-4.13 10-9.69C22 6.13 17.64 2 12 2zm6 7.46-2.93 4.66a1.5 1.5 0 0 1-2.17.4l-2.33-1.75a.6.6 0 0 0-.72 0l-3.16 2.4c-.42.32-.97-.19-.69-.63l2.93-4.66a1.5 1.5 0 0 1 2.17-.4l2.33 1.75c.21.16.5.16.72 0l3.16-2.4c.42-.32.97.19.69.63z" />
);
const telegram = (
  <path d="M21.43 3.62 2.9 10.77c-1.27.5-1.26 1.21-.23 1.53l4.75 1.48 1.84 5.63c.22.62.11.86.76.86.5 0 .72-.23 1-.5l2.4-2.33 4.98 3.68c.92.5 1.58.24 1.81-.85l3.27-15.42c.33-1.34-.51-1.95-1.05-1.23zM8.2 13.43l10.07-6.35c.5-.3.96-.14.58.2l-8.62 7.78-.34 3.57-1.69-5.2z" />
);

function Glyph({ target }: { target: ShareTarget }) {
  if (target === "messenger") return <svg width="26" height="26" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">{messenger}</svg>;
  if (target === "telegram") return <svg width="26" height="26" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">{telegram}</svg>;
  if (target === "email") return <Line d={<><rect x="3" y="5" width="18" height="14" rx="2.5" /><path d="M3.5 7.5 12 13l8.5-5.5" /></>} />;
  const name = { whatsapp: "WhatsApp", snapchat: "Snapchat", facebook: "Facebook", x: "X", linkedin: "LinkedIn" }[target] as "WhatsApp" | "Snapchat" | "Facebook" | "X" | "LinkedIn";
  return <SocialIcon name={name} size={target === "x" ? 20 : 26} />;
}

function Line({ d }: { d: ReactNode }) {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {d}
    </svg>
  );
}

interface Props {
  reel: Reel;
  /** The address being shared. */
  url: string;
  onClose: () => void;
}

/**
 * The share popup: a sheet from the bottom on a phone, a card in the middle
 * on a wide screen. Every button is an ordinary link to the visitor's own
 * app; the site sends nothing and asks nobody to sign in.
 */
export function ShareSheet({ reel, url, onClose }: Props) {
  const { t } = useI18n();
  const boxRef = useRef<HTMLDivElement>(null);
  const [copied, setCopied] = useState(false);
  const [touch] = useState(() => window.matchMedia?.("(pointer: coarse)").matches ?? false);
  const title = t(reel.title);
  const canShare = typeof navigator !== "undefined" && typeof navigator.share === "function";

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    boxRef.current?.querySelector<HTMLElement>("a, button")?.focus({ preventScroll: true });
    return () => before?.focus?.({ preventScroll: true });
  }, []);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      // No clipboard permission (an old browser, an embedded view): select
      // the address instead, so it can be copied by hand.
      const field = boxRef.current?.querySelector<HTMLInputElement>("input");
      field?.focus();
      field?.select();
      return;
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2200);
  };

  const more = async () => {
    try {
      await navigator.share({ title, text: title, url });
      onClose();
    } catch {
      /* The visitor closed the system sheet: stay here. */
    }
  };

  return (
    <div
      className={v.shareWrap}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div ref={boxRef} className={v.share} role="dialog" aria-modal="true" aria-label={t("Share this reel")} data-share>
        <span className={v.grab} aria-hidden="true" />
        <header className={v.shareHead}>
          <img className={v.shareThumb} src={thumbUrl(reel)} alt="" width={36} height={64} />
          <div className={v.shareText}>
            <p className={v.shareKicker}>{t("Share this reel")}</p>
            <p className={v.shareTitle}>{title}</p>
          </div>
          <button type="button" className={v.shareClose} onClick={onClose} aria-label={t("Close")}>
            <Line d={<path d="M6 6l12 12M18 6L6 18" />} />
          </button>
        </header>

        <ul className={v.apps}>
          {shareTargets(touch).map((target) => (
            <li key={target}>
              <a
                className={v.app}
                href={shareLink(target, url, title)}
                target={target === "email" || target === "messenger" ? undefined : "_blank"}
                rel="noopener noreferrer"
                data-track={`reels.share.${target}`}
                data-app={target}
              >
                <span className={v.appIcon}>
                  <Glyph target={target} />
                </span>
                <span className={v.appName}>{target === "email" ? t("Email") : SHARE_NAME[target]}</span>
              </a>
            </li>
          ))}
          {canShare && (
            <li>
              <button type="button" className={v.app} onClick={more} data-track="reels.share.more" data-app="more">
                <span className={v.appIcon}>
                  <Line d={<><circle cx="5" cy="12" r="1.4" /><circle cx="12" cy="12" r="1.4" /><circle cx="19" cy="12" r="1.4" /></>} />
                </span>
                <span className={v.appName}>{t("More")}</span>
              </button>
            </li>
          )}
        </ul>

        <div className={v.copyRow}>
          <input className={v.copyField} value={url} readOnly dir="ltr" aria-label={t("Copy link")} onFocus={(e) => e.currentTarget.select()} />
          <button type="button" className={v.copyBtn} onClick={copy} data-track="reels.share.copy">
            {copied ? t("Link copied") : t("Copy link")}
          </button>
        </div>
      </div>
    </div>
  );
}
