import type { OS } from "../host/os";
import classic from "../host/default.json";

/** The active theme's palette, or Classic 16 when the theme file is unreadable. */
export async function loadPalette(os: OS): Promise<string[]> {
  try {
    const theme = JSON.parse(
      await os.fs.readText(`/etc/themes/${os.sys.theme.get()}.json`),
    ) as { palette?: unknown };
    const p = theme.palette;
    if (
      Array.isArray(p) &&
      p.length === 16 &&
      p.every((c) => typeof c === "string")
    ) {
      return p as string[];
    }
  } catch {
    // fall through
  }
  return classic.palette;
}

/** Bitmap rows use one hex digit per pixel (a palette slot) and "." for clear. */
export function bitmapUrl(rows: string[], palette: string[]): string {
  const canvas = document.createElement("canvas");
  canvas.width = rows[0].length;
  canvas.height = rows.length;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      if (row[x] === ".") continue;
      ctx.fillStyle = palette[parseInt(row[x], 16)];
      ctx.fillRect(x, y, 1, 1);
    }
  });
  return `url("${canvas.toDataURL("image/png")}")`;
}
