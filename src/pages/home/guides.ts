import type { Lang } from "../../lib/langs";

/**
 * The guides the homepage links to. English keys: the render site passes
 * every title through t().
 *
 * The homepage is where almost every outside link to the site points, and it
 * linked to no article at all, so the guides buyers search for ("software
 * companies in Egypt", what an app or a website costs) were three clicks away
 * from the only page with any authority. These are plain links with the
 * searched phrase as their text: no cards, no CMS read, nothing to fetch.
 *
 * `langs` names the languages a guide is written in when that is not all four;
 * a guide is left out of a language it has no page in.
 */
export const HOME_GUIDES: readonly { slug: string; title: string; langs?: readonly Lang[] }[] = [
  { slug: "software-companies-in-egypt", title: "Software companies in Egypt: how to choose", langs: ["en", "ar"] },
  { slug: "custom-software-cost-egypt", title: "Custom software cost in Egypt" },
  { slug: "app-development-cost-egypt", title: "Mobile app cost in Egypt" },
  { slug: "company-website-cost-egypt", title: "Company website cost in Egypt" },
  { slug: "pos-cashier-system-for-shops-egypt", title: "Choosing a POS cashier system" },
  { slug: "inventory-management-system-egypt", title: "Inventory management systems" },
  { slug: "clinic-management-system-egypt", title: "Clinic management software" },
  { slug: "hire-egyptian-software-company-from-gulf", title: "Hiring an Egyptian software company from the Gulf" },
];

export const guidesIn = (lang: Lang) => HOME_GUIDES.filter((g) => !g.langs || g.langs.includes(lang));
