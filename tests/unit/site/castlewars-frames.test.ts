// @vitest-environment node
import {
  cpSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { crc32, deflateSync } from "node:zlib";
import { afterEach, beforeEach, expect, it } from "vitest";
import { checkFrames } from "../../../site/generate-castlewars.ts";
import frames from "../../../site/src/demos/castlewars-frames.ts";

const site = resolve(import.meta.dirname, "../../../site");
const moduleFile = "src/demos/castlewars-frames.ts";
let dir: string;
let json: string;
let png: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "castlewars-"));
  for (const path of ["art/castlewars", "public/castlewars", moduleFile])
    cpSync(join(site, path), join(dir, path), { recursive: true });
  json = join(dir, "art/castlewars/wizard.json");
  png = join(dir, "public/castlewars/wizard.png");
});

afterEach(() => rmSync(dir, { recursive: true }));

it("018 R2 keeps the six units in canvas order and matches the checked-in file", async () => {
  await checkFrames(dir);
  expect(Object.keys(frames)).toEqual([
    "swordsman",
    "spearman",
    "hammerman",
    "archer",
    "knight",
    "wizard",
  ]);
  expect(frames.wizard).toMatchObject({
    w: 80,
    h: 50,
    tags: { walk: [2, 9] },
    src: "/castlewars/wizard.png",
  });
  expect(frames.wizard.durations).toHaveLength(21);
});

it.each([
  "art/castlewars/knight.json",
  "public/castlewars/archer.png",
  moduleFile,
])("018 R2.a names the missing file %s", async (path) => {
  const file = join(dir, path);
  rmSync(file);
  await expect(checkFrames(dir)).rejects.toThrow(file);
});

it("018 R2.a names invalid JSON", async () => {
  writeFileSync(json, "{");
  await expect(checkFrames(dir)).rejects.toThrow(/wizard\.json: invalid JSON/);
});

it.each([
  ["no frames", { frames: undefined }],
  ["no frames", { frames: [] }],
  ["invalid frame size", { frames: [null] }],
  [
    "invalid frame 0 duration",
    { frames: [{ frame: { x: 0, y: 0, w: 1, h: 1 }, duration: 0 }] },
  ],
  [
    "invalid frame 0 rectangle",
    { frames: [{ frame: { x: 1, y: 0, w: 1, h: 1 }, duration: 10 }] },
  ],
  ["missing frameTags", { meta: {} }],
  ["missing tag idle", { meta: { frameTags: [] } }],
  [
    "invalid range for walk",
    { meta: { frameTags: [{ name: "walk", from: 0, to: 21 }] } },
  ],
] as const)("018 R2.a names wizard.json for %s", async (why, edit) => {
  const data = JSON.parse(readFileSync(json, "utf8"));
  writeFileSync(json, JSON.stringify({ ...data, ...edit }));
  await expect(checkFrames(dir)).rejects.toThrow(`wizard.json: ${why}`);
});

it.each(["idle", "walk", "attack", "victory", "death"])(
  "018 R2.a requires the %s tag",
  async (tag) => {
    const data = JSON.parse(readFileSync(json, "utf8"));
    data.meta.frameTags = data.meta.frameTags.filter(
      (t: { name: string }) => t.name !== tag,
    );
    writeFileSync(json, JSON.stringify(data));
    await expect(checkFrames(dir)).rejects.toThrow(
      `wizard.json: missing tag ${tag}`,
    );
  },
);

it("018 R2.a names a truncated PNG", async () => {
  writeFileSync(png, readFileSync(png).subarray(0, 20));
  await expect(checkFrames(dir)).rejects.toThrow(
    "wizard.png: invalid PNG header",
  );
});

it("018 R2 rejects a PNG truncated after a valid header", async () => {
  writeFileSync(png, readFileSync(png).subarray(0, 33));
  await expect(checkFrames(dir)).rejects.toThrow("wizard.png: incomplete PNG");
});

it("018 R2 rejects a corrupt PNG chunk", async () => {
  const image = readFileSync(png);
  image[image.indexOf("IDAT") + 4] ^= 1;
  writeFileSync(png, image);
  await expect(checkFrames(dir)).rejects.toThrow(
    "wizard.png: corrupt PNG chunk IDAT",
  );
});

it.each(["corrupt", "short", "filter"])(
  "018 R2 rejects %s pixels with a valid chunk checksum",
  async (kind) => {
    const image = readFileSync(png);
    const idat = image.indexOf("IDAT");
    const end = idat + 4 + image.readUInt32BE(idat - 4);
    const rows = Buffer.alloc(
      (image.readUInt32BE(16) + 1) * image.readUInt32BE(20),
    );
    rows[0] = 5; // PNG defines row filters 0 to 4.
    const data =
      kind === "corrupt"
        ? Buffer.alloc(1)
        : deflateSync(kind === "short" ? Buffer.alloc(1) : rows);
    const chunk = Buffer.concat([
      image.subarray(idat - 4, idat + 4),
      data,
      Buffer.alloc(4),
    ]);
    chunk.writeUInt32BE(data.length);
    chunk.writeUInt32BE(crc32(chunk.subarray(4, -4)), chunk.length - 4);
    writeFileSync(
      png,
      Buffer.concat([
        image.subarray(0, idat - 4),
        chunk,
        image.subarray(end + 4),
      ]),
    );
    await expect(checkFrames(dir)).rejects.toThrow(
      "wizard.png: invalid PNG pixels",
    );
  },
);

it.each([16, 20])(
  "018 R2.a checks the PNG dimension at byte %i",
  async (offset) => {
    const image = readFileSync(png);
    image.writeUInt32BE(42, offset);
    writeFileSync(png, image);
    await expect(checkFrames(dir)).rejects.toThrow(
      /wizard\.png: .*expected 1680x50/,
    );
  },
);

it("018 R2.a reports a stale module without rewriting it", async () => {
  const file = join(dir, moduleFile);
  const before = readFileSync(file, "utf8");
  const data = JSON.parse(readFileSync(json, "utf8"));
  data.frames["wizard 0.aseprite"].duration++;
  writeFileSync(json, JSON.stringify(data));
  await expect(checkFrames(dir)).rejects.toThrow(
    "castlewars-frames.ts is stale",
  );
  expect(readFileSync(file, "utf8")).toBe(before);
});
