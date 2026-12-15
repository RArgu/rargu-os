export type AppMessage =
  | { type: "ready" }
  | { type: "failed" }
  | { type: "title"; title: string }
  | { type: "closed"; file?: { name: string; bytes: Uint8Array } };

export type SheetMessage = { type: "seen"; seen: boolean } | { type: "focus" };

export function appMessage(
  { origin, source, data }: MessageEvent,
  partner: Window | null,
): AppMessage | undefined {
  if (!partner || source !== partner || origin !== location.origin) return;
  switch (data?.type) {
    case "ready":
    case "failed":
      return data;
    case "title":
      if (typeof data.title === "string") return data;
      break;
    case "closed":
      if (
        data.file === undefined ||
        (typeof data.file?.name === "string" &&
          data.file.bytes instanceof Uint8Array)
      )
        return data;
  }
}
