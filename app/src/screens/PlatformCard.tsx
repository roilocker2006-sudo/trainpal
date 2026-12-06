// "מי מחכה על הרציף": איפה עומדים הנוסעים שמחכים לרכבת הזו – ומול איזה קרון. שם יהיה צפוף.
import { View } from 'react-native';
import { Text } from '../T';
import { Ionicons } from '../Icon';
import { Platform } from '../platform';
import { F, useT } from '../theme';
import { short } from '../ui';

const heat = (n: number, max: number, C: ReturnType<typeof useT>['C']) => {
  if (!n) return { bg: C.tile, fg: C.mut };
  const r = n / Math.max(1, max);
  return r > .66 ? { bg: C.coral, fg: '#fff' } : r > .33 ? { bg: C.amber, fg: '#fff' } : { bg: C.green, fg: '#fff' };
};

export default function PlatformCard({ p, cars, dir, gps, onGps }: { p: Platform; cars: number; dir: string; gps: boolean; onGps?: () => void }) {
  const { st, C } = useT();
  const pc = p.perCar;
  const max = pc ? Math.max(...Object.values(pc)) : Math.max(...p.waits.map(w => w.n), 1);
  // סיכום במילים
  let line = '';
  if (pc) {
    const arr = Object.entries(pc).map(([c, n]) => ({ c: +c, n }));
    const top = [...arr].sort((a, b) => b.n - a.n)[0];
    const calm = [...arr].sort((a, b) => a.n - b.n || Math.abs(b.c - top.c) - Math.abs(a.c - top.c))[0];
    line = top.n ? `הכי הרבה ממתינים מול קרון ${top.c} · מול קרון ${calm.c} ${calm.n ? `רק ${calm.n}` : 'אין אף אחד'}` : '';
  } else {
    const z = { front: 0, mid: 0, back: 0 };
    for (const w of p.waits) z[w.off > 40 ? 'front' : w.off < -40 ? 'back' : 'mid'] += w.n;
    const k = (Object.keys(z) as (keyof typeof z)[]).sort((a, b) => z[b] - z[a])[0];
    line = `רוב הממתינים עומדים ${k === 'front' ? 'בחלק הקדמי' : k === 'back' ? 'בחלק האחורי' : 'באמצע'} של הרציף`;
  }
  return (
    <View style={st.card}>
      <View style={st.between}>
        <View style={{ flex: 1 }}>
          <Text style={st.h3}>מי מחכה על הרציף</Text>
          <Text style={st.hint}>{p.total === 1 ? 'נוסע אחד עם בקרון מחכה לרכבת הזו' : `${p.total} נוסעים עם בקרון מחכים לרכבת הזו`}</Text>
        </View>
        <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: C.tealSoft, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="people" size={20} color={C.teal} />
        </View>
      </View>

      {/* הרציף: ראש הרכבת משמאל, כמו בפס הקרונות */}
      <View style={{ direction: 'ltr', marginTop: 14 } as any}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: 4 }}><Ionicons name="arrow-back" size={12} color={C.mut} /><Text style={[st.hint, { fontSize: 11 }]}>{`לכיוון ${short(dir)}`}</Text></View>
        {pc ? (
          <View style={{ flexDirection: 'row', gap: 4 }}>
            {Array.from({ length: cars }, (_, i) => i + 1).map(c => {
              const h = heat(pc[c] ?? 0, max, C);
              return (
                <View key={c} style={{ flex: 1, alignItems: 'center' }}>
                  <View style={{ alignSelf: 'stretch', height: 34, borderRadius: 8, backgroundColor: h.bg, alignItems: 'center', justifyContent: 'center' }}>
                    <Text style={{ fontFamily: F.b, fontSize: 13, color: h.fg }}>{pc[c] ? String(pc[c]) : '–'}</Text>
                  </View>
                  <Text style={{ fontFamily: F.m, fontSize: 11, color: C.mut, marginTop: 3 }}>{String(c)}</Text>
                </View>
              );
            })}
          </View>
        ) : (
          <View style={{ height: 34, borderRadius: 8, backgroundColor: C.tile, overflow: 'hidden' }}>
            {p.waits.filter(w => Math.abs(w.off) <= 150).map(w => {
              const sz = 10 + Math.min(16, w.n * 3);
              return <View key={w.off} style={{ position: 'absolute', left: `${((150 - w.off) / 300) * 100}%`, top: 17 - sz / 2, marginLeft: -sz / 2, width: sz, height: sz, borderRadius: sz / 2, backgroundColor: heat(w.n, max, C).bg, opacity: .9 }} />;
            })}
          </View>
        )}
        {p.myOff !== null && Math.abs(p.myOff) <= 150 && !pc && (
          <View style={{ position: 'absolute', left: `${((150 - p.myOff) / 300) * 100}%`, top: 44, marginLeft: -14 }}>
            <Text style={{ fontFamily: F.b, fontSize: 11, color: C.coral }}>▲ אני</Text>
          </View>
        )}
      </View>

      {!!line && <Text style={[st.body, { marginTop: pc ? 10 : 16, fontFamily: F.m }]}>{line}</Text>}
      <Text style={[st.hint, { marginTop: 4 }]}>{pc ? 'שם הקרונות צפויים להתמלא. כדאי לעמוד מול קרון עם מעט ממתינים' : 'כשהאפליקציה תלמד איפה כל קרון עוצר בתחנה הזו – נראה גם מול איזה קרון'}</Text>
      {!gps && onGps && (
        <Text onPress={onGps} style={[st.hint, { marginTop: 8, color: C.teal, fontFamily: F.m }]}>הפעילו מיקום כדי שגם אתם תיספרו (בלי שם ובלי מיקום מדויק)</Text>
      )}
    </View>
  );
}
