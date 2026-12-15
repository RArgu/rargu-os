import { start } from "../host/page";
import main from "./main";

// The sheet window is 424 px wide, including its two 2 px borders.
void start({ id: "writer", name: "Writer", version: "1.0.0" }, 420, 327, main);
