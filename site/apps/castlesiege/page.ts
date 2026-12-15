import { start } from "../host/page";
import main from "./main";

// The sheet window is 620 px wide, including its two 2 px borders.
void start(
  { id: "castlesiege", name: "CastleSiege", version: "1.0.0" },
  616,
  427,
  main,
);
