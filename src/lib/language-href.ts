import { availableLangs, localePath, switchLanguagePath } from "./seo";
import { cachedContentItem } from "../services/content";
import type { ContentCollection } from "../services/api-types";
import type { Lang } from "./langs";

/** Item pages whose language versions exist only where the item is translated. */
const ITEM_ROUTES: [RegExp, ContentCollection, string][] = [
  [/^\/blog\/([^/?#]+)\/?$/, "blogPosts", "/blog"],
  [/^\/projects\/([^/?#]+)\/?$/, "projects", "/projects"],
];

/**
 * Where the language menu sends a visitor who picks `code` on `pathname`.
 *
 * The same page in that language, except for an article or case study that
 * has no version in it: the language-prefixed URL would be a 404 (the audit
 * found the menu on /blog/software-companies-in-egypt linking to /de/… and
 * /fr/… pages that do not exist), so it goes to that language's blog or
 * projects list instead. The item is read from the content cache, which holds
 * it on the server render and on the client alike, so both write the same link.
 */
export function languageHref(code: Lang, pathname: string): string {
  for (const [route, collection, index] of ITEM_ROUTES) {
    const slug = route.exec(pathname)?.[1];
    if (!slug) continue;
    const item = cachedContentItem(collection, decodeURIComponent(slug));
    if (item && !availableLangs(item).includes(code)) return localePath(code, index);
  }
  return switchLanguagePath(code, pathname);
}
