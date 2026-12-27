/**
 * Where a reel can be shared to. Every target is a plain link the visitor's
 * own app or browser opens: nothing is sent from this site, and nobody signs
 * in here.
 */

export type ShareTarget = "whatsapp" | "messenger" | "snapchat" | "telegram" | "facebook" | "x" | "linkedin" | "email";

export const SHARE_NAME: Record<ShareTarget, string> = {
  whatsapp: "WhatsApp",
  messenger: "Messenger",
  snapchat: "Snapchat",
  telegram: "Telegram",
  facebook: "Facebook",
  x: "X",
  linkedin: "LinkedIn",
  email: "Email",
};

/** The address of one reel: the page it is on, plus which reel to open. */
export function reelUrl(origin: string, pathname: string, slug: string): string {
  return `${origin.replace(/\/+$/, "")}${pathname.replace(/\/+$/, "") || "/reels"}?v=${encodeURIComponent(slug)}`;
}

export function shareLink(target: ShareTarget, url: string, text: string): string {
  const u = encodeURIComponent(url);
  const t = encodeURIComponent(text);
  switch (target) {
    case "whatsapp":
      return `https://wa.me/?text=${encodeURIComponent(`${text}\n${url}`)}`;
    case "messenger":
      // Opens the Messenger app. There is no web address for this without a
      // Facebook app ID, so the button is only offered on phones and tablets.
      return `fb-messenger://share/?link=${u}`;
    case "snapchat":
      return `https://www.snapchat.com/share?link=${u}`;
    case "telegram":
      return `https://t.me/share/url?url=${u}&text=${t}`;
    case "facebook":
      return `https://www.facebook.com/sharer/sharer.php?u=${u}`;
    case "x":
      return `https://x.com/intent/tweet?url=${u}&text=${t}`;
    case "linkedin":
      return `https://www.linkedin.com/sharing/share-offsite/?url=${u}`;
    case "email":
      return `mailto:?subject=${t}&body=${encodeURIComponent(`${text}\n\n${url}`)}`;
  }
}

/** Which buttons to show, in order. Messenger only where its app can open. */
export function shareTargets(touch: boolean): ShareTarget[] {
  return touch
    ? ["whatsapp", "messenger", "snapchat", "telegram", "facebook", "x", "linkedin", "email"]
    : ["whatsapp", "snapchat", "telegram", "facebook", "x", "linkedin", "email"];
}
