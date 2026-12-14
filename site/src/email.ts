// R4: the two parts stay separate until the page starts.
export const addressOf = (a: HTMLElement): string =>
  `${a.dataset.u ?? ""}@${a.dataset.d ?? ""}`;

export function initMail(root: ParentNode = document): void {
  for (const a of root.querySelectorAll<HTMLAnchorElement>("a[data-mail]")) {
    if (!a.dataset.u || !a.dataset.d) continue;
    a.href = `mailto:${addressOf(a)}`;
    a.hidden = false;
  }
}
