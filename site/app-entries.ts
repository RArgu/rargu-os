// 019 R1, R3: only windows with a built page get Start.
export const appEntries = ["notes", "paint", "music", "castlesiege"];

// The host uses the sheet's types without loading any sheet code.
export type { AppMessage, SheetMessage } from "./src/messages.ts";
