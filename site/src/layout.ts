export interface Slot {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  demoH: number;
  bar: string;
  tool?: string;
  alt: string;
}

// R17: project order, then Quick tools. All dimensions are in sheet pixels.
export const LAYOUT: Slot[] = [
  {
    id: "castlesiege",
    x: 360,
    y: 100,
    w: 620,
    h: 631,
    demoH: 427,
    bar: "castlesiege — vs. bot",
    alt: "White moves first on a 7 × 9 board with both sides in their starting positions.",
  },
  {
    id: "castlewars",
    x: 1040,
    y: 140,
    w: 600,
    h: 522,
    demoH: 314,
    bar: "castlewars — barracks",
    alt: "Six pixel art units stand in two rows beneath the animation controls.",
  },
  {
    id: "pentimento",
    x: 1720,
    y: 80,
    w: 600,
    h: 612,
    demoH: 404,
    bar: "pentimento — the workflow it's built for",
    alt: "The sketch shows “SUMMER SALE” on its own text layer above a sunset.",
  },
  {
    id: "instacad",
    x: 2400,
    y: 80,
    w: 560,
    h: 572,
    demoH: 364,
    bar: "instacad — agent + live viewer",
    alt: "The agent chat sits beside a 3D rover with a 120 mm chassis.",
  },
  {
    id: "crawler",
    x: 400,
    y: 860,
    w: 680,
    h: 499,
    demoH: 265,
    bar: 'crawl — topic: "protein structure prediction"',
    alt: "Four columns compare precision and mark which simulated pages each crawler accepted or rejected.",
  },
  {
    id: "insider",
    x: 1160,
    y: 800,
    w: 680,
    h: 528,
    demoH: 320,
    bar: "spike-scan — example market",
    alt: "A chart shows a simulated price spike and lists four wallets that placed large bets just before it.",
  },
  {
    id: "paint",
    x: 1920,
    y: 760,
    w: 434,
    h: 350,
    demoH: 313,
    bar: "quick paint",
    tool: "Paint",
    alt: "Drawing tools and color swatches surround a blank white canvas.",
  },
  {
    id: "music",
    x: 2400,
    y: 700,
    w: 556,
    h: 348,
    demoH: 311,
    bar: "music maker",
    tool: "Music",
    alt: "The tracker shows a note grid, a piano keyboard and a tempo of 126 BPM.",
  },
  {
    id: "notes",
    x: 1920,
    y: 1150,
    w: 424,
    h: 364,
    demoH: 327,
    bar: "notes.txt",
    tool: "Notes",
    alt: "An empty yellow note shows line 1, column 1 and zero characters.",
  },
];
