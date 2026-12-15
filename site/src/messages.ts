export type AppMessage =
  | { type: "ready" }
  | { type: "failed" }
  | { type: "press" }
  | { type: "release" }
  | { type: "leave"; tab?: boolean }
  | { type: "zoom"; factor: number; x: number; y: number }
  | { type: "title"; title: string }
  | { type: "closed"; file?: { name: string; bytes: Uint8Array } };

export type SheetMessage =
  { type: "seen"; seen: boolean } | { type: "focus"; pointer: boolean };

export function appMessage(
  { origin, source, data }: MessageEvent,
  partner: Window | null,
): AppMessage | undefined {
  if (!partner || source !== partner || origin !== location.origin) return;
  switch (data?.type) {
    case "ready":
    case "failed":
    case "press":
    case "release":
      return data;
    case "leave":
      if (data.tab === undefined || typeof data.tab === "boolean") return data;
      break;
    case "zoom":
      if (
        data.factor > 0 &&
        Number.isFinite(data.factor) &&
        Number.isFinite(data.x) &&
        Number.isFinite(data.y)
      )
        return data;
      break;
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
