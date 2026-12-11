import { useEvent, useEventListener } from 'expo';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useState } from 'react';
import { View } from 'react-native';

import { PlayerChrome } from '@/components/player-chrome';

type Player = ReturnType<typeof useVideoPlayer>;
// Player properties are set from plain helpers (the player is an imperative native object, not React state).
const seekTo = (p: Player, seconds: number) => {
  p.currentTime = seconds;
};
const setMuted = (p: Player, muted: boolean) => {
  p.muted = muted;
};

/** Video files members upload, shown in the same minimal controls as the YouTube player (consistent everywhere). */
export function NativeVideo({ url, autoPlay = true, startMuted = false }: { url: string; autoPlay?: boolean; startMuted?: boolean }) {
  const player = useVideoPlayer({ uri: url }, (p) => {
    p.loop = false;
    p.muted = startMuted;
    p.timeUpdateEventInterval = 0.25;
    if (autoPlay) p.play();
  });
  const { isPlaying } = useEvent(player, 'playingChange', { isPlaying: player.playing });
  const { muted } = useEvent(player, 'mutedChange', { muted: player.muted });
  const [current, setCurrent] = useState(0);
  const [ended, setEnded] = useState(false);
  useEventListener(player, 'timeUpdate', (e) => setCurrent(e.currentTime));
  useEventListener(player, 'playToEnd', () => setEnded(true));
  useEventListener(player, 'playingChange', (e) => {
    if (e.isPlaying) setEnded(false);
  });
  const duration = player.duration || 0;

  return (
    <View style={{ flex: 1, backgroundColor: '#000' }}>
      <VideoView player={player} style={{ flex: 1 }} contentFit="contain" nativeControls={false} />
      <PlayerChrome
        ready
        playing={isPlaying}
        ended={ended}
        muted={muted}
        current={current}
        duration={duration}
        onToggle={() => {
          if (ended) {
            seekTo(player, 0);
            player.play();
          } else if (isPlaying) player.pause();
          else player.play();
        }}
        onMute={() => {
          setMuted(player, !muted);
        }}
        onSeek={(f) => {
          seekTo(player, f * duration);
          setCurrent(f * duration);
        }}
      />
    </View>
  );
}
