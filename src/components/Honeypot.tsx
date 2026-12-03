import css from "./Honeypot.module.css";

/**
 * The `website` field no person fills in.
 *
 * The lead forms post straight to the API, so they are what a form-filling
 * bot finds, and such a bot fills every input in the markup. A person never
 * sees this one, never tabs to it and never hears it read out, and the browser
 * is told not to autofill it — so a value in it means a script wrote it. The
 * API drops a submission that carries one while answering as if it had been
 * taken, which tells the bot nothing. Cheaper than a captcha and invisible to
 * everyone it should be.
 *
 * The same field as the newsletter form's, attribute for attribute. The
 * caller keeps the value and sends it as `website` only when there is one, so
 * a person's request is the request it always was.
 */
export function Honeypot({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return (
    <input
      name="website"
      tabIndex={-1}
      autoComplete="off"
      aria-hidden="true"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={css.hp}
    />
  );
}
