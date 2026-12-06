// סצנה חיה בכותרת: קו רקיע של עיר, דקלים, מסילה – ורכבת שחוצה את המסך כל הזמן.
// השמיים לפי השעה: שמש בבוקר, שקיעה בערב, ירח וחלונות מוארים בלילה.
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, View } from 'react-native';
import Svg, { Circle, Defs, G, Path, Rect, Stop, RadialGradient } from 'react-native-svg';

const H = 74;
/** צבעי השמיים בכותרת (למעלה, למטה) – לפי השעה */
export const SKY: Record<'day' | 'dusk' | 'night', [string, string]> = { day: ['#0c4f57', '#14897c'], dusk: ['#2b1d3f', '#a8473f'], night: ['#091a1d', '#0e4440'] };

type Sky = 'day' | 'dusk' | 'night';
export const skyNow = (): Sky => { const h = new Date().getHours(); return h >= 6 && h < 17 ? 'day' : h >= 17 && h < 19 ? 'dusk' : 'night'; };

// בניינים: [x יחסי 0..1, רוחב, גובה]
const B: [number, number, number][] = [
  [.02, 22, 30], [.07, 16, 44], [.11, 26, 24], [.17, 18, 52], [.22, 30, 34], [.29, 14, 26], [.33, 24, 60], [.39, 20, 38],
  [.45, 34, 28], [.53, 18, 48], [.58, 26, 32], [.65, 16, 56], [.70, 28, 30], [.77, 20, 42], [.82, 32, 26], [.89, 18, 50], [.94, 26, 34],
];
const PALMS = [.15, .49, .86];

function Palm({ x, y, c }: { x: number; y: number; c: string }) {
  return (
    <G>
      <Path d={`M${x} ${y} Q${x + 3} ${y - 14} ${x + 1} ${y - 26}`} stroke={c} strokeWidth={2.4} fill="none" />
      {[-60, -25, 15, 50, 85].map(a => (
        <Path key={a} d={`M${x + 1} ${y - 26} q${Math.cos((a - 90) * Math.PI / 180) * 9} ${Math.sin((a - 90) * Math.PI / 180) * 9 + 2} ${Math.cos((a - 90) * Math.PI / 180) * 15} ${Math.sin((a - 90) * Math.PI / 180) * 6 + 8}`} stroke={c} strokeWidth={2.6} strokeLinecap="round" fill="none" />
      ))}
    </G>
  );
}

function MiniTrain() {
  // קטר + 3 קרונות, לבן עם פס אדום, חלונות מוארים
  return (
    <Svg width={150} height={22} viewBox="0 0 150 22">
      {[0, 37, 74].map(x => (
        <G key={x}>
          <Rect x={x} y={2} width={35} height={15} rx={3} fill="#f4f7f6" />
          {[4, 12, 20, 28].map(w => <Rect key={w} x={x + w} y={5} width={5} height={5} rx={1} fill="#ffd98a" />)}
          <Rect x={x} y={12} width={35} height={2} fill="#ff4f45" />
          <Circle cx={x + 7} cy={18.5} r={2.2} fill="#1b2a2c" /><Circle cx={x + 28} cy={18.5} r={2.2} fill="#1b2a2c" />
        </G>
      ))}
      <Path d="M111 2 L136 2 Q146 3 149 13 L149 17 L111 17 Z" fill="#f4f7f6" />
      <Path d="M135 4 Q143 5 146 11 L135 11 Z" fill="#2c5e63" />
      <Rect x={111} y={12} width={38} height={2} fill="#ff4f45" />
      <Circle cx={148} cy={15} r={1.4} fill="#fff6c8" />
      <Circle cx={118} cy={18.5} r={2.2} fill="#1b2a2c" /><Circle cx={140} cy={18.5} r={2.2} fill="#1b2a2c" />
    </Svg>
  );
}

export default function Scene() {
  const [w, setW] = useState(0);
  const [sky] = useState(skyNow);
  const x = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!w) return;
    const a = Animated.loop(Animated.sequence([
      Animated.timing(x, { toValue: 1, duration: 9000, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      Animated.delay(1600),
    ]));
    x.setValue(0); a.start(); return () => a.stop();
  }, [w]);
  const far = sky === 'night' ? 'rgba(255,255,255,.07)' : 'rgba(255,255,255,.10)';
  const near = sky === 'night' ? '#0a191b' : sky === 'dusk' ? '#3a1f2c' : '#0b3f40';
  const orb = sky === 'night' ? { c: '#f3f0dc', g: 'rgba(243,240,220,.25)' } : sky === 'dusk' ? { c: '#ff8a4c', g: 'rgba(255,138,76,.45)' } : { c: '#ffd166', g: 'rgba(255,209,102,.45)' };
  const ground = H - 14;
  return (
    <View style={{ height: H, marginHorizontal: -16, marginTop: 6, overflow: 'hidden', direction: 'ltr' } as any} onLayout={e => setW(e.nativeEvent.layout.width)} pointerEvents="none">
      {w > 0 && <>
        <Svg width={w} height={H} style={{ position: 'absolute' }}>
          <Defs>
            <RadialGradient id="glow" cx="50%" cy="50%" r="50%">
              <Stop offset="0" stopColor={orb.g} /><Stop offset="1" stopColor={orb.g} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Circle cx={w * .78} cy={20} r={30} fill="url(#glow)" />
          <Circle cx={w * .78} cy={20} r={11} fill={orb.c} />
          {sky === 'night' && <Circle cx={w * .78 + 5} cy={16} r={9} fill="#0f2626" />}
          {sky === 'night' && [.1, .23, .41, .56, .63, .92].map((p, i) => <Circle key={p} cx={w * p} cy={6 + (i * 7) % 20} r={1} fill="#fff" opacity={.7} />)}
          {/* בניינים רחוקים */}
          {B.map(([p, bw, bh], i) => <Rect key={i} x={w * p} y={ground - bh} width={bw} height={bh} rx={2} fill={far} />)}
          {/* חלונות מוארים בלילה ובשקיעה */}
          {sky !== 'day' && B.map(([p, bw, bh], i) => Array.from({ length: Math.floor(bh / 10) }, (_, r) => (i * 3 + r) % 3 === 0 ? <Rect key={`${i}-${r}`} x={w * p + 4 + ((r * 7) % (bw - 8))} y={ground - bh + 5 + r * 10} width={3} height={3} fill="#ffd98a" opacity={.8} /> : null))}
          {PALMS.map(p => <Palm key={p} x={w * p} y={ground} c={near} />)}
          {/* מסילה */}
          <Rect x={0} y={ground} width={w} height={14} fill={near} />
          <Rect x={0} y={ground + 2} width={w} height={1.5} fill="rgba(255,255,255,.35)" />
          {Array.from({ length: Math.ceil(w / 10) }, (_, i) => <Rect key={i} x={i * 10} y={ground + 4} width={5} height={2} fill="rgba(255,255,255,.12)" />)}
        </Svg>
        <Animated.View style={{ position: 'absolute', top: ground - 19, left: 0, transform: [{ translateX: x.interpolate({ inputRange: [0, 1], outputRange: [-160, w + 10] }) }] }}>
          <MiniTrain />
        </Animated.View>
      </>}
    </View>
  );
}
