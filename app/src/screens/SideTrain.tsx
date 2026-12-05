// הרכבת במבט מהצד – כמו שהיא נראית מהרציף: קטר, קרונות (קומה אחת או שתיים), חלונות, דלתות וגלגלים.
// בכל קרון: פס בצבע העומס, נוסעים בחלונות לפי כמה עמוס, והחברים שלך בחלון. כשהרכבת בנסיעה – המסילה זזה.
import { useEffect, useRef } from 'react';
import { Animated, Easing, Pressable, ScrollView, View } from 'react-native';
import Svg, { Circle, Defs, G, Line, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { Text } from '../T';
import { Member } from '../useGroup';
import { CarCrowd, Crowd, bestLoad } from '../crowd';
import { F, useT } from '../theme';
import { Avatar, carLoad, loads, tap } from '../ui';

const CW = 150, CH = 84; // קרון
const LW = 128;          // קטר

type Props = {
  cars: number; double: boolean; myCar: number; meId: string; moving: boolean;
  byCar: (n: number) => Member[]; crowd?: Crowd; onOpen: (n: number) => void;
};

// נוסעים בחלונות: כמה ראשים לפי העומס (משתנה קצת בין קרונות, כדי שלא ייראה מועתק)
const heads = (load: number, n: number) => (load === 3 ? 9 + (n % 3) : load === 2 ? 5 + (n % 2) : load === 1 ? 1 + (n % 2) : 0);

function Windows({ y, h, load, n, row }: { y: number; h: number; load: number; n: number; row: number }) {
  const xs = [30, 48, 66, 84, 102, 120 - 4].slice(0, 5); // 5 חלונות בין הדלתות
  const count = heads(load, n + row * 7);
  const filled = new Set<number>();
  for (let i = 0; filled.size < Math.min(count, xs.length); i++) filled.add((i * 3 + n + row) % xs.length);
  return (
    <G>
      {xs.map((x, i) => (
        <G key={i}>
          <Rect x={x} y={y} width={15} height={h} rx={3} fill="url(#glass)" />
          {filled.has(i) && <>
            <Circle cx={x + 7.5} cy={y + h * 0.45} r={h * 0.2} fill="#0d2226" opacity={0.75} />
            <Rect x={x + 3.5} y={y + h * 0.62} width={8} height={h * 0.38} rx={3} fill="#0d2226" opacity={0.75} />
          </>}
          <Rect x={x + 1} y={y + 1} width={5} height={h - 2} rx={2} fill="#fff" opacity={0.12} />
        </G>
      ))}
    </G>
  );
}

function Bogie({ x }: { x: number }) {
  return (
    <G>
      <Rect x={x - 16} y={68} width={32} height={6} rx={2} fill="#3a464b" />
      {[x - 9, x + 9].map(cx => (
        <G key={cx}>
          <Circle cx={cx} cy={77} r={6} fill="#22292c" />
          <Circle cx={cx} cy={77} r={2.2} fill="#8a979c" />
        </G>
      ))}
    </G>
  );
}

function CarSvg({ n, double, stripe, load, mine }: { n: number; double: boolean; stripe: string; load: number; mine: boolean }) {
  return (
    <Svg width={CW} height={CH} viewBox={`0 0 ${CW} ${CH}`}>
      <Defs>
        <LinearGradient id="body" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#ffffff" /><Stop offset="1" stopColor="#e3eaed" />
        </LinearGradient>
        <LinearGradient id="glass" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#35626a" /><Stop offset="1" stopColor="#173a40" />
        </LinearGradient>
      </Defs>
      <Bogie x={30} /><Bogie x={120} />
      <Rect x={2} y={double ? 4 : 12} width={146} height={double ? 64 : 56} rx={11} fill="url(#body)" stroke={mine ? '#ff4d5a' : '#b9c6cb'} strokeWidth={mine ? 3 : 1.2} />
      <Rect x={8} y={double ? 6 : 14} width={134} height={3} rx={1.5} fill="#cfd9dc" />
      {double ? <>
        <Windows y={14} h={15} load={load} n={n} row={0} />
        <Windows y={38} h={15} load={load} n={n} row={1} />
      </> : <Windows y={24} h={20} load={load} n={n} row={0} />}
      {/* דלתות בקצוות */}
      {[8, 128].map(x => (
        <G key={x}>
          <Rect x={x} y={double ? 32 : 22} width={14} height={double ? 34 : 44} rx={2} fill="#c6d1d5" stroke="#9fb0b6" strokeWidth={0.8} />
          <Rect x={x + 3} y={double ? 36 : 26} width={8} height={double ? 12 : 16} rx={2} fill="url(#glass)" />
          <Line x1={x + 7} y1={double ? 32 : 22} x2={x + 7} y2={66} stroke="#9fb0b6" strokeWidth={0.8} />
        </G>
      ))}
      <Rect x={2} y={60} width={146} height={5} fill={stripe} />
      <Rect x={10} y={66} width={130} height={3} rx={1} fill="#56656b" />
    </Svg>
  );
}

function LocoSvg() {
  // החזית שמאלה (נהפך בשפות מימין לשמאל)
  return (
    <Svg width={LW} height={CH} viewBox={`0 0 ${LW} ${CH}`}>
      <Defs>
        <LinearGradient id="loco" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#0c4a50" /><Stop offset="1" stopColor="#06363b" />
        </LinearGradient>
        <LinearGradient id="wind" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#5d8f97" /><Stop offset="1" stopColor="#1c3f45" />
        </LinearGradient>
      </Defs>
      {/* פנטוגרף */}
      <Path d="M58 14 L74 2 L90 14" stroke="#4b585d" strokeWidth={1.6} fill="none" />
      <Line x1={70} y1={2} x2={80} y2={2} stroke="#4b585d" strokeWidth={2} />
      <Bogie x={34} /><Bogie x={100} />
      <Path d="M30 14 L122 14 Q126 14 126 18 L126 66 L6 66 Q4 66 4 62 L8 40 Q12 18 30 14 Z" fill="url(#loco)" />
      <Path d="M12 38 Q16 22 32 19 L40 19 L40 38 Z" fill="url(#wind)" />
      <Rect x={50} y={24} width={18} height={14} rx={3} fill="url(#wind)" opacity={0.9} />
      <Rect x={50} y={42} width={10} height={20} rx={2} fill="#0a2c30" stroke="#2a5a60" strokeWidth={0.8} />
      {[78, 94, 110].map(x => <Rect key={x} x={x} y={26} width={10} height={20} rx={1.5} fill="#0a2c30" opacity={0.8} />)}
      <Rect x={4} y={56} width={122} height={5} fill="#ff4d5a" />
      <Circle cx={10} cy={50} r={3} fill="#fff8d6" />
      <Rect x={8} y={66} width={116} height={3} rx={1} fill="#2b3438" />
    </Svg>
  );
}

/** מסילה עם אדנים. בנסיעה – האדנים זזים (תחושת תנועה) */
function Rails({ width, moving }: { width: number; moving: boolean }) {
  const x = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!moving) { x.stopAnimation(); x.setValue(0); return; }
    const a = Animated.loop(Animated.timing(x, { toValue: 1, duration: 450, easing: Easing.linear, useNativeDriver: true }));
    a.start(); return () => a.stop();
  }, [moving]);
  const n = Math.ceil(width / 14) + 2;
  return (
    <View style={{ height: 12, width, overflow: 'hidden', marginTop: -3, direction: 'ltr' }}>
      <Animated.View style={{ flexDirection: 'row', transform: [{ translateX: x.interpolate({ inputRange: [0, 1], outputRange: [0, 14] }) }], marginStart: -14 }}>
        {Array.from({ length: n }, (_, i) => <View key={i} style={{ width: 8, height: 9, marginHorizontal: 3, marginTop: 2, backgroundColor: '#8a7a68', borderRadius: 1 }} />)}
      </Animated.View>
      <View style={{ position: 'absolute', top: 2, left: 0, right: 0, height: 3, backgroundColor: '#7d8a90' }} />
    </View>
  );
}

