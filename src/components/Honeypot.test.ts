import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Honeypot } from "./Honeypot.tsx";

/** The honeypot's attributes, without the class (a CSS-module name, different per file). */
function trapIn(html: string): Record<string, string> {
  const tag = /<input\b[^>]*\bname="website"[^>]*>/.exec(html)?.[0] ?? "";
  const attrs = Object.fromEntries([...tag.matchAll(/([\w-]+)="([^"]*)"/g)].map((m) => [m[1].toLowerCase(), m[2]]));
  delete attrs.class;
  return attrs;
}

describe("Honeypot", () => {
  const html = renderToStaticMarkup(createElement(Honeypot, { value: "", onChange: () => {} }));

  it("is a `website` field a person cannot reach, hear or have filled in for them", () => {
    expect(trapIn(html)).toEqual({ name: "website", tabindex: "-1", autocomplete: "off", "aria-hidden": "true", value: "" });
  });

  // A bot skips `type="hidden"` and `display: none`; the field is clipped by its class instead.
  it("is hidden by its class alone, so it still looks like a field to a script", () => {
    expect(html).toMatch(/\bclass="[^"]+"/);
    expect(html).not.toMatch(/\s(type|hidden|style)=/);
  });

  it("is the newsletter form's field, attribute for attribute", async () => {
    const { MemoryRouter } = await import("react-router-dom");
    const { I18nProvider } = await import("../lib/i18n.tsx");
    const { NewsletterForm } = await import("./NewsletterForm.tsx");
    const form = renderToStaticMarkup(
      createElement(MemoryRouter, null, createElement(I18nProvider, { initialLang: "en", children: createElement(NewsletterForm, { source: "footer" }) })),
    );
    expect(trapIn(form)).toEqual(trapIn(html));
  });
});
