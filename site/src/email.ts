// R4: the two parts stay separate until the page starts.
export const addressOf = (a: HTMLElement): string =>
  `${a.dataset.u ?? ""}@${a.dataset.d ?? ""}`;

export function mailtoHref(root: ParentNode = document): string {
  const a = root.querySelector<HTMLElement>("a[data-mail]");
  return a ? `mailto:${addressOf(a)}` : "";
}

export function initMail(root: ParentNode = document): void {
  for (const a of root.querySelectorAll<HTMLAnchorElement>("a[data-mail]")) {
    if (!a.dataset.u || !a.dataset.d) continue;
    const addr = addressOf(a);
    a.href = `mailto:${addr}`;
    if (a.dataset.mail === "show") a.textContent = addr;
    a.hidden = false;
  }
}
