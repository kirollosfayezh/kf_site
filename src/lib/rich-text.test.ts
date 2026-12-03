import { createElement, Fragment } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { renderRichText } from "./rich-text.tsx";

const html = (md: string) => renderToStaticMarkup(createElement(Fragment, null, ...renderRichText(md).blocks));

describe("renderRichText lists", () => {
  it("keeps a hard-wrapped item's next lines inside the item", () => {
    const out = html("- **Whether items have variants.** Clothing has sizes. Phones have\n  serial numbers and IMEIs.\n- Second item");
    expect(out).toBe(
      "<ul><li><strong>Whether items have variants.</strong> Clothing has sizes. Phones have serial numbers and IMEIs.</li><li>Second item</li></ul>",
    );
  });

  it("keeps a numbered list in one <ol> when its items wrap", () => {
    const out = html("1. First step that is long\n   and wraps here.\n2. Second step\n   also wraps.\n3. Third");
    expect(out).toBe("<ol><li>First step that is long and wraps here.</li><li>Second step also wraps.</li><li>Third</li></ol>");
  });

  it("continues numbering when a blank line splits a numbered list", () => {
    expect(html("1. One\n\n2. Two")).toBe("<ol><li>One</li></ol><ol start=\"2\"><li>Two</li></ol>");
  });

  it("does not swallow a heading, table, quote or new paragraph after a list", () => {
    const out = html("- Item\n## Next\n\nParagraph text.");
    expect(out).toBe('<ul><li>Item</li></ul><h2 id="next">Next</h2><p>Paragraph text.</p>');
  });

  it("still splits an unordered list from a following ordered one", () => {
    expect(html("- a\n1. b")).toBe("<ul><li>a</li></ul><ol><li>b</li></ol>");
  });
});

describe("renderRichText site links", () => {
  const inLang = async (lang: "en" | "ar" | "de", md: string) => {
    const { MemoryRouter } = await import("react-router-dom");
    const { I18nProvider } = await import("./i18n.tsx");
    return renderToStaticMarkup(
      createElement(
        MemoryRouter,
        { basename: lang === "en" ? undefined : `/${lang}`, initialEntries: [lang === "en" ? "/" : `/${lang}`] },
        createElement(I18nProvider, { initialLang: lang, enabled: ["en", "ar", "de", "fr"], children: renderRichText(md).blocks }),
      ),
    );
  };

  it("keeps a country-page link in the reader's language where the page exists", async () => {
    expect(await inLang("ar", "See [the UAE page](/uae).")).toContain('href="/ar/uae"');
  });

  it("sends a German reader to the English country page, which is the only one", async () => {
    const out = await inLang("de", "Siehe [VAE](/uae) und [Leistungen](/services/automation).");
    expect(out).toContain('<a href="/uae" hrefLang="en">VAE</a>');
    expect(out).toContain('href="/de/services/automation"');
  });

  it("routes a path with one leading slash, query and anchor included", async () => {
    expect(await inLang("ar", "See [pricing](/services/pos?tab=plans#pricing).")).toContain('<a href="/ar/services/pos?tab=plans#pricing"');
  });

  it("does not take a path that a browser would read as another site for one of ours", async () => {
    for (const target of ["//evil.example/x", "/\\evil.example/x", "///evil.example", "/\\/evil.example"]) {
      const md = `See [our prices](${target}).`;
      expect(await inLang("ar", md), target).toBe(`<p>${md}</p>`);
    }
  });
});

describe("renderRichText link targets", () => {
  it("links a web address in a new tab, whatever the case of its scheme", () => {
    expect(html("[Docs](https://example.com/a?b=1) and [old](HTTP://example.com)")).toBe(
      '<p><a href="https://example.com/a?b=1" target="_blank" rel="noopener noreferrer">Docs</a> and ' +
        '<a href="HTTP://example.com" target="_blank" rel="noopener noreferrer">old</a></p>',
    );
  });

  it("links an email address, a phone number and an anchor on the page", () => {
    expect(html("[Write](mailto:hello@kf.test), [call](tel:+201000000000) or [go up](#pricing)")).toBe(
      '<p><a href="mailto:hello@kf.test">Write</a>, <a href="tel:+201000000000">call</a> or <a href="#pricing">go up</a></p>',
    );
  });

  it("leaves every other target as the text that was typed, never a link", () => {
    const targets = [
      "javascript:alert(document.cookie)",
      "JaVaScRiPt:alert(1)",
      "data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==",
      "vbscript:msgbox(1)",
      "file:///etc/passwd",
      "ftp://files.example/x",
      "intent://scan/#Intent;scheme=zxing;end",
      "\\\\evil.example/x",
      "evil.example/x",
      "./relative",
      "?q=1",
    ];
    for (const target of targets) {
      const md = `Read [the guide](${target}) first.`;
      const out = html(md);
      expect(out, target).not.toContain("<a");
      expect(out, target).toBe(`<p>${md}</p>`);
    }
  });

  it("applies inside lists, tables, quotes and headings too", () => {
    const bad = "[x](javascript:alert(1))";
    const out = html(`## ${bad}\n\n- ${bad}\n\n> ${bad}\n\n| a |\n| - |\n| ${bad} |`);
    expect(out).not.toContain("<a");
    expect(out).not.toContain("href");
  });
});
