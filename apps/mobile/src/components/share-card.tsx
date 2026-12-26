import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { forwardRef } from 'react';
import { View } from 'react-native';
import Svg, { Circle, G, Path, Rect, Text as SvgText } from 'react-native-svg';

import { wrapText } from '@/lib/wrap-text';

export type ShareCardData = { title: string; options: { label: string; pct: number | null }[]; votes: number; mine: string | null };

const W = 1080;
const H = 1350;

/** Off-screen poster for sharing (rendered small, exported at 1080x1350). */
export const ShareCard = forwardRef<Svg, { data: ShareCardData }>(function ShareCard({ data }, ref) {
  const lines = wrapText(data.title, 26, 5);
  const top = 330;
  const lineH = 78;
  const optsTop = top + lines.length * lineH + 70;
  const showPct = data.options.every((o) => o.pct !== null);
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: -2000, top: 0, width: W / 4, height: H / 4 }}>
      <Svg ref={ref} width={W / 4} height={H / 4} viewBox={`0 0 ${W} ${H}`}>
        <Rect width={W} height={H} fill="#F6F7FA" />
        <Rect x={0} y={0} width={W} height={14} fill="#D1FE17" />
        <Circle cx={130} cy={150} r={62} fill="#D1FE17" />
        <G transform="translate(99 119) scale(1.3)" fill="none" stroke="#101010" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
          <Path d="M16 10a2 2 0 0 1-2 2H6.828a2 2 0 0 0-1.414.586l-2.202 2.202A.71.71 0 0 1 2 14.286V4a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
          <Path d="M20 9a2 2 0 0 1 2 2v10.286a.71.71 0 0 1-1.212.502l-2.202-2.202A2 2 0 0 0 17.172 19H10a2 2 0 0 1-2-2v-1" />
        </G>
        <SvgText x={215} y={168} fontSize={44} fontWeight="700" fill="#101010">
          Opinion Threads
        </SvgText>
        {lines.map((l, i) => (
          <SvgText key={i} x={80} y={top + i * lineH} fontSize={64} fontWeight="700" fill="#101010">
            {l}
          </SvgText>
        ))}
        {data.options.slice(0, 3).map((o, i) => {
          const y = optsTop + i * 150;
          const pct = o.pct ?? 0;
          return (
            <G key={i}>
              <Rect x={80} y={y} width={920} height={116} rx={28} fill="#FFFFFF" stroke="#E3E6EE" strokeWidth={3} />
              {showPct ? <Rect x={80} y={y} width={Math.max(40, (920 * pct) / 100)} height={116} rx={28} fill="#D1FE17" opacity={0.85} /> : null}
              <SvgText x={116} y={y + 73} fontSize={44} fontWeight="600" fill="#101010">
                {o.label.slice(0, 22)}
              </SvgText>
              {showPct ? (
                <SvgText x={964} y={y + 73} fontSize={44} fontWeight="700" fill="#101010" textAnchor="end">
                  {pct}%
                </SvgText>
              ) : null}
            </G>
          );
        })}
        <SvgText x={80} y={H - 130} fontSize={36} fill="#5B6275">
          {data.votes} vote{data.votes === 1 ? '' : 's'}{data.mine ? ` · I picked ${data.mine.slice(0, 22)}` : ''}
        </SvgText>
        <SvgText x={80} y={H - 70} fontSize={36} fontWeight="600" fill="#101010">
          Pick a side. Talk it out. Opinion Threads
        </SvgText>
      </Svg>
    </View>
  );
});

/** Exports the card to a PNG in the cache folder and opens the system share sheet. */
export async function shareCardImage(svg: Svg | null): Promise<void> {
  if (!svg) throw new Error('Card not ready');
  const b64 = await new Promise<string>((resolve, reject) => {
    try {
      // react-native-svg exposes toDataURL on the native Svg instance.
      (svg as unknown as { toDataURL: (cb: (s: string) => void, o?: { width: number; height: number }) => void }).toDataURL((s) => resolve(s), { width: W, height: H });
    } catch (e) {
      reject(e instanceof Error ? e : new Error('Could not render the card'));
    }
  });
  const uri = `${FileSystem.cacheDirectory}poll-card-${Date.now()}.png`;
  await FileSystem.writeAsStringAsync(uri, b64, { encoding: FileSystem.EncodingType.Base64 });
  if (!(await Sharing.isAvailableAsync())) throw new Error('Sharing is not available on this device');
  await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle: 'Share this poll' });
}
