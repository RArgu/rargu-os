import { expect } from "@playwright/test";

/** 021 R2: exactly three links: Resume over both columns, then GitHub and
 * LinkedIn side by side with equal widths. */
export function expectLinks(
  cta: { t: string; top: number; left: number; w: number }[],
) {
  expect(cta.map((x) => x.t)).toEqual(["Resume ↗", "GitHub", "LinkedIn"]);
  const [resume, github, linkedin] = cta;
  const near = (x: number, y: number) =>
    expect(Math.abs(x - y)).toBeLessThanOrEqual(1);
  near(github.top, linkedin.top);
  expect(github.top).toBeGreaterThan(resume.top);
  near(resume.left, github.left);
  near(github.w, linkedin.w);
  expect(linkedin.left).toBeGreaterThan(github.left + github.w);
  near(resume.left + resume.w, linkedin.left + linkedin.w);
}
