import notifs from "./notifs.json";

export type Notif = { from: string; text: string };

/**
 * A piece of the simulator recording, in seconds. `tap` is where the finger
 * lands just before the cut, in iPhone points (402×874).
 */
export type Shot = { from: number; to: number; rate?: number; tap?: [number, number]; arrival?: true };

const EXPLORER: [number, number] = [287, 623];
const VALIDATE: [number, number] = [201, 761];

export type TikTokVideo = {
  id: keyof typeof notifs;
  /** Written on screen for the first seconds. */
  hook: string;
  /** Cut by eye from assets/simulator/anyloc-<id>.mp4: redo after a new filming. */
  shots: Shot[];
  /** Written on the last shot. */
  punchline: string;
  /** Real Snap Map screenshot from public/proof (924×2000). */
  snap: string;
  /** Strangers' photos and names on it, blurred: x, y, width, height in %. */
  blur: [number, number, number, number][];
  /** Messages drawn over the Snap Map. */
  notifs: Notif[];
};

export const videos: TikTokVideo[] = [
  {
    id: "dubai",
    shots: [
      { from: 8.1, to: 8.8, rate: 0.5, tap: EXPLORER },
      { from: 9.5, to: 10.2, tap: [341, 461] },
      { from: 14.9, to: 15.8, tap: [201, 572] },
      { from: 19.2, to: 20.4, tap: VALIDATE },
      { from: 29.4, to: 31.1, arrival: true },
    ],
    hook: "tes potes te croient à dubaï 🌴",
    punchline: "alors que t'es dans ton lit 💀",
    snap: "proof/snap-dubai.png",
    blur: [
      [33.5, 27.5, 16, 9],
      [50, 30.2, 30, 3.5],
    ],
    notifs: notifs.dubai,
  },
  {
    id: "miami",
    shots: [
      { from: 1.2, to: 2.6, tap: EXPLORER },
      { from: 3.1, to: 3.7, tap: [198, 461] },
      { from: 6.1, to: 6.6 },
      { from: 8.7, to: 9.5, tap: [201, 700] },
      { from: 13.5, to: 14.7, tap: VALIDATE },
      { from: 18.3, to: 19.2, arrival: true },
      { from: 19.8, to: 22.2, arrival: true },
    ],
    hook: "depuis quand on peut se mettre à miami sur snap !?!??",
    punchline: "j'ai pas bougé de chez moi 😭",
    snap: "proof/snap-miami.png",
    blur: [
      [0, 41.5, 12.5, 7.5],
      [66, 59.3, 25, 3.2],
    ],
    notifs: notifs.miami,
  },
  {
    id: "newyork",
    shots: [
      { from: 1.4, to: 2.8, tap: EXPLORER },
      { from: 3.1, to: 4.2, tap: [201, 628] },
      { from: 8.8, to: 10.1, tap: VALIDATE },
      { from: 13, to: 14.4, arrival: true },
      { from: 15.8, to: 18.1, arrival: true },
    ],
    hook: "elle t'a trompé donc tu fais ça sur snap ☠️",
    punchline: "vu ✓",
    snap: "proof/snap-new-york.png",
    blur: [],
    notifs: notifs.newyork,
  },
];
