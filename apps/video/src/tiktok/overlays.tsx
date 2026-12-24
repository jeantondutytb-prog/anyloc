import { Easing, Img, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import type { Notif } from "./videos";

// SF Pro on a Mac, Inter elsewhere.
export const IOS_FONT = "-apple-system, 'SF Pro Text', Inter, 'Noto Color Emoji', sans-serif";

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

/** TikTok-style text: white, thick black outline. Kept clear of TikTok's own buttons. */
export const Caption: React.FC<{ text: string; top: number }> = ({ text, top }) => {
  const frame = useCurrentFrame();
  const scale = interpolate(frame, [0, 5], [0.88, 1], { ...clamp, easing: Easing.out(Easing.back(2)) });
  return (
    <div
      style={{
        position: "absolute",
        top,
        left: 90,
        right: 90,
        textAlign: "center",
        font: `800 68px/1.18 ${IOS_FONT}`,
        letterSpacing: -1,
        color: "#fff",
        WebkitTextStroke: "14px #000",
        paintOrder: "stroke fill",
        textWrap: "balance",
        transform: `scale(${scale})`,
      }}
    >
      {text}
    </div>
  );
};

/** Finger tap, at `x`,`y` in pixels of the parent. */
export const Tap: React.FC<{ x: number; y: number }> = ({ x, y }) => {
  const frame = useCurrentFrame();
  const size = interpolate(frame, [0, 10], [70, 170], clamp);
  return (
    <div
      style={{
        position: "absolute",
        left: x - size / 2,
        top: y - size / 2,
        width: size,
        height: size,
        borderRadius: "50%",
        background: "rgba(255,255,255,0.35)",
        border: "4px solid rgba(255,255,255,0.8)",
        opacity: interpolate(frame, [0, 10], [1, 0], clamp),
      }}
    />
  );
};

const NOTIF_HEIGHT = 178;

/** iOS message banners: each new one lands on top and pushes the others down. */
export const NotifStack: React.FC<{ notifs: Notif[]; at: number[]; top: number }> = ({ notifs, at, top }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const land = (i: number) =>
    spring({ frame: frame - at[i], fps, config: { damping: 17, stiffness: 170, mass: 0.8 } });
  return (
    <>
      {notifs.map((notif, i) => {
        if (frame < at[i]) return null;
        const pushed = notifs.slice(i + 1).reduce((sum, _, k) => sum + (frame < at[i + 1 + k] ? 0 : land(i + 1 + k)), 0);
        return (
          <div
            key={i}
            style={{
              position: "absolute",
              top: top + pushed * NOTIF_HEIGHT,
              left: 26,
              right: 26,
              height: NOTIF_HEIGHT - 16,
              display: "flex",
              alignItems: "center",
              gap: 26,
              padding: "0 32px",
              borderRadius: 58,
              background: "rgba(246,246,248,0.94)",
              boxShadow: "0 14px 44px rgba(0,0,0,0.22)",
              fontFamily: IOS_FONT,
              color: "#000",
              transform: `translateY(${(1 - land(i)) * -(top + NOTIF_HEIGHT)}px)`,
            }}
          >
            <MessagesIcon />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 40 }}>
                <span style={{ fontWeight: 600 }}>{notif.from}</span>
                <span style={{ fontSize: 34, color: "#77777c" }}>maintenant</span>
              </div>
              <div style={{ fontSize: 41, marginTop: 4, whiteSpace: "nowrap" }}>{notif.text}</div>
            </div>
          </div>
        );
      })}
    </>
  );
};

const MessagesIcon: React.FC = () => (
  <svg width={104} height={104} viewBox="0 0 60 60" style={{ flexShrink: 0 }}>
    <defs>
      <linearGradient id="messages" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#5ff777" />
        <stop offset="1" stopColor="#0bbf2a" />
      </linearGradient>
    </defs>
    <rect width="60" height="60" rx="14" fill="url(#messages)" />
    <path
      d="M30 13c-11 0-19.500 7-19.500 15.700 0 5.500 3.400 10.300 8.600 13.100-.3 2-1.500 4-3.200 5.400 3.300-.1 6.300-1.400 8.500-3.300 1.800.4 3.700.6 5.600.6 11 0 19.500-7 19.500-15.800S41 13 30 13z"
      fill="#fff"
    />
  </svg>
);

/** Snap Map screenshot, with a slow push towards the Bitmoji. */
export const SnapMap: React.FC<{
  src: string;
  blur: [number, number, number, number][];
  duration: number;
}> = ({ src, blur, duration }) => {
  const frame = useCurrentFrame();
  const scale = interpolate(frame, [0, duration], [1, 1.12]);
  const layer = { position: "absolute", inset: 0, width: "100%", height: "100%" } as const;
  return (
    <div style={{ position: "absolute", top: 0, width: 1080, height: 2338, transform: `scale(${scale})`, transformOrigin: "52% 50%" }}>
      <Img src={staticFile(src)} style={layer} />
      {blur.map(([x, y, w, h]) => (
        <Img
          key={`${x},${y}`}
          src={staticFile(src)}
          style={{
            ...layer,
            filter: "blur(16px)",
            clipPath: `inset(${y}% ${100 - x - w}% ${100 - y - h}% ${x}% round 30px)`,
          }}
        />
      ))}
    </div>
  );
};
