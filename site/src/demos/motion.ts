export const REDUCE = "(prefers-reduced-motion: reduce)";
export const reduced = () => matchMedia(REDUCE).matches;
