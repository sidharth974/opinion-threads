import { ExternalLink, Pause, Play, RotateCcw, Volume2, VolumeX } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, Animated, Linking, Pressable, useWindowDimensions, View } from 'react-native';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';

import { Text } from '@/components/ui/text';

// YouTube refuses to play (error 153) when the embed is a top-level page with no referrer, so the player lives in an
// iframe on a real https origin. YouTube's own controls are switched off (controls=0); ours are drawn on top.
const EMBED_ORIGIN = 'https://sidharth974.github.io';

function playerHtml(videoId: string): string {
  const id = videoId.replace(/[^\w-]/g, '').slice(0, 20);
  return `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="strict-origin-when-cross-origin">
<style>html,body{margin:0;height:100%;background:#000;overflow:hidden}#p{position:absolute;inset:0;width:100%;height:100%}</style></head><body><div id="p"></div>
<script>
var P,timer;
function send(o){window.ReactNativeWebView.postMessage(JSON.stringify(o))}
function tick(){if(P&&P.getCurrentTime)send({t:'time',c:P.getCurrentTime(),d:P.getDuration()})}
function onYouTubeIframeAPIReady(){
  P=new YT.Player('p',{width:'100%',height:'100%',videoId:'${id}',
    playerVars:{controls:0,playsinline:1,rel:0,modestbranding:1,fs:0,disablekb:1,iv_load_policy:3,autoplay:1,origin:'${EMBED_ORIGIN}'},
    events:{
      onReady:function(){send({t:'ready',d:P.getDuration()});P.playVideo();timer=setInterval(tick,250)},
      onStateChange:function(e){send({t:'state',s:e.data,d:P.getDuration()})},
      onError:function(e){send({t:'error',c:e.data})}
    }});
}
window.cmd=function(a,v){if(!P)return;
  if(a==='play')P.playVideo();
  if(a==='pause')P.pauseVideo();
  if(a==='seek')P.seekTo(v,true);
  if(a==='mute')P.mute();
  if(a==='unmute')P.unMute();
};
var s=document.createElement('script');s.src='https://www.youtube.com/iframe_api';document.head.appendChild(s);
</script></body></html>`;
}

const mmss = (s: number) => {
  const t = Math.max(0, Math.floor(s || 0));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
};

/** Height for a video: landscape is 16:9; Shorts are 9:16 but capped so they never fill more than ~62% of the screen. */
export function useVideoHeight(width: number, short: boolean): number {
  const { height } = useWindowDimensions();
  return short ? Math.min(width * (16 / 9), height * 0.62) : width * (9 / 16);
}

