// מפת הרכבת במבט מלמעלה: הקטר למעלה (כיוון הנסיעה), הקרונות אחד אחרי השני,
// בכל קרון רואים את שורות המושבים ואיפה כל חבר יושב. לחיצה על קרון פותחת את המושבים.
import { useEffect, useRef } from 'react';
import { Animated, Pressable, View, useWindowDimensions } from 'react-native';
import { Text } from '../T';
import { Ionicons } from '../Icon';
import { Member } from '../useGroup';
import { F, ROW, SIDE_START, useT } from '../theme';
import { Avatar, PopIn, carLoad, loads, short, tap } from '../ui';
import { SEAT_RE } from './Car';
import { CONF_TEXT, CarCrowd, Crowd, bestLoad, carTags, confOf, crowdText, tagInfo } from '../crowd';

const DECK_ROWS: Record<string, number> = { U: 12, L: 10, S: 16 };
const ROWS = 9; // שורות מושבים שמצוירות בכל קרון (מוקטן)
const COL: Record<string, number> = { A: 0, B: 1, C: 2, D: 3 };
// מושב A בצד ההתחלה של השורה (ימין בעברית), כמו במסך המושבים
const SIDE = SIDE_START;

type Props = {
  cars: number; unknown: boolean; myCar: number; meId: string; focus: number | null; to: string;
  byCar: (n: number) => Member[]; where: (n: number) => string; crowd?: Crowd;
  onOpen: (n: number) => void; onCount: () => void;
};

