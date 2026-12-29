'use client';

import { useEffect } from 'react';
import 'lite-youtube-embed/src/lite-yt-embed.css';
import style from './style.module.css';

// The fields a youtube ref carries that the player needs: an ingredient or
// category may cite no video at all, so the ref is optional at the call site.
type PlayableVideo = { videoId: string; start?: number };

function VideoEmbed({ video }: { video: PlayableVideo }) {
  useEffect(() => {
    void import('lite-youtube-embed');
  }, []);

  const searchParams = new URLSearchParams();
  if (video.start) {
    searchParams.set('start', video.start.toString());
  }

  return (
    <div className={style.wrapper}>
      <div className={style.player}>
        <lite-youtube videoid={video.videoId} params={searchParams.toString()} />
      </div>
    </div>
  );
}

export default function Video({ video }: { video?: PlayableVideo }) {
  if (video === undefined) return null;
  return <VideoEmbed video={video} />;
}
