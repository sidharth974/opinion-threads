import { SvgXml } from 'react-native-svg';
import { View } from 'react-native';
import { WebView } from 'react-native-webview';

/**
 * Plays a DiceBear animated avatar. The animation is CSS inside the SVG, which react-native-svg can't run, so it
 * is shown in a tiny script-free WebView over the static drawing. Use it sparingly (a few large avatars, not lists).
 */
export function MovingAvatar({ animatedXml, staticXml, size }: { animatedXml: string; staticXml: string; size: number }) {
  const html = `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body{margin:0;height:100%;background:transparent;overflow:hidden}svg{display:block;width:100%;height:100%}</style></head><body>${animatedXml}</body></html>`;
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, overflow: 'hidden' }} pointerEvents="none">
      <SvgXml xml={staticXml} width={size} height={size} style={{ position: 'absolute' }} />
      <WebView
        source={{ html }}
        originWhitelist={['about:*']}
        javaScriptEnabled={false}
        scrollEnabled={false}
        bounces={false}
        overScrollMode="never"
        setSupportMultipleWindows={false}
        showsHorizontalScrollIndicator={false}
        showsVerticalScrollIndicator={false}
        style={{ width: size, height: size, backgroundColor: 'transparent' }}
        containerStyle={{ backgroundColor: 'transparent' }}
      />
    </View>
  );
}
