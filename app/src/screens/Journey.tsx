// "מהדלת עד הכיסא": לפני שעולים – מתי לצאת, איפה לעמוד על הרציף, לאיזה קרון לעלות ואיפה לשבת.
// הקרון נבחר לפי: חבר שמזמין > איפה החברים > הקרון הכי פנוי לפי נוסעים > מה שבדרך כלל פנוי.
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Text } from '../T';
import { Ionicons } from '../Icon';
import { CAR_LEN, Point, alongTrack, carStop, learnedPoints, useMyPos } from '../gps';
import { tagInfo } from '../crowd';
import { F, useT } from '../theme';
import { short, tap } from '../ui';
import { canSpeak, speak } from '../voice';
import { tr } from '../i18n';

export type Pick = { car: number; why: string; sure: boolean } | null;
type Props = {
  from: string; next: string; cars: number; pick: Pick; where: (n: number) => string; gps: boolean;
  when: string; delay: number; tags: string[]; seat: string; loadLabel?: string;
  onBoard: (n: number) => void; onGps?: () => void;
};

function Step({ i, icon, title, sub, last, children }: { i: number; icon: keyof typeof Ionicons.glyphMap; title: string; sub?: string; last?: boolean; children?: React.ReactNode }) {
  const { st, C } = useT();
  return (
    <View style={[st.row, { gap: 12 }]}>
      <View style={{ alignItems: 'center' }}>
        <View style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: C.tealSoft, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name={icon} size={16} color={C.teal} />
        </View>
        {!last && <View style={{ width: 2, flex: 1, minHeight: 12, backgroundColor: C.tealLine, marginVertical: 3 }} />}
      </View>
      <View style={{ flex: 1, paddingBottom: last ? 0 : 14 }} accessibilityLabel={`שלב ${i}: ${title}. ${sub ?? ''}`}>
        <Text style={[st.body, st.bold]}>{title}</Text>
        {!!sub && <Text style={[st.hint, { marginTop: 1 }]}>{sub}</Text>}
        {children}
      </View>
    </View>
  );
}

