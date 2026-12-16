import { useEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent } from "react";
import { Link } from "react-router-dom";
import type { CountryCode } from "libphonenumber-js/max";
import { useI18n } from "../lib/i18n";
import { useFaqSchema } from "../components/Seo";
import { pick } from "../lib/content-helpers";
import { useContentList } from "../hooks/useContent";
import { FALLBACK_FAQS } from "../lib/fallback-content";
import { Reveal } from "../components/Reveal";
import { useContactInfo } from "../lib/settings";
import { useWhatsAppLink } from "../hooks/useWhatsAppLink";
import { trackConversion } from "../lib/conversions";
import { submitLead } from "../services/leads";
import { defaultCountry, guessCountry, readPhone, rememberCountry } from "../lib/phone";
import { PhoneField } from "../components/PhoneField";
import { CallbackForm } from "../components/CallbackForm";
import { Honeypot } from "../components/Honeypot";
import { Caret } from "../components/Caret";
import { useScene } from "../motion/gsap";
import { BUDGET_BANDS, budgetLabel } from "./home/gulf";
import { ApiError } from "../services/http";
import s from "../styles/sections.module.css";
import c from "./Contact.module.css";
import cl from "./ContactCursor.module.css";

const PROJECT_TYPES = ["Custom software", "Website / web app", "Mobile application", "Business system / POS", "Automation / AI", "Other"];

interface FormState {
  name: string;
  company: string;
  email: string;
  phone: string;
  ptype: string;
  budget: string;
  message: string;
}

const EMPTY: FormState = { name: "", company: "", email: "", phone: "", ptype: "", budget: "", message: "" };