export default function SideTrain({ cars, double, myCar, meId, moving, byCar, crowd = {}, onOpen }: Props) {
  const { st, C } = useT();
  const L = loads(C);
    const total = LW + cars * (CW + 6) + 24;
  return (
    <View style={{ marginTop: 12, marginHorizontal: -18 }}>
      {/* תמיד מהקטר שמאלה – כמו פס הרציף שבכרטיס (קרון 1 בחזית, משמאל) */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ direction: 'ltr' } as any} contentContainerStyle={{ paddingHorizontal: 12 }}>
        <View style={{ direction: 'ltr' }}>
          <View style={{ flexDirection: 'row', alignItems: 'flex-end' }}>
            <View style={{ marginTop: 22 }}><LocoSvg /></View>
            {Array.from({ length: cars }, (_, i) => i + 1).map(n => {
              const people = byCar(n);
              const best = bestLoad(carLoad(people), crowd[n] as CarCrowd | undefined);
              const ld = best ? L.find(l => l.v === best.v) : undefined;
              const mine = myCar === n;
              const friends = people.filter(m => m.id !== meId).slice(0, 3);
              return (
                <Pressable key={n} onPress={() => { tap(); onOpen(n); }} accessibilityLabel={`קרון ${n}${ld ? `, ${ld.label}` : ''}`} style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'flex-end' }, pressed && { opacity: .85 }]}>
                  <View style={{ width: 6, height: 6, marginBottom: 14, backgroundColor: '#56656b' }} />
                  <View>
                    <View style={[st.rowC, { gap: 4, height: 22, justifyContent: 'center' }]}>
                      <Text style={{ fontFamily: F.x, fontSize: 14, color: mine ? C.coral : C.deep }}>{n}</Text>
                      {mine && <Text style={{ fontFamily: F.b, fontSize: 11, color: C.coral }}>· אני</Text>}
                      {!!ld && <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: ld.color }} />}
                    </View>
                    <CarSvg n={n} double={double} stripe={ld?.color ?? C.teal} load={best?.v ?? 0} mine={mine} />
                    {friends.length > 0 && (
                      <View pointerEvents="none" style={{ position: 'absolute', top: 22 + (double ? 12 : 22), left: 0, right: 0, flexDirection: 'row', justifyContent: 'center', gap: 2 }}>
                        {friends.map(m => <Avatar key={m.id} m={m} size={22} />)}
                      </View>
                    )}
                  </View>
                </Pressable>
              );
            })}
          </View>
          <Rails width={total} moving={moving} />
        </View>
      </ScrollView>
      <Text style={[st.hint, { textAlign: 'center', marginTop: 6, fontSize: 12 }]}>{moving ? 'הרכבת בנסיעה · לחצו על קרון כדי לראות מושבים' : 'ככה הרכבת תיראה מהרציף · לחצו על קרון'}</Text>
    </View>
  );
}