export default function Journey({ from, next, cars, pick, where, gps, when, delay, tags, seat, loadLabel, onBoard, onGps }: Props) {
  const { st, C } = useT();
  const [pts, setPts] = useState<Point[] | null>(null);
  useEffect(() => { let on = true; learnedPoints(from, next).then(p => on && setPts(p)); return () => { on = false; }; }, [from, next]);
  const pos = useMyPos(gps);
  const target = pick?.car ?? 0;
  const stop = pts && target ? carStop(pts, target) : null;
  const me = pos && pos.acc < 60 ? alongTrack(pos.lat, pos.lon, from, next) : null;
  const near = me != null && Math.abs(me) < 400; // רק כשבאמת על הרציף

  // איפה לעמוד
  let stand: string, standSub: string;
  if (!target) { stand = 'בכל מקום לאורך הרציף'; standSub = 'עוד אין דיווחים על הרכבת הזו – תהיו הראשונים לדווח כשתעלו'; }
  else if (stop && near) {
    const d = Math.round(stop.at - me!);
    stand = Math.abs(d) <= CAR_LEN / 2 ? 'אתם במקום הנכון ✓' : `לכו עוד כ-${Math.abs(d)} מ' ${d > 0 ? `לכיוון ${short(next)}` : 'לכיוון ההפוך'}`;
    standSub = `לפי ${stop.n} עליות קודמות בתחנה הזו`;
  } else if (stop) {
    const d = Math.round(stop.at);
    stand = Math.abs(d) < 15 ? 'באמצע הרציף' : `כ-${Math.abs(d)} מ' מאמצע הרציף, ${d > 0 ? `לכיוון ${short(next)}` : 'לכיוון ההפוך'}`;
    standSub = gps ? 'כשתגיעו לרציף נראה לכם כמה ללכת' : 'הפעילו מיקום כדי לראות בדיוק כמה ללכת';
  } else {
    stand = `${where(target)} של הרכבת – ${target <= cars / 2 ? `בצד של ${short(next)}` : 'בצד ההפוך לכיוון הנסיעה'}`;
    standSub = 'כל עלייה עם מיקום מלמדת את האפליקציה איפה בדיוק הקרון עוצר';
  }

  const N = Math.max(cars, target);
  const meCar = stop && near ? (stop.front - me!) / CAR_LEN : null; // 0 = הקצה הקדמי של קרון 1
  const pct = (x: number) => `${Math.max(0, Math.min(100, (x / N) * 100))}%` as const;

  return (
    <View style={[st.card, { borderWidth: 2, borderColor: C.tealLine }]}>
      <View style={[st.rowC, { gap: 10, marginBottom: 14 }]}>
        <View style={{ flex: 1 }}>
          <Text style={[st.hint, { fontFamily: F.m, color: C.teal }]}>מהדלת עד הכיסא</Text>
          <Text style={[st.h3, { fontSize: 22, marginTop: 2 }]}>{target ? `עולים לקרון ${target}` : 'בוחרים קרון'}</Text>
          {!!pick?.why && <Text style={st.hint}>{pick.why}</Text>}
        </View>
        {canSpeak && (
          <Pressable onPress={() => { tap(); speak([target ? `עולים לקרון ${target}` : 'בוחרים קרון', when, stand, seat].map(x => tr(x)).join('. '), true); }} hitSlop={8}
            accessibilityLabel="הקראה" style={({ pressed }) => [{ width: 40, height: 40, borderRadius: 20, backgroundColor: C.tealSoft, alignItems: 'center', justifyContent: 'center' }, pressed && { opacity: .7 }]}>
            <Ionicons name="volume-high" size={20} color={C.teal} />
          </Pressable>
        )}
        {!!target && (
          <View style={{ width: 58, height: 58, borderRadius: 16, backgroundColor: C.coral, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ fontFamily: F.x, fontSize: 28, color: '#fff' }}>{target}</Text>
          </View>
        )}
      </View>

      <Step i={1} icon="time-outline" title={when} sub={delay >= 2 ? `⏱️ לפי נוסעים ברכבת – מאחרת ${delay} דק׳` : undefined} />

      <Step i={2} icon="walk-outline" title={stand} sub={standSub}>
        {!!target && (
          <View style={{ marginTop: 10 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 3 }}>
              <Text style={[st.hint, { fontSize: 11, color: C.teal, fontFamily: F.m }]}>← {short(next)}</Text>
              <Text style={[st.hint, { fontSize: 11 }]}>סוף הרכבת</Text>
            </View>
            <View style={{ height: 26, flexDirection: 'row', gap: 2 }}>
              {Array.from({ length: N }, (_, i) => i + 1).map(n => (
                <View key={n} style={{ flex: 1, borderRadius: 5, backgroundColor: n === target ? C.coral : C.off, alignItems: 'center', justifyContent: 'center', borderTopLeftRadius: n === 1 ? 12 : 5, borderBottomLeftRadius: n === 1 ? 12 : 5 }}>
                  <Text style={{ fontSize: 10, fontFamily: F.b, color: n === target ? '#fff' : C.mut }}>{n}</Text>
                </View>
              ))}
            </View>
            <View style={{ height: 6, marginTop: 4, borderRadius: 3, backgroundColor: C.line }}>
              {meCar != null && <View style={{ position: 'absolute', left: pct(meCar), top: -6, marginLeft: -9, width: 18, height: 18, borderRadius: 9, backgroundColor: '#1a73e8', borderWidth: 3, borderColor: '#fff' }} />}
            </View>
            {!gps && onGps && (
              <Pressable onPress={() => { tap(); onGps(); }} hitSlop={6} style={{ marginTop: 6 }}>
                <Text style={[st.hint, { color: C.teal, fontFamily: F.m }]}>📍 הפעלת מיקום – לראות איפה אני על הרציף</Text>
              </Pressable>
            )}
          </View>
        )}
      </Step>

      <Step i={3} icon="train-outline" title={target ? `עולים לקרון ${target}${loadLabel ? ` · ${loadLabel}` : ''}` : 'עולים לקרון שנראה לכם'}
        sub={tags.length ? tags.slice(0, 3).map(t => `${tagInfo(t)?.e} ${tagInfo(t)?.label}`).join(' · ') : undefined} />

      <Step i={4} icon="person-outline" title={seat} last />

      {!!target && (
        <Pressable onPress={() => { tap(); onBoard(target); }} style={({ pressed }) => [st.rowC, { gap: 8, justifyContent: 'center', marginTop: 16, paddingVertical: 13, borderRadius: 14, backgroundColor: C.teal }, pressed && { opacity: .85 }]}>
          <Ionicons name="checkmark-circle" size={20} color="#fff" />
          <Text style={[st.body, st.bold, { color: '#fff' }]}>עליתי לקרון {target}</Text>
        </Pressable>
      )}
    </View>
  );
}
