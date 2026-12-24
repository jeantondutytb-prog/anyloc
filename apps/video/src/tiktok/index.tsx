import { Composition, registerRoot } from "remotion";
import { FPS, TikTok, tiktokFrames } from "./TikTok";
import { videos } from "./videos";

// Its own entry: the VSL downloads a web font these videos don't use.
const Root: React.FC = () => (
  <>
    {videos.map((video) => (
      <Composition
        key={video.id}
        id={video.id}
        component={TikTok}
        defaultProps={{ video }}
        durationInFrames={tiktokFrames(video)}
        fps={FPS}
        width={1080}
        height={1920}
      />
    ))}
  </>
);

registerRoot(Root);
