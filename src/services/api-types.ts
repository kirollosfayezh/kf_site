/** Mirrors kf_backend/functions/src/shared/http/api-response.ts and shared/types.ts */

export interface ApiErrorItem {
  code: string;
  message: string;
}

export interface ApiEnvelope<T> {
  success: boolean;
  data: T | null;
  errors: ApiErrorItem[];
  message: string | null;
}

export type LeadSource = "contact" | "campaign" | "callback";
export type LeadStatus = "new" | "contacted" | "won" | "lost";

/**
 * A full form (`contact`, `campaign`) sends a name, a message and an email or
 * a phone number. The short "call me back" form (`callback`) sends a phone
 * number, an optional name, and where it was sent from.
 */
export interface LeadPayload {
  source: LeadSource;
  name?: string;
  email?: string;
  phone?: string;
  company?: string;
  projectType?: string;
  budget?: string;
  message?: string;
  /** Call-back form: the page it was sent from, its language and subject. */
  page?: string;
  lang?: string;
  topic?: string;
  /** The device's time zone, so the server can read a number typed without a country code. */
  timezone?: string;
  /** This browser's id, so the lead is linked to what the person browsed. */
  visitorId?: string;
  /** The honeypot (components/Honeypot): only ever set by a bot, and the API drops a lead that has it. */
  website?: string;
}

export interface Lead extends LeadPayload {
  status: LeadStatus;
  createdAt: string;
  updatedAt: string;
}

export interface LocalizedText {
  en: string;
  ar: string;
  /** Optional so existing documents, which predate these two, still type. */
  de?: string;
  fr?: string;
}

export interface ContentItem {
  id: string;
  slug: string;
  published: boolean;
  order: number;
  title: LocalizedText;
  summary?: LocalizedText;
  body?: LocalizedText;
  media?: string[];
  meta?: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

export type ContentCollection =
  | "projects"
  | "services"
  | "solutions"
  | "testimonials"
  | "faqs"
  | "blogPosts"
  | "aboutSections"
  | "legalPages"
  | "promos"
  // The country pages (/saudi-arabia, /uae, /gulf).
  | "markets";

/** Marketing tags configured on the dashboard's Marketing screen. */
export interface TrackingSettings {
  gtmId?: string;
  googleAnalyticsId?: string;
  googleAdsId?: string;
  googleAdsLabel?: string;
  metaPixelId?: string;
  tiktokPixelId?: string;
  snapchatPixelId?: string;
  linkedinPartnerId?: string;
  linkedinConversionId?: string;
  clarityId?: string;
  events?: Record<string, boolean>;
  respectDnt?: boolean;
  consentMode?: boolean;
  debug?: boolean;
}

export interface SiteSettings {
  siteName: string;
  tagline: LocalizedText;
  logoUrl?: string;
  brandColors: string[];
  languages: { code: string; label: string; enabled: boolean }[];
  defaultLanguage: string;
  seo: { defaultTitle: string; defaultDescription: string };
  pixels: TrackingSettings;
  contact: { email?: string; phone?: string; whatsapp?: string };
  /** Profile URLs (X is stored as a handle) edited in Site settings. */
  social?: {
    facebook?: string;
    instagram?: string;
    linkedin?: string;
    x?: string;
    github?: string;
    youtube?: string;
    tiktok?: string;
    snapchat?: string;
  };
  /** The brand facts the Organization schema and llms.txt state (Site settings → Brand identity). */
  brand?: BrandIdentity;
  updatedAt: string;
}

/** Aliases per language; the full name itself is fixed in the site. */
export interface BrandNames {
  en: string[];
  ar: string[];
  de: string[];
  fr: string[];
}

export interface BrandIdentity {
  alternateNames: BrandNames;
  /** `2020`, or a fuller ISO date. */
  foundingDate: string;
  /** The founder's personal profiles — they describe the Person node, not the company. */
  founderProfiles: string[];
  /** Directories and other company profiles that have no footer icon. */
  profiles: string[];
  notAffiliatedWith: { name: string; url: string }[];
}
