import { expect, type Page } from "@playwright/test";

const EMAIL = /[\w.+-]+@[\w-]+\.[a-z]{2,}|data-mail|mailto:/i;
// a "+" and 8 or more digits, 3-3-4 digits with separators, or 10 digits in a row
const PHONE =
  /\btel:|\+\d(?:[ ().-]*\d){7,}|(?<!\d)\(?\d{3}\)?[ .-]\d{3}[ .-]\d{4}(?!\d)|(?<!\d)\d{10}(?!\d)/i;

export function expectNoContact(text: string) {
  expect(text).not.toMatch(EMAIL);
  expect(text).not.toMatch(PHONE);
}

/** 021 R1: the text, metadata and links of the page in the browser. */
export async function expectNoContactOnPage(page: Page) {
  const pick = (css: string, name: string) =>
    page
      .locator(css)
      .evaluateAll((els, n) => els.map((e) => e.getAttribute(n)), name);
  const parts = [
    // per element, so digits of neighbours do not join into a false number
    ...(await page
      .locator("body *:not(script):not(style)")
      .evaluateAll((els) =>
        els.flatMap((e) =>
          [...e.childNodes]
            .filter((n) => n.nodeType === 3)
            .map((n) => n.textContent),
        ),
      )),
    ...(await pick("meta[content]", "content")),
    ...(await pick("a[href]", "href")),
  ];
  expect(parts.length).toBeGreaterThan(10);
  expectNoContact(parts.join("\n"));
}
