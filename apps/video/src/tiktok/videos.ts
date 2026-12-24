import notifs from "../../scripts/notifs.json";

export type Notif = { from: string; text: string };

export type TikTokVideo = {
  id: keyof typeof notifs;
  /** Written on screen for the first seconds. */
  hook: string;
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
    hook: "elle t'a trompé donc tu fais ça sur snap ☠️",
    punchline: "vu ✓",
    snap: "proof/snap-new-york.png",
    blur: [],
    notifs: notifs.newyork,
  },
];
