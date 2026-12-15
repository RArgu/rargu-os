import { expect, test } from "../e2e/helpers";

const castle = '[data-win="castlesiege"] .bar';

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("html")).toHaveClass(/\bsheet\b/);
});

test("D8 every bar has four decorative SVGs and keeps its button names", async ({
  page,
}) => {
  const windows = page.locator("[data-win]");
  await expect(windows).toHaveCount(9);
  for (const win of await windows.all()) {
    const title = win.locator("h2");
    const name =
      (await title.getAttribute("aria-label")) ?? (await title.innerText());
    const bar = win.locator(".bar");
    await expect(bar.locator(".home, .expand")).toHaveText(["", ""]);
    await expect(bar.locator(".home")).toHaveAccessibleName(
      `Send ${name} home`,
    );
    await expect(bar.locator(".expand")).toHaveAccessibleName(`Expand ${name}`);
    await expect(bar.locator("svg.grip")).toBeVisible();
    await expect(bar.locator(".home svg")).toBeVisible();
    await expect(bar.locator(".expand svg")).toHaveCount(2);
    await expect(
      bar.locator(
        'svg[aria-hidden="true"][focusable="false"][shape-rendering="crispEdges"][fill="currentColor"]',
      ),
    ).toHaveCount(4);
  }
});

test("D8, R15.a reduced motion swaps the two icons by the next frame", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const button = page.locator(castle + " .expand");
  const [expand, restore] = await button
    .locator("svg")
    .evaluateAll((icons) => icons.map((icon) => icon.innerHTML));
  expect(restore).not.toEqual(expand);
  await expect(button.locator("svg:visible")).toHaveCount(1);
  await expect(button.locator("svg").first()).toBeVisible();
  for (const [name, drawing] of [
    ["Restore CastleSiege", restore],
    ["Expand CastleSiege", expand],
  ]) {
    const state = await button.evaluate(async (el: HTMLButtonElement) => {
      el.click();
      await new Promise(requestAnimationFrame);
      return {
        name: el.getAttribute("aria-label"),
        visible: [...el.querySelectorAll("svg")]
          .filter((svg) => svg.getClientRects().length)
          .map((svg) => svg.innerHTML),
        animations: el.getAnimations({ subtree: true }).length,
      };
    });
    expect(state).toEqual({ name, visible: [drawing], animations: 0 });
  }
});

test("D8 a pointer press moves the icon down one pixel immediately", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "Mouse press");
  const home = page.locator(castle + " .home");
  const icon = home.locator("svg");
  await home.hover();
  await expect(icon).toHaveCSS("translate", "none");
  await page.mouse.down();
  const pressed = await icon.evaluate((svg) => getComputedStyle(svg).translate);
  await page.mouse.up();
  expect(pressed).toBe("0px 1px");
  await expect(icon).toHaveCSS("translate", "none");
});
