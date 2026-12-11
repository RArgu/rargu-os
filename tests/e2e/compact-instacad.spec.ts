// Spec 016 (Codex #5): the InstaCAD window on a phone (390 × 844, touch):
// the card's link brings it into the view, and a tap on Run plays the clip.
import { expect, test } from "./helpers";
import { sheet } from "./sheet-base";

test("016 R3.b on a phone the card's InstaCAD link shows the window; a tap on Run plays it", async ({
  page,
}) => {
  await page.goto(sheet());
  await expect(page.locator("#world")).toHaveAttribute("style", /scale\(/);
  await page.locator("#card button[aria-expanded]").tap();
  await page
    .locator("#card")
    .getByRole("button", { name: /InstaCAD/ })
    .tap();
  const win = page.locator('[data-win="instacad"]');
  await expect(win).toBeFocused();
  const run = win.locator(".ic-run");
  await expect(run).toBeInViewport();
  const place = await win.evaluate((w) => (w as HTMLElement).style.transform);
  await run.tap();
  await expect
    .poll(
      () =>
        win
          .locator("video")
          .evaluate((v) => (v as HTMLVideoElement).currentTime),
      { timeout: 15_000 },
    )
    .toBeGreaterThan(0.3);
  // a tap on the button is not a drag of the window
  expect(await win.evaluate((w) => (w as HTMLElement).style.transform)).toBe(
    place,
  );
});
