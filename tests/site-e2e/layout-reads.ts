import type { Page } from "@playwright/test";

// R7.a: count in the page. Keep Playwright locator measurements outside the interval.
export async function countReads(page: Page) {
  return page.evaluateHandle(() => {
    const reads: string[] = [];
    for (const proto of [
      Element.prototype,
      HTMLElement.prototype,
      Range.prototype,
      window,
    ]) {
      for (const [name, descriptor] of Object.entries(
        Object.getOwnPropertyDescriptors(proto),
      )) {
        const { get, value } = descriptor;
        if (get && /^(offset|client|scroll)/.test(name)) {
          Object.defineProperty(proto, name, {
            ...descriptor,
            get() {
              reads.push(name);
              return get.call(this);
            },
          });
        }
        if (name === "getBoundingClientRect" || name === "getClientRects") {
          Object.defineProperty(proto, name, {
            ...descriptor,
            value() {
              reads.push(name);
              return value.call(this);
            },
          });
        }
      }
    }
    const el = document.body;
    el.getClientRects();
    el.getBoundingClientRect();
    void el.offsetWidth;
    void el.clientWidth;
    void el.scrollTop;
    if (reads.length < 5) throw new Error("Incomplete layout counters");
    reads.length = 0;
    return reads;
  });
}
