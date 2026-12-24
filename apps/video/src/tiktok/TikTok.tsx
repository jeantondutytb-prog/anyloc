import { AbsoluteFill, Easing, Html5Audio, interpolate, OffthreadVideo, Sequence, useCurrentFrame } from "remotion";
import dubai from "../../assets/simulator/anyloc-dubai.mp4";
import miami from "../../assets/simulator/anyloc-miami.mp4";
import newyork from "../../assets/simulator/anyloc-newyork.mp4";
import notifSound from "../../assets/sounds/notif.mp3";
import tapSound from "../../assets/sounds/tap.mp3";
import whoosh from "../../assets/sounds/whoosh.mp3";
import { Caption, NotifStack, SnapMap, Tap } from "./overlays";
import type { Shot, TikTokVideo } from "./videos";

export const FPS = 30;
const sec = (s: number) => Math.round(s * FPS);

const recordings = { dubai, miami, newyork };

const PX_PER_POINT = 1080 / 402;
// The iPhone screen is taller than the video: show its bottom (buttons), or
// its middle once arrived (banner and pin).
const BOTTOM = 428;
const MIDDLE = 250;
const TAP_LEAD = 7;

const SNAP_SECONDS = 7.4;
const NOTIFS_AT = [1.2, 2.5, 3.7];
const PUNCHLINE_AT = 5;

const shotFrames = (shot: Shot) => sec((shot.to - shot.from) / (shot.rate ?? 1));
const appFrames = (video: TikTokVideo) => video.shots.reduce((sum, shot) => sum + shotFrames(shot), 0);

export const tiktokFrames = (video: TikTokVideo) => appFrames(video) + sec(SNAP_SECONDS);

const AppShot: React.FC<{ src: string; shot: Shot }> = ({ src, shot }) => {
  const offset = shot.arrival ? MIDDLE : BOTTOM;
  const tapAt = shotFrames(shot) - TAP_LEAD;
  return (
    <AbsoluteFill>
      <OffthreadVideo
        src={src}
        muted
        startFrom={sec(shot.from)}
        playbackRate={shot.rate ?? 1}
        style={{ position: "absolute", top: -offset, width: 1080, height: 2348 }}
      />
      {shot.tap ? (
        <Sequence from={tapAt}>
          <Tap x={shot.tap[0] * PX_PER_POINT} y={shot.tap[1] * PX_PER_POINT - offset} />
          <Html5Audio src={tapSound} />
        </Sequence>
      ) : null}
    </AbsoluteFill>
  );
};

/** Opens like an iOS app: grows from the middle of the screen. */
const SnapShot: React.FC<{ video: TikTokVideo }> = ({ video }) => {
  const frame = useCurrentFrame();
  const open = interpolate(frame, [0, 9], [0, 1], { extrapolateRight: "clamp", easing: Easing.out(Easing.cubic) });
  const at = NOTIFS_AT.map(sec);
  return (
    <AbsoluteFill
      style={{ transform: `scale(${0.35 + 0.65 * open})`, borderRadius: 200 * (1 - open), opacity: Math.min(1, open * 3), overflow: "hidden" }}
    >
      <SnapMap src={video.snap} blur={video.blur} duration={sec(SNAP_SECONDS)} />
      <NotifStack notifs={video.notifs} at={at} top={150} />
      {at.map((from) => (
        <Sequence key={from} from={from}>
          <Html5Audio src={notifSound} />
        </Sequence>
      ))}
      <Sequence from={sec(PUNCHLINE_AT)}>
        <Caption text={video.punchline} top={1450} />
      </Sequence>
    </AbsoluteFill>
  );
};

export const TikTok: React.FC<{ video: TikTokVideo }> = ({ video }) => {
  const snapAt = appFrames(video);
  let from = 0;
  return (
    <AbsoluteFill style={{ background: "#0b0a12" }}>
      {video.shots.map((shot) => {
        const start = from;
        from += shotFrames(shot);
        return (
          <Sequence key={start} from={start} durationInFrames={shotFrames(shot)}>
            <AppShot src={recordings[video.id]} shot={shot} />
          </Sequence>
        );
      })}
      <Sequence durationInFrames={sec(3.4)}>
        <Caption text={video.hook} top={210} />
      </Sequence>
      <Sequence from={snapAt - 3}>
        <Html5Audio src={whoosh} />
      </Sequence>
      <Sequence from={snapAt}>
        <SnapShot video={video} />
      </Sequence>
    </AbsoluteFill>
  );
};
