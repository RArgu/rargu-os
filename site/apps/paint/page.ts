import { start } from "../host/page";
import main from "./main";

// The sheet window is 434 px wide, including its two 2 px borders.
void start({ id: "paint", name: "Paint", version: "1.0.0" }, 430, 313, main);
