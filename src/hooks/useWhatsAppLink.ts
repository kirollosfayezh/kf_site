import { isPrivatePath } from "../lib/private-path";
import { useLocation } from "react-router-dom";
import { useI18n } from "../lib/i18n";
import { localePath } from "../lib/seo/urls";
import { useContactInfo } from "../lib/settings";

/**
 * A `wa.me` link to the studio, with an opening message in the visitor's
 * language that names what they were looking at.
 *
 * The number comes from Site settings. The message used to be one English
 * sentence hardcoded next to the number, whatever the page and whatever the
 * language — an Arabic reader tapping "WhatsApp us" under a case study opened
 * a chat that began in English and mentioned nothing about the case study.
 *
 * `topic` is already translated by the caller (it is usually a page title or
 * a `t()` result); the template around it is translated here.
 */
export function useWhatsAppLink(topic?: string): string {
  const { t, lang } = useI18n();
  const { whatsapp } = useContactInfo();
  // Basename-relative, so the language prefix is added back below.
  const { pathname } = useLocation();
  let message = topic
    ? t("Hi KF Tech Solutions, I'm interested in {topic}.").replace("{topic}", topic)
    : t("Hi KF Tech Solutions, I'd like to discuss a software project.");
  // A button with no topic of its own (the floating one, the header, the
  // footer) still says where it was tapped: the message used to be identical
  // from every page, so the reply had to start by asking what they wanted.
  const page = pathname.replace(/\/+$/, "");
  // Never a private link: a client's quote address is the key to the quote,
  // and this text is handed to WhatsApp (see lib/private-path).
  if (!topic && page && !isPrivatePath(page)) message += `\n${t("Page: {page}").replace("{page}", localePath(lang, page))}`;
  return `https://wa.me/${whatsapp}?text=${encodeURIComponent(message)}`;
}
