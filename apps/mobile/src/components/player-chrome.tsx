import { Pause, Play, RotateCcw, Volume2, VolumeX } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Pressable, View } from 'react-native';

import { Text } from '@/components/ui/text';

const mmss = (s: number) => {
  const t = Math.max(0, Math.floor(s || 0));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
};

const glass = { backgroundColor: 'rgba(0,0,0,0.42)', alignItems: 'center', justifyContent: 'center' } as const;

/**
 * The one set of player controls for every video in the app (YouTube clips and videos members upload):
 * tap anywhere to play/pause, a glass centre button, elapsed time, mute, and a thin progress line you can scrub.
 * Controls fade away while playing. Fills its (positioned) parent.
 */
export function PlayerChrome({
  ready,
  playing,
  ended,
  muted,
  current,
  duration,
  onToggle,
  onMute,
  onSeek,
}: {
  ready: boolean;
  playing: boolean;
  ended: boolean;
  muted: boolean;
  current: number;
  duration: number;
  onToggle: () => void;
  onMute: () => void;
  /** Fraction 0..1 of the duration. */
  onSeek: (fraction: number) => void;
}) {
  const [chrome, setChrome] = useState(true);
  const [scrub, setScrub] = useState<number | null>(null);
  const [fade] = useState(() => new Animated.Value(1));
  const trackW = useRef(1);
  const [pokes, setPokes] = useState(0);

  const poke = useCallback(() => {
    setChrome(true);
    setPokes((n) => n + 1);
  }, []);
  // While playing, the controls fade out 2.2 s after the last touch (restarts on every poke).
  useEffect(() => {
    if (!playing || ended) return;
    const t = setTimeout(() => setChrome(false), 2200);
    return () => clearTimeout(t);
  }, [playing, ended, pokes]);

  const visible = !playing || ended || chrome || scrub != null;
  useEffect(() => {
    Animated.timing(fade, { toValue: visible ? 1 : 0, duration: 220, useNativeDriver: true }).start();
  }, [visible, fade]);

  const seekFromX = (x: number, commit: boolean) => {
    const f = Math.min(1, Math.max(0, x / trackW.current));
    setScrub(f);
    if (commit) {
      onSeek(f);
      setScrub(null);
    }
  };
  const frac = scrub ?? (duration > 0 ? current / duration : 0);

  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}>
      {/* Tap anywhere: play / pause. */}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={playing ? 'Pause' : 'Play'}
        onPress={() => {
          if (!ready) return;
          poke();
          onToggle();
        }}
        style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 28 }}>
        {!ready ? (
          <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' }}>
            <ActivityIndicator color="#fff" />
          </View>
        ) : null}
        <Animated.View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, opacity: fade }}>
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
            <View style={[glass, { width: 60, height: 60, borderRadius: 30 }]}>
              {ended ? <RotateCcw size={26} color="#fff" /> : playing ? <Pause size={26} color="#fff" fill="#fff" /> : <Play size={26} color="#fff" fill="#fff" style={{ marginLeft: 3 }} />}
            </View>
          </View>
          <View style={[glass, { position: 'absolute', bottom: 36, left: 10, paddingHorizontal: 10, height: 26, borderRadius: 13 }]}>
            <Text size={11} style={{ color: '#fff' }}>
              {mmss(scrub != null ? scrub * duration : current)} / {mmss(duration)}
            </Text>
          </View>
        </Animated.View>
      </Pressable>
      <Animated.View style={{ position: 'absolute', top: 10, right: 10, opacity: fade }} pointerEvents={visible ? 'auto' : 'none'}>
        <Pressable accessibilityRole="button" accessibilityLabel={muted ? 'Unmute' : 'Mute'} onPress={onMute} hitSlop={8} style={[glass, { width: 34, height: 34, borderRadius: 17 }]}>
          {muted ? <VolumeX size={17} color="#fff" /> : <Volume2 size={17} color="#fff" />}
        </Pressable>
      </Animated.View>
      {/* Thin progress line, always visible; touch the strip to scrub. */}
      <View
        onStartShouldSetResponder={() => true}
        onResponderGrant={(e) => seekFromX(e.nativeEvent.locationX, false)}
        onResponderMove={(e) => seekFromX(e.nativeEvent.locationX, false)}
        onResponderRelease={(e) => seekFromX(e.nativeEvent.locationX, true)}
        onResponderTerminate={() => setScrub(null)}
        onLayout={(e) => {
          trackW.current = Math.max(1, e.nativeEvent.layout.width);
        }}
        style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 28, justifyContent: 'flex-end' }}>
        <View pointerEvents="none" style={{ height: scrub != null ? 6 : 3, backgroundColor: 'rgba(255,255,255,0.28)' }}>
          <View style={{ width: `${Math.round(frac * 100)}%`, height: '100%', backgroundColor: '#D1FE17' }} />
        </View>
      </View>
    </View>
  );
}
