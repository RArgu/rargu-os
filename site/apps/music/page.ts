import { start } from "../host/page";
import main from "./main";

// The sheet window is 556 px wide, including its two 2 px borders.
void start({ id: "tracker", name: "Music", version: "1.0.0" }, 552, 311, main);
