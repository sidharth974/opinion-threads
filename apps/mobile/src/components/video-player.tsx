import { Image } from 'expo-image';
import { ExternalLink } from 'lucide-react-native';
import { useCallback, useMemo, useRef, useState, type ComponentRef } from 'react';
import { Linking, Pressable, useWindowDimensions, View } from 'react-native';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';

import { PlayerChrome } from '@/components/player-chrome';
import { Text } from '@/components/ui/text';

// YouTube refuses to play (error 153) when the embed is a top-level page with no referrer, so the player lives in an
// iframe on a real https origin. YouTube's own controls are switched off (controls=0); ours (PlayerChrome) are drawn on top.
const EMBED_ORIGIN = 'https://sidharth974.github.io';

function playerHtml(videoId: string, muted: boolean, autoplay: boolean): string {
  const id = videoId.replace(/[^\w-]/g, '').slice(0, 20);
  return `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="strict-origin-when-cross-origin">
<style>html,body{margin:0;height:100%;background:#000;overflow:hidden}#p{position:absolute;inset:0;width:100%;height:100%}</style></head><body><div id="p"></div>
<script>
var P,timer;
function send(o){window.ReactNativeWebView.postMessage(JSON.stringify(o))}
function tick(){if(P&&P.getCurrentTime)send({t:'time',c:P.getCurrentTime(),d:P.getDuration()})}
function onYouTubeIframeAPIReady(){
  P=new YT.Player('p',{width:'100%',height:'100%',videoId:'${id}',
    playerVars:{controls:0,playsinline:1,rel:0,modestbranding:1,fs:0,disablekb:1,iv_load_policy:3,autoplay:${autoplay ? 1 : 0},mute:${muted ? 1 : 0},loop:0,origin:'${EMBED_ORIGIN}'},
    events:{
      onReady:function(){${muted ? 'P.mute();' : ''}send({t:'ready',d:P.getDuration()});${autoplay ? 'P.playVideo();' : ''}timer=setInterval(tick,250)},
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

/** Height for a video: landscape is 16:9; Shorts are 9:16 but capped so they never fill more than ~62% of the screen. */
export function useVideoHeight(width: number, short: boolean): number {
  const { height } = useWindowDimensions();
  return short ? Math.min(width * (16 / 9), height * 0.62) : width * (9 / 16);
}

/**
 * Inline YouTube player in our own UI. Sizes itself to the video's shape; a Short is loaded in a landscape frame and
 * cropped to its portrait picture, so YouTube's Shorts overlay (logo, like, share) never appears.
 */
export function VideoPlayer({ videoId, short, poster, autoPlay = true, startMuted = false }: { videoId: string; short: boolean; /** Thumbnail shown until the video starts and after it ends (hides YouTube's end screen). */ poster?: string | null; autoPlay?: boolean; startMuted?: boolean }) {
  const web = useRef<ComponentRef<typeof WebView>>(null);
  const [cw, setCw] = useState(0);
  const ch = useVideoHeight(cw || 360, short);
  const [ready, setReady] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [ended, setEnded] = useState(false);
  const [started, setStarted] = useState(false);
  const [muted, setMuted] = useState(startMuted);
  const [failed, setFailed] = useState(false);
  const [time, setTime] = useState({ c: 0, d: 0 });

  const html = useMemo(() => playerHtml(videoId, startMuted, autoPlay), [videoId, startMuted, autoPlay]);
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
        if (m.s === 1) {
          setReady(true);
          setStarted(true);
        }
      } else if (m.t === 'time') setTime({ c: m.c ?? 0, d: m.d ?? 0 });
      else if (m.t === 'error') setFailed(true);
    } catch {
      /* ignore */
    }
  }, []);

  if (failed) {
    return (
      <View onLayout={(e) => setCw(e.nativeEvent.layout.width)} style={{ height: ch, backgroundColor: '#000', alignItems: 'center', justifyContent: 'center', gap: 10, padding: 20 }}>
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

  // The player frame is always landscape (16:9); for a Short the portrait picture is its centre column, the rest is cropped.
  const frameW = short ? ch * (16 / 9) : cw || 360;
  const frameLeft = ((cw || 360) - frameW) / 2;

  return (
    <View onLayout={(e) => setCw(e.nativeEvent.layout.width)} style={{ height: ch, backgroundColor: '#000', overflow: 'hidden' }}>
      <View style={{ position: 'absolute', top: 0, left: frameLeft, width: frameW, height: ch }}>
        <WebView
          ref={web}
          source={{ html, baseUrl: `${EMBED_ORIGIN}/opinion-threads/` }}
          originWhitelist={['*']}
          allowsInlineMediaPlayback
          mediaPlaybackRequiresUserAction={false}
          javaScriptEnabled
          scrollEnabled={false}
          setSupportMultipleWindows={false}
          onMessage={onMessage}
          onError={() => setFailed(true)}
          style={{ flex: 1, backgroundColor: '#000' }}
        />
      </View>
      {poster && (!started || ended) ? (
        <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: frameLeft, width: frameW, height: ch, backgroundColor: '#000' }}>
          <Image source={{ uri: poster }} contentFit="cover" style={{ width: '100%', height: '100%' }} />
        </View>
      ) : null}
      <PlayerChrome
        ready={ready}
        playing={playing}
        ended={ended}
        muted={muted}
        current={time.c}
        duration={time.d}
        onToggle={() => {
          if (ended) {
            cmd('seek', 0);
            cmd('play');
          } else cmd(playing ? 'pause' : 'play');
        }}
        onMute={() => {
          cmd(muted ? 'unmute' : 'mute');
          setMuted(!muted);
        }}
        onSeek={(f) => {
          cmd('seek', f * time.d);
          setTime((t) => ({ ...t, c: f * t.d }));
        }}
      />
    </View>
  );
}