/** Inline YouTube player with our own controls (tap to play/pause, scrub bar, mute). Sizes itself to the video's shape. */
export function VideoPlayer({ videoId, short }: { videoId: string; short: boolean }) {
  const web = useRef<ComponentRef<typeof WebView>>(null);
  const [width, setWidth] = useState(0);
  const height = useVideoHeight(width || 360, short);
  const [ready, setReady] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [ended, setEnded] = useState(false);
  const [muted, setMuted] = useState(false);
  const [failed, setFailed] = useState(false);
  const [time, setTime] = useState({ c: 0, d: 0 });
  const [scrub, setScrub] = useState<number | null>(null);
  const trackW = useRef(1);

  const html = useMemo(() => playerHtml(videoId), [videoId]);
  const cmd = useCallback((a: string, v?: number) => {
    web.current?.injectJavaScript(`window.cmd(${JSON.stringify(a)},${v ?? 0});true;`);
  }, []);

  const onMessage = useCallback((e: WebViewMessageEvent) => {
    try {
      const m = JSON.parse(e.nativeEvent.data) as { t: string; s?: number; c?: number; d?: number };
      if (m.t === 'ready') setReady(true);
      else if (m.t === 'state') {
        setPlaying(m.s === 1 || m.s === 3);
        setEnded(m.s === 0);
        if (m.s === 1) setReady(true);
      } else if (m.t === 'time') setTime({ c: m.c ?? 0, d: m.d ?? 0 });
      else if (m.t === 'error') setFailed(true);
    } catch {
      /* ignore */
    }
  }, []);

  const toggle = () => {
    if (!ready) return;
    poke();
    if (ended) {
      cmd('seek', 0);
      cmd('play');
    } else cmd(playing ? 'pause' : 'play');
  };
  const toggleMute = () => {
    cmd(muted ? 'unmute' : 'mute');
    setMuted(!muted);
  };

  const seekFromX = (x: number, commit: boolean) => {
    const f = Math.min(1, Math.max(0, x / trackW.current));
    setScrub(f);
    if (commit) {
      cmd('seek', f * time.d);
      setTime((t) => ({ ...t, c: f * t.d }));
      setScrub(null);
    }
  };
  const [chrome, setChrome] = useState(true);
  const [fade] = useState(() => new Animated.Value(1));
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const poke = useCallback(() => {
    setChrome(true);
    if (hideTimer.current) clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => setChrome(false), 2200);
  }, []);
  useEffect(() => () => {
    if (hideTimer.current) clearTimeout(hideTimer.current);
  }, []);
  useEffect(() => {
    if (playing && !ended) poke();
  }, [playing, ended, poke]);
  const visible = !playing || ended || chrome || scrub != null;
  useEffect(() => {
    Animated.timing(fade, { toValue: visible ? 1 : 0, duration: 220, useNativeDriver: true }).start();
  }, [visible, fade]);

  const frac = scrub ?? (time.d > 0 ? time.c / time.d : 0);

  if (failed) {
    return (
      <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ height, backgroundColor: '#000', alignItems: 'center', justifyContent: 'center', gap: 10, padding: 20 }}>
        <Text size={13} style={{ color: '#fff', textAlign: 'center' }}>
          This video cannot be played here.
        </Text>
        <Pressable accessibilityRole="link" onPress={() => void Linking.openURL(`https://www.youtube.com/watch?v=${videoId}`)} style={{ flexDirection: 'row', gap: 6, alignItems: 'center', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.16)' }}>
          <ExternalLink size={14} color="#fff" />
          <Text size={12} style={{ color: '#fff' }}>
            Watch on YouTube
          </Text>
        </Pressable>
      </View>
    );
  }

  const showChrome = !playing || ended || chrome || scrub != null;
  const glass = { backgroundColor: 'rgba(0,0,0,0.42)', alignItems: 'center', justifyContent: 'center' } as const;

  return (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ height, backgroundColor: '#000', overflow: 'hidden' }}>
      <WebView
        ref={web}
        source={{ html, baseUrl: `${EMBED_ORIGIN}/opinion-threads/` }}
        originWhitelist={['*']}
        allowsInlineMediaPlayback
        mediaPlaybackRequiresUserAction={false}
        javaScriptEnabled
        setSupportMultipleWindows={false}
        onMessage={onMessage}
        onError={() => setFailed(true)}
        style={{ backgroundColor: '#000' }}
      />
      {/* Tap anywhere: play / pause. The controls fade in on tap and out again while playing. */}
      <Pressable accessibilityRole="button" accessibilityLabel={playing ? 'Pause' : 'Play'} onPress={toggle} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 28 }}>
        {!ready ? (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
            <ActivityIndicator color="#fff" />
          </View>
        ) : null}
        <Animated.View pointerEvents="none" style={{ flex: 1, opacity: fade }}>
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
            <View style={[glass, { width: 60, height: 60, borderRadius: 30 }]}>
              {ended ? <RotateCcw size={26} color="#fff" /> : playing ? <Pause size={26} color="#fff" fill="#fff" /> : <Play size={26} color="#fff" fill="#fff" style={{ marginLeft: 3 }} />}
            </View>
          </View>
          <View style={[glass, { position: 'absolute', top: 10, left: 10, paddingHorizontal: 10, height: 26, borderRadius: 13 }]}>
            <Text size={11} style={{ color: '#fff' }}>
              {mmss(scrub != null ? scrub * time.d : time.c)} / {mmss(time.d)}
            </Text>
          </View>
        </Animated.View>
      </Pressable>
      <Animated.View style={{ position: 'absolute', top: 10, right: 10, opacity: fade }} pointerEvents={showChrome ? 'auto' : 'none'}>
        <Pressable accessibilityRole="button" accessibilityLabel={muted ? 'Unmute' : 'Mute'} onPress={toggleMute} hitSlop={8} style={[glass, { width: 34, height: 34, borderRadius: 17 }]}>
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
        onLayout={(e) => (trackW.current = Math.max(1, e.nativeEvent.layout.width))}
        style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 28, justifyContent: 'flex-end' }}>
        <View pointerEvents="none" style={{ height: scrub != null ? 6 : 3, backgroundColor: 'rgba(255,255,255,0.28)' }}>
          <View style={{ width: `${Math.round(frac * 100)}%`, height: '100%', backgroundColor: '#D1FE17' }} />
        </View>
      </View>
    </View>
  );
}