export default function TrainMap({ cars, unknown, myCar, meId, focus, to, byCar, where, crowd = {}, onOpen, onCount }: Props) {
  const { st, C } = useT();
  const { width } = useWindowDimensions();
  const W = Math.min(104, Math.max(80, Math.round((Math.min(width, 900) - 64) * 0.3))); // רוחב קרון
  const H = Math.round(W * 1.9); // אורך קרון
  return (
    <View style={{ marginTop: 12 }}>
      <View style={[st.rowC, { gap: 6, marginBottom: 8 }]}>
        <Ionicons name="arrow-up" size={14} color={C.teal} />
        <Text style={[st.hint, { fontFamily: F.m, color: C.teal }]}>כיוון הנסיעה – לכיוון {short(to)}</Text>
      </View>
      {/* קטר */}
      <View style={[st.rowC, { gap: 14 }]}>
        <View style={{ width: W, height: Math.round(W * 0.75), borderTopLeftRadius: W / 2, borderTopRightRadius: W / 2, borderBottomLeftRadius: 10, borderBottomRightRadius: 10, backgroundColor: C.deep, alignItems: 'center', justifyContent: 'center' }}>
          <View style={{ width: W * 0.55, height: 10, borderRadius: 5, backgroundColor: 'rgba(255,255,255,.35)', marginBottom: 8 }} />
          <Ionicons name="train" size={18} color="#fff" />
        </View>
        <Text style={[st.hint, { flex: 1 }]}>קטר · הצד הקדמי</Text>
      </View>
      {Array.from({ length: cars }, (_, i) => i + 1).map(n => (
        <CarRow key={n} n={n} W={W} H={H} people={byCar(n)} crowd={crowd[n]} mine={myCar === n} meId={meId} focus={focus === n} pos={where(n)} onPress={() => { tap(); onOpen(n); }} />
      ))}
      {unknown && (
        <>
          <Coupler W={W} />
          <Pressable onPress={() => { tap(); onCount(); }} style={[st.rowC, { gap: 14 }]} accessibilityLabel="אורך הרכבת לא ידוע – לספור קרונות">
            <View style={{ width: W, height: Math.round(H * 0.45), borderRadius: 16, borderWidth: 2, borderStyle: 'dashed', borderColor: C.mut, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={[st.h3, { color: C.mut }]}>?</Text>
            </View>
            <Text style={[st.hint, { flex: 1 }]}>אולי יש עוד קרונות. מי שבסוף בוחר "הקרון האחרון", או לוחצים כאן לספור.</Text>
          </Pressable>
        </>
      )}
    </View>
  );
}

const Coupler = ({ W }: { W: number }) => {
  const { C } = useT();
  return <View style={{ flexDirection: ROW }}><View style={{ width: W, alignItems: 'center' }}><View style={{ width: 14, height: 10, backgroundColor: C.line, borderRadius: 3 }} /></View><View style={{ flex: 1 }} /></View>;
};

function CarRow({ n, W, H, people, crowd, mine, meId, focus, pos, onPress }: { n: number; W: number; H: number; people: Member[]; crowd?: CarCrowd; mine: boolean; meId: string; focus: boolean; pos: string; onPress: () => void }) {
  const { st, C } = useT();
  const best = bestLoad(carLoad(people), crowd);
  const ld = best ? loads(C).find(l => l.v === best.v) : undefined;
  const usual = best?.src === 'usual';
  const scale = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (!focus) return;
    Animated.sequence([
      Animated.timing(scale, { toValue: 1.05, duration: 160, useNativeDriver: true }),
      Animated.spring(scale, { toValue: 1, friction: 4, useNativeDriver: true }),
    ]).start();
  }, [focus]);

  // מקום כל חבר בתוך הקרון: לפי המושב שבחר, אחרת במעבר באמצע
  const pad = 8, aisle = Math.round(W * 0.16);
  const seatW = (W - pad * 2 - aisle) / 4;
  const top = 16, rowH = (H - top * 2) / ROWS;
  const colX = (c: number) => pad + c * seatW + (c >= 2 ? aisle : 0);
  const seated = people.filter(p => p.seatId && SEAT_RE.test(p.seatId));
  const standing = people.filter(p => !seated.includes(p));
  const av = Math.round(Math.min(seatW + 4, 26));
  const friendNext = people.some(p => p.seat && p.id !== meId);

  return (
    <View>
      <Coupler W={W} />
      <Animated.View style={{ transform: [{ scale }] }}>
        <Pressable onPress={onPress} style={({ pressed }) => [st.rowC, { gap: 14, alignItems: 'center' }, pressed && { opacity: .85 }]}
          accessibilityLabel={`קרון ${n}, ${pos}, ${people.map(m => m.name).join(', ') || 'אין חברים'}${ld ? `, ${ld.label}` : ''}. לחצו לראות מושבים`}>
          {/* גוף הקרון מלמעלה */}
          <View style={{ width: W, height: H, borderRadius: 16, backgroundColor: mine ? C.mineBg : C.tile, borderWidth: mine || focus ? 2.5 : 1.5, borderColor: mine ? C.coral : focus ? C.teal : ld ? ld.color : C.line, borderStyle: usual && !mine && !focus ? 'dashed' : 'solid', overflow: 'hidden' }}>
            {/* דלתות בשני הקצוות */}
            {[0, 1].map(e => (
              <View key={e} style={{ position: 'absolute', left: 0, right: 0, [e ? 'bottom' : 'top']: 0, height: top - 4, flexDirection: 'row', justifyContent: 'space-between' }}>
                <View style={{ width: 4, backgroundColor: C.teal, opacity: .5 }} /><View style={{ width: 4, backgroundColor: C.teal, opacity: .5 }} />
              </View>
            ))}
            {/* מושבים */}
            {Array.from({ length: ROWS }, (_, r) => [0, 1, 2, 3].map(c => (
              <View key={`${r}${c}`} style={{ position: 'absolute', [SIDE]: colX(c) + 1.5, top: top + r * rowH + 1.5, width: seatW - 3, height: rowH - 3, borderRadius: 4, backgroundColor: ld ? ld.color : C.off, opacity: ld ? (usual ? 0.14 : 0.25) : 1 }} />
            )))}
            {/* חברים במושבים */}
            {seated.map(p => {
              const [d, r, c] = p.seatId!.split('-');
              const row = Math.min(ROWS - 1, Math.floor(((+r - 1) / DECK_ROWS[d]) * ROWS));
              return (
                <View key={p.id} style={{ position: 'absolute', [SIDE]: colX(COL[c]) + seatW / 2 - av / 2, top: top + row * rowH + rowH / 2 - av / 2 }}>
                  <PopIn><Avatar m={p} size={av} me={p.id === meId} ring /></PopIn>
                  {d !== 'S' && <Text style={{ position: 'absolute', bottom: -4, right: -4, fontSize: 10 }}>{d === 'U' ? '⬆️' : '⬇️'}</Text>}
                </View>
              );
            })}
            {/* בלי מושב – עומדים במעבר */}
            {standing.slice(0, 4).map((p, i) => (
              <View key={p.id} style={{ position: 'absolute', left: W / 2 - av / 2, top: H / 2 - (Math.min(standing.length, 4) * (av - 6)) / 2 + i * (av - 6) }}>
                <PopIn><Avatar m={p} size={av} me={p.id === meId} ring /></PopIn>
              </View>
            ))}
          </View>

          {/* פרטים בצד */}
          <View style={{ flex: 1, gap: 4 }}>
            <View style={[st.rowC, { gap: 8, flexWrap: 'wrap' }]}>
              <Text style={[st.carNo, { fontSize: 26, lineHeight: 30 }, mine && { color: C.coral }]}>קרון {n}</Text>
              {mine && <View style={st.hereTag}><Text style={st.hereText}>את/ה כאן</Text></View>}
            </View>
            <Text style={st.hint}>{pos}</Text>
            {people.length > 0 && <Text style={[st.body, { fontSize: 14 }]} numberOfLines={2}>{people.map(m => (m.id === meId ? 'אני' : m.name)).join(', ')}</Text>}
            {ld && (
              <View style={[st.rowC, { gap: 6 }]}>
                <View style={[st.row, { gap: 3 }]}>{[1, 2, 3].map(i => <View key={i} style={[st.meter, { width: 14, backgroundColor: ld.v >= i ? ld.color : C.off }]} />)}</View>
                <Text style={[st.meterText, { color: ld.color, marginTop: 0 }]}>{usual ? `בד"כ ${ld.label}` : ld.label}</Text>
              </View>
            )}
            {best && best.src !== 'friends' && <Text style={[st.hint, { fontSize: 11 }]}>{crowdText(crowd)}</Text>}
            {best && best.src !== 'friends' && !!confOf(0, crowd) && <Text style={[st.hint, { fontSize: 11, fontFamily: F.m, color: confOf(0, crowd) === 'high' ? C.green : confOf(0, crowd) === 'mid' ? C.amber : C.mut }]}>{CONF_TEXT[confOf(0, crowd)!]}</Text>}
            {carTags(people, crowd).length > 0 && (
              <View style={[st.rowC, { gap: 4, flexWrap: 'wrap' }]}>
                {carTags(people, crowd).slice(0, 3).map(t => (
                  <View key={t} style={{ paddingHorizontal: 7, paddingVertical: 2, borderRadius: 10, backgroundColor: C.tealSoft }}>
                    <Text style={{ fontSize: 11, color: C.ink }}>{tagInfo(t)?.e} {tagInfo(t)?.label}</Text>
                  </View>
                ))}
              </View>
            )}
            {friendNext && <Text style={[st.hint, { color: C.green, fontFamily: F.m }]}>💺 יש מקום ליד חבר</Text>}
            <Text style={[st.hint, { color: C.teal, fontFamily: F.m }]}>לראות מושבים ←</Text>
          </View>
        </Pressable>
      </Animated.View>
    </View>
  );
}
