import { useId, useState, type FormEvent } from "react";
import { useI18n } from "../lib/i18n";
import { useWhatsAppLink } from "../hooks/useWhatsAppLink";
import { trackConversion } from "../lib/conversions";
import { submitLead } from "../services/leads";
import { ApiError } from "../services/http";
import { Honeypot } from "./Honeypot";
import s from "./CallbackForm.module.css";

/** Digits in any script a phone keyboard produces. */
function digitCount(raw: string): number {
  return (raw.match(/[0-9٠-٩۰-۹]/g) ?? []).length;
}

function timezone(): string | undefined {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || undefined;
  } catch {
    return undefined;
  }
}

/**
 * "Leave your number and we call you": a phone number, an optional name, and
 * nothing else.
 *
 * It exists because of what the visitors from ads actually did. With the live
 * chat on (20–21 Nov 2026), 9 of 28 ad visitors typed their number into it,
 * most of them with only their name as the message — they wanted a call, not
 * a conversation. The full contact form, seven fields with a required email,
 * had never been sent by a real visitor. This asks for the one thing they
 * were willing to give.
 *
 * Deliberately light: a plain `tel` input, with the server reading the number
 * (kf_backend `normalizePhone`, in the country of the device's time zone).
 * The contact page's phone control loads the full numbering metadata, which
 * is too heavy for the hero of a landing page.
 *
 * `topic` is what the visitor was looking at, already translated; it travels
 * with the request so the reply can start from it.
 */
export function CallbackForm({ topic, track, id, className }: { topic?: string; track: string; id?: string; className?: string }) {
  const { t, lang } = useI18n();
  const waLink = useWhatsAppLink(topic);
  const uid = useId();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [website, setWebsite] = useState("");
  const [status, setStatus] = useState<"idle" | "sending" | "sent">("idle");
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (status === "sending") return;
    // Seven digits is the shortest number worth sending; the server decides
    // whether it is a real one.
    if (digitCount(phone) < 7) {
      setError("Please enter your phone number.");
      return;
    }
    setStatus("sending");
    setError(null);
    try {
      await submitLead({
        source: "callback",
        name: name.trim() || undefined,
        phone: phone.trim(),
        page: window.location.pathname,
        lang,
        topic,
        timezone: timezone(),
        website: website || undefined,
      });
      setStatus("sent");
      // After the API accepted it, as for every other form.
      trackConversion("lead");
    } catch (err) {
      setStatus("idle");
      if (err instanceof ApiError && err.code === "INVALID_PHONE") {
        setError("That doesn't look like a valid number. Add the country code, for example +20 or +966.");
      } else {
        setError(err instanceof ApiError ? err.message : "Something went wrong sending your request.");
      }
    }
  }

  if (status === "sent") {
    return (
      <div id={id} className={`${s.card} ${s.sent} ${className ?? ""}`} role="status">
        <span className={s.check} aria-hidden="true">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
            <path d="M20 6 9 17l-5-5" />
          </svg>
        </span>
        <div className={s.sentText}>
          <strong className={s.title}>{t("We have your number. We'll call you.")}</strong>
          <p className={s.note}>{t("We call or message you on WhatsApp, usually within one business day (Sunday–Thursday, Cairo time).")}</p>
          <a href={waLink} target="_blank" rel="noopener noreferrer" className={s.waLink} data-track={`${track}.success.whatsapp`}>
            {t("Or message us on WhatsApp now")} <span className="kf-arrow" aria-hidden="true">&rarr;</span>
          </a>
        </div>
      </div>
    );
  }

  return (
    <form id={id} className={`${s.card} ${className ?? ""}`} onSubmit={onSubmit} noValidate>
      <div className={s.head}>
        <strong className={s.title}>{t("Leave your number and we'll call you.")}</strong>
        <p className={s.note}>{t("No long form. We call or message you on WhatsApp.")}</p>
      </div>
      <div className={s.row}>
        <label className={s.field} htmlFor={`${uid}-phone`}>
          <span className={s.label}>
            {t("Phone / WhatsApp")} <b className={s.req} aria-hidden="true">*</b>
          </span>
          <input
            id={`${uid}-phone`}
            name="phone"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            dir="ltr"
            required
            aria-required="true"
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? `${uid}-error` : undefined}
            value={phone}
            onChange={(e) => {
              setPhone(e.target.value);
              setError(null);
            }}
            className={`${s.input} ${s.phone} ${error ? s.invalid : ""}`}
          />
        </label>
        <label className={s.field} htmlFor={`${uid}-name`}>
          <span className={s.label}>{t("Your name")}</span>
          <input
            id={`${uid}-name`}
            name="name"
            type="text"
            autoComplete="name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={t("Optional")}
            className={s.input}
          />
        </label>
        <button type="submit" disabled={status === "sending"} className={`btn btn-primary ${s.submit}`} data-track={`${track}.submit`}>
          {status === "sending" ? t("Sending…") : t("Call me back")}
        </button>
      </div>
      <Honeypot value={website} onChange={setWebsite} />
      {error && (
        <p id={`${uid}-error`} className={s.error} role="alert">
          {t(error)}
        </p>
      )}
    </form>
  );
}