/**
 * The h1 as word masks (the SplitWords markup: `.kf-w > .kf-wi`), each word
 * carrying its index as `--i` for the CSS stagger in ContactCursor.module.css.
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

export function Contact() {
  const { t, lang } = useI18n();
  const { phone, email } = useContactInfo();
  const waLink = useWhatsAppLink();
  const [form, setForm] = useState<FormState>(EMPTY);
  const [website, setWebsite] = useState("");
  const [errors, setErrors] = useState<Partial<Record<keyof FormState, boolean>>>({});
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [openFaq, setOpenFaq] = useState(-1);
  // The phone's country starts from the language, as the build knows it, and
  // becomes the visitor's guess after mount (time zone, then browser
  // language). The budget labels read the guess too, so the prerendered page
  // shows dollars only and a visitor in Saudi Arabia or the UAE sees the
  // riyal or dirham equivalent once hydrated.
  const [country, setCountry] = useState<CountryCode>(() => defaultCountry(lang));
  const [guessed, setGuessed] = useState<CountryCode | undefined>(undefined);
  useEffect(() => {
    const cc = guessCountry(lang);
    setCountry(cc);
    setGuessed(cc);
  }, [lang]);
  const [phoneTouched, setPhoneTouched] = useState(false);
  const phoneRef = useRef<HTMLInputElement>(null);
  const phoneState = useMemo(() => readPhone(form.phone, country), [form.phone, country]);

  const faqs = useContentList("faqs");
  const faqItems = useMemo(
    () =>
      faqs.data && faqs.data.length > 0
        ? faqs.data.map((f) => ({ q: pick(f.title, lang), a: pick(f.body ?? f.summary, lang) }))
        : FALLBACK_FAQS.map((f) => ({ q: t(f.q), a: t(f.a) })),
    [faqs.data, lang, t],
  );
  useFaqSchema(faqItems);

  function onField<K extends keyof FormState>(key: K, value: string) {
    setForm((f) => ({ ...f, [key]: value }));
    setErrors((e) => ({ ...e, [key]: false }));
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const nextErrors: Partial<Record<keyof FormState, boolean>> = {};
    if (!form.name.trim()) nextErrors.name = true;
    // One way to answer is enough: an email, or a number we can call. A
    // typed email still has to look like one, and a typed number be real.
    const hasEmail = form.email.trim() !== "";
    if (hasEmail ? !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim()) : !phoneState.valid) nextErrors.email = true;
    if (!form.message.trim()) nextErrors.message = true;
    if (form.phone.trim() && !phoneState.valid) nextErrors.phone = true;
    if (Object.keys(nextErrors).length) {
      setErrors(nextErrors);
      if (nextErrors.phone) setPhoneTouched(true);
      return;
    }

    setSubmitting(true);
    setSubmitError(null);
    try {
      await submitLead({
        source: "contact",
        name: form.name,
        email: form.email.trim() || undefined,
        // E.164, so the CRM files the number under its country.
        phone: phoneState.e164 ?? (form.phone.trim() || undefined),
        company: form.company || undefined,
        projectType: form.ptype || undefined,
        budget: form.budget || undefined,
        message: form.message,
        website: website || undefined,
      });
      setSubmitted(true);
      if (phoneState.valid && phoneState.country) rememberCountry(phoneState.country);
      // Reported here, after the API accepted it — not on the button.
      trackConversion("lead");
    } catch (err) {
      const message = err instanceof ApiError ? err.message : "Something went wrong sending your request.";
      setSubmitError(message);
    } finally {
      setSubmitting(false);
    }
  }

  // Motion (GSAP, after idle; nothing under reduced motion): the ways to
  // reach us pop in one after another when they scroll into view. Transform
  // only, so nothing is ever hidden; left alone if already on screen when
  // the layer arrives, and cleared afterwards so hover styles own the cards.
  const cardsRef = useRef<HTMLDivElement>(null);
  useScene(cardsRef, ({ gsap, ScrollTrigger }, root) => {
    if (root.getBoundingClientRect().top < window.innerHeight) return;
    const cards = root.children;
    // The turn mirrors in Arabic, like everything else that has a side.
    const from = { y: 30, rotate: document.documentElement.dir === "rtl" ? 2 : -2 };
    const tween = gsap.fromTo(
      cards,
      from,
      { y: 0, rotate: 0, duration: 0.7, stagger: 0.08, ease: "back.out(1.6)", clearProps: "transform", paused: true, immediateRender: false },
    );
    ScrollTrigger.create({ trigger: root, start: "top bottom+=160", once: true, onEnter: () => void gsap.set(cards, from) });
    ScrollTrigger.create({ trigger: root, start: "top 88%", once: true, onEnter: () => void tween.play() });
  }, [lang]);

  return (
    <div>
      <section className={s.pageHero}>
        <div className={s.pageHeroGlow} aria-hidden="true" />
        <div className={`${s.pageHeroInner} ${c.grid}`}>
          <Reveal>
            <nav aria-label={t("Breadcrumb")} className={s.breadcrumb}>
              <Link to="/" style={{ color: "var(--text3)" }}>{t("Home")}</Link> / <span style={{ color: "var(--brand-text)" }}>{t("Contact")}</span>
            </nav>
            <h1 className={`${s.pageTitle} ${cl.rise}`}>
              <RiseWords text={t("Tell us about your project.")} />
            </h1>
            <p className={s.pageLede}>{t("Share a few details and we'll get back to you with next steps — usually within one business day (Sunday–Thursday, Cairo time). Prefer to talk now? Reach us directly.")}</p>

            {/* First on the page: the offer popup and most "Get a quote"
                buttons lead here, and a number is all most visitors leave. */}
            <CallbackForm track="contact.callback" />

            <div ref={cardsRef} className={c.contactCards}>
              <a href={waLink} target="_blank" rel="noopener noreferrer" className={c.contactCard} data-track="contact.whatsapp">
                <span className={c.contactIcon} style={{ background: "rgba(37,211,102,.14)" }}>
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="#25D366">
                    <path d="M12 2a10 10 0 00-8.6 15l-1.3 4.7 4.8-1.3A10 10 0 1012 2zm5.8 14.2c-.2.7-1.4 1.3-2 1.4-.5.1-1.2.1-1.9-.1-.4-.1-1-.3-1.7-.6-3-1.3-4.9-4.3-5-4.5-.2-.2-1.2-1.6-1.2-3s.7-2.1 1-2.4c.3-.3.6-.4.8-.4h.6c.2 0 .4 0 .6.5l.9 2.1c.1.2.1.4 0 .6l-.4.6-.4.4c-.1.1-.3.3-.1.6.2.3.8 1.3 1.7 2.1 1.2 1 2.1 1.4 2.4 1.5.3.1.5.1.7-.1l.9-1c.2-.3.4-.2.7-.1l2 1c.3.1.5.2.5.4.1.2.1.9-.1 1.5z" />
                  </svg>
                </span>
                <span>
                  <span className={c.contactLabel}>{t("WhatsApp")}</span>
                  <span className={c.contactValue} dir="ltr">{phone}</span>
                </span>
              </a>
              <Link to="/book" data-track="contact.book-call" className={c.contactCard}>
                <span className={c.contactIcon} style={{ background: "rgba(34,199,232,.12)" }}>
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="var(--accent)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <rect x="3" y="4" width="18" height="18" rx="2" />
                    <path d="M16 2v4M8 2v4M3 10h18M8 14h.01M12 14h.01M16 14h.01" />
                  </svg>
                </span>
                <span>
                  <span className={c.contactLabel}>{t("Book a call")}</span>
                  <span className={c.contactValue}>{t("Pick a time — we call you on WhatsApp")}</span>
                </span>
              </Link>
              <a href={`mailto:${email}`} className={c.contactCard} data-track="contact.email">
                <span className={c.contactIcon} style={{ background: "rgba(252, 109, 58,.1)" }}>
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="var(--brand-text)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <rect x="3" y="5" width="18" height="14" rx="2" />
                    <path d="M3 7l9 6 9-6" />
                  </svg>
                </span>
                <span>
                  <span className={c.contactLabel}>{t("Email")}</span>
                  <span className={c.contactValue} dir="ltr">{email}</span>
                </span>
              </a>
              <div className={c.contactCard}>
                <span className={c.contactIcon} style={{ background: "rgba(248, 15, 133,.1)" }}>
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="var(--brand-pink)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M21 10c0 6-9 12-9 12s-9-6-9-12a9 9 0 0118 0z" />
                    <circle cx="12" cy="10" r="3" />
                  </svg>
                </span>
                <span>
                  <span className={c.contactLabel}>{t("Based in")}</span>
                  <span className={c.contactValue}>{t("Cairo, Egypt · remote delivery to the Gulf and worldwide")}</span>
                </span>
              </div>
            </div>
          </Reveal>

          <Reveal as="form" onSubmit={onSubmit} noValidate className={c.formCard}>
            {submitted ? (
              <div role="status" className={c.successState}>
                <span className={c.successIcon}>
                  <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M20 6L9 17l-5-5" />
                  </svg>
                </span>
                <h2 className={c.successTitle}>{t("Request sent")}</h2>
                <p className={c.successDesc}>{t("Thanks for reaching out. We'll review your project and get back to you shortly.")}</p>
              </div>
            ) : (
              <>
                <div className={c.fieldsGrid}>
                  <label className={`${c.field} ${cl.field}`}>
                    <span className={c.fieldLabel}>{t("Name *")}<Caret still className={cl.caret} /></span>
                    <input
                      name="name"
                      type="text"
                      value={form.name}
                      onChange={(e) => onField("name", e.target.value)}
                      aria-invalid={!!errors.name}
                      placeholder={t("Your name")}
                      className={`${c.input} ${errors.name ? c.inputInvalid : ""}`}
                    />
                    <span className={`kf-rail ${cl.rail}`} aria-hidden="true" />
                    {errors.name && <span className={c.errorText}>{t("Please enter your name.")}</span>}
                  </label>
                  <label className={`${c.field} ${cl.field}`}>
                    <span className={c.fieldLabel}>{t("Company")}<Caret still className={cl.caret} /></span>
                    <input
                      name="company"
                      type="text"
                      value={form.company}
                      onChange={(e) => onField("company", e.target.value)}
                      placeholder={t("Optional")}
                      className={c.input}
                    />
                    <span className={`kf-rail ${cl.rail}`} aria-hidden="true" />
                  </label>
                  <label className={`${c.field} ${cl.field}`}>
                    <span className={c.fieldLabel}>{t("Email")}<Caret still className={cl.caret} /></span>
                    <input
                      name="email"
                      type="email"
                      value={form.email}
                      onChange={(e) => onField("email", e.target.value)}
                      aria-invalid={!!errors.email}
                      placeholder="you@company.com"
                      className={`${c.input} ${errors.email ? c.inputInvalid : ""}`}
                    />
                    <span className={`kf-rail ${cl.rail}`} aria-hidden="true" />
                    {errors.email && (
                      <span className={c.errorText}>{t(form.email.trim() ? "Enter a valid email." : "Enter an email or a phone number.")}</span>
                    )}
                  </label>
                  {/* The booking page's phone control: the country is guessed,
                      and the number is checked against its numbering plan. */}
                  <div className={`${c.phoneCell} ${cl.phone}`}>
                    <PhoneField
                      id="kf-contact-phone"
                      size="lg"
                      required={false}
                      hint="An email or a number is enough. With a number, we reply on WhatsApp."
                      value={form.phone}
                      country={country}
                      state={phoneState}
                      showError={!!errors.phone || (phoneTouched && phoneState.complete)}
                      lang={lang}
                      t={t}
                      inputRef={phoneRef}
                      onChange={(v) => {
                        onField("phone", v);
                        const next = readPhone(v, country);
                        if (next.country && next.country !== country && (v.trim().startsWith("+") || v.trim().startsWith("00") || next.valid)) {
                          setCountry(next.country);
                        }
                      }}
                      onCountryChange={(cc) => {
                        setCountry(cc);
                        phoneRef.current?.focus();
                      }}
                      onBlur={() => {
                        if (form.phone.trim()) setPhoneTouched(true);
                        if (phoneState.valid) onField("phone", phoneState.display);
                      }}
                    />
                  </div>
                  <label className={`${c.field} ${cl.field}`}>
                    <span className={c.fieldLabel}>{t("Project type")}<Caret still className={cl.caret} /></span>
                    <select name="ptype" value={form.ptype} onChange={(e) => onField("ptype", e.target.value)} className={c.input}>
                      <option value="">{t("Select...")}</option>
                      {PROJECT_TYPES.map((p) => (
                        <option key={p} value={p}>{t(p)}</option>
                      ))}
                    </select>
                    <span className={`kf-rail ${cl.rail}`} aria-hidden="true" />
                  </label>
                  <label className={`${c.field} ${cl.field}`}>
                    <span className={c.fieldLabel}>{t("Budget range")}<Caret still className={cl.caret} /></span>
                    <select name="budget" value={form.budget} onChange={(e) => onField("budget", e.target.value)} className={c.input}>
                      <option value="">{t("Select...")}</option>
                      {BUDGET_BANDS.map((b) => (
                        <option key={b.value} value={b.value}>{budgetLabel(b.value, guessed, lang, t)}</option>
                      ))}
                    </select>
                    <span className={`kf-rail ${cl.rail}`} aria-hidden="true" />
                  </label>
                </div>

                <label className={`${c.field} ${cl.field}`} style={{ marginTop: 16 }}>
                  <span className={c.fieldLabel}>{t("Project description *")}<Caret still className={cl.caret} /></span>
                  <textarea
                    name="message"
                    rows={4}
                    value={form.message}
                    onChange={(e) => onField("message", e.target.value)}
                    aria-invalid={!!errors.message}
                    placeholder={t("What are you trying to build?")}
                    className={`${c.input} ${c.textarea} ${errors.message ? c.inputInvalid : ""}`}
                  />
                  <span className={`kf-rail ${cl.rail}`} aria-hidden="true" />
                  {errors.message && <span className={c.errorText}>{t("Tell us a little about your project.")}</span>}
                </label>

                <Honeypot value={website} onChange={setWebsite} />
                <button type="submit" disabled={submitting} className={`btn btn-primary ${c.submitBtn}`}>
                  {submitting ? t("Sending…") : t("Send Project Request")} <span className="kf-arrow" aria-hidden="true">&rarr;</span>
                </button>
                {submitError && <p className={c.formError}>{t(submitError)}</p>}
                <p className={c.formNote}>{t("We'll never share your details. Typical reply within one business day (Sunday–Thursday, Cairo time).")}</p>
              </>
            )}
          </Reveal>
        </div>
      </section>

      <section className={s.sectionNarrow}>
        <Reveal className={s.headCenter}>
          <span className={s.eyebrow}>{t("// FAQ")}</span>
          <h2 className={s.h2sm}>{t("Common questions.")}</h2>
        </Reveal>
        <div className={s.faqList}>
          {faqItems.map((f, i) => (
            <Reveal key={f.q} className={s.faqItem}>
              {/* Answers stay in the DOM (hidden) so a crawler reads them;
                  the schema is built from the same list — see Home.tsx. */}
              <button
                type="button"
                className={s.faqQ}
                aria-expanded={openFaq === i}
                aria-controls={`faq-${i}`}
                onClick={() => setOpenFaq((cur) => (cur === i ? -1 : i))}
              >
                <span>{f.q}</span>
                <span className={`${s.faqChevron} ${openFaq === i ? s.faqChevronOpen : ""}`} aria-hidden="true">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="var(--brand-text)" strokeWidth="2" strokeLinecap="round">
                    <path d="M6 9l6 6 6-6" />
                  </svg>
                </span>
              </button>
              <p id={`faq-${i}`} className={s.faqA} hidden={openFaq !== i}>{f.a}</p>
            </Reveal>
          ))}
        </div>
      </section>
    </div>
  );
}
