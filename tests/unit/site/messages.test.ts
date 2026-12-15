import { expect, it } from "vitest";
import { appMessage } from "../../../site/src/messages";

it("019 R5.a checks the current sender, origin, type and payload", () => {
  const frame = document.createElement("iframe");
  document.body.append(frame);
  const partner = frame.contentWindow!;
  const read = (
    data: unknown,
    source: Window | null = partner,
    origin = location.origin,
  ) =>
    appMessage(new MessageEvent("message", { data, source, origin }), partner);
  const ready = { type: "ready" };
  expect(read(ready)).toEqual(ready);
  expect(read(ready, window)).toBeUndefined();
  expect(read(ready, partner, "https://elsewhere.invalid")).toBeUndefined();
  expect(
    appMessage(
      new MessageEvent("message", { data: ready, origin: location.origin }),
      null,
    ),
  ).toBeUndefined();
  const file = { name: "x.txt", bytes: new Uint8Array([0, 128, 255]) };
  expect(read({ type: "closed", file })).toEqual({ type: "closed", file });
  expect(read({ type: "closed" })).toEqual({ type: "closed" });
  for (const type of ["press", "release", "leave"])
    expect(read({ type })).toEqual({ type });
  const zoom = { type: "zoom", factor: 1.25, x: 0, y: 12.5 };
  expect(read(zoom)).toEqual(zoom);
  expect(read({ type: "leave", tab: true })).toEqual({
    type: "leave",
    tab: true,
  });
  for (const bad of [
    null,
    "ready",
    { type: "other" },
    { type: "leave", tab: "yes" },
    { ...zoom, factor: 0 },
    { ...zoom, factor: Infinity },
    { ...zoom, x: NaN },
    { ...zoom, y: "12" },
    { type: "title", title: 4 },
    { type: "closed", file: null },
    { type: "closed", file: { bytes: file.bytes } },
    { type: "closed", file: { name: file.name, bytes: "blob:bad" } },
  ])
    expect(read(bad)).toBeUndefined();
  frame.remove();
});
