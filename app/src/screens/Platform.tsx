// איפה לעמוד על הרציף: כדי שהדלת של הקרון של החברים תיפתח בדיוק מולכם.
// לומדים מכל עלייה (מיקום על הרציף + הקרון שאושר) איפה כל קרון עוצר בכל תחנה.
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { CAR_LEN, Point, alongTrack, carStop, learnedPoints, useMyPos } from '../gps';
import { F, useT } from '../theme';
import { short } from '../ui';

type Props = { from: string; next: string; cars: number; target: number; why: string; where: string; gps: boolean };

export default function PlatformGuide({ from, next, cars, target, why, where, gps }: Props) {
  const { st, C } = useT();
  const [pts, setPts] = useState<Point[] | null>(null);
  useEffect(() => { let on = true; learnedPoints(from, next).then(p => on && setPts(p)); return () => { on = false; }; }, [from, next]);
  const pos = useMyPos(gps);
  const stop = pts ? carStop(pts, target) : null;
  const me = pos && pos.acc < 60 ? alongTrack(pos.lat, pos.lon, from, next) : null;
  const near = me != null && Math.abs(me) < 400; // רק כשבאמת על הרציף

  // מה לעשות
  let line: string, sub: string;
  if (stop && near) {
    const d = Math.round(stop.at - me!);
    line = Math.abs(d) <= CAR_LEN / 2 ? 'אתם במקום הנכון ✓' : `לכו עוד כ-${Math.abs(d)} מ' ${d > 0 ? `לכיוון ${short(next)}` : 'לכיוון ההפוך'}`;
    sub = `לפי ${stop.n} עליות קודמות בתחנה הזו`;
  } else if (stop) {
    const d = Math.round(stop.at);
    line = Math.abs(d) < 15 ? 'באמצע הרציף' : `כ-${Math.abs(d)} מ' מאמצע הרציף, ${d > 0 ? `לכיוון ${short(next)}` : 'לכיוון ההפוך'}`;
    sub = gps ? 'כשתגיעו לרציף נראה לכם כמה ללכת' : 'הפעילו מיקום כדי לראות כמה ללכת';
  } else {
    line = `קרון ${target} ${where} – ${target <= cars / 2 ? `בצד של ${short(next)}` : 'בצד ההפוך לכיוון הנסיעה'}`;
    sub = 'עוד אין מספיק נתונים מהתחנה הזו. כל עלייה עם מיקום מלמדת את האפליקציה';
  }

  // הרציף בציור: הקרונות משמאל (קדימה, לכיוון הנסיעה) לימין, והנקודה שלי
  const N = Math.max(cars, target);
  const meCar = stop && near ? (stop.front - me!) / CAR_LEN : null; // 0 = הקצה הקדמי של קרון 1
  const pct = (x: number) => `${Math.max(0, Math.min(100, (x / N) * 100))}%` as const;

  return (
    <View style={st.card}>
      <View style={[st.rowC, { gap: 10 }]}>
        <Text style={{ fontSize: 26 }}>🚉</Text>
        <View style={{ flex: 1 }}>
          <Text style={[st.body, st.bold]}>איפה לעמוד על הרציף</Text>
          <Text style={st.hint}>כדי לעלות ישר לקרון {target} · {why}</Text>
        </View>
      </View>

      <View style={{ marginTop: 14 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 }}>
          <Text style={[st.hint, { color: C.teal, fontFamily: F.m }]}>← {short(next)}</Text>
          <Text style={st.hint}>סוף הרכבת</Text>
        </View>
        <View style={{ height: 34, flexDirection: 'row', gap: 3 }}>
          {Array.from({ length: N }, (_, i) => i + 1).map(n => (
            <View key={n} style={{ flex: 1, borderRadius: 6, backgroundColor: n === target ? C.coral : C.off, alignItems: 'center', justifyContent: 'center',
              borderTopLeftRadius: n === 1 ? 14 : 6, borderBottomLeftRadius: n === 1 ? 14 : 6 }}>
              <Text style={{ fontSize: 11, fontFamily: F.b, color: n === target ? '#fff' : C.mut }}>{n}</Text>
            </View>
          ))}
        </View>
        <View style={{ height: 8, marginTop: 4, borderRadius: 4, backgroundColor: C.line }}>
          {meCar != null && (
            <View style={{ position: 'absolute', left: pct(meCar), top: -5, marginLeft: -9, width: 18, height: 18, borderRadius: 9, backgroundColor: '#1a73e8', borderWidth: 3, borderColor: '#fff' }} />
          )}
        </View>
        <Text style={[st.hint, { textAlign: 'center', marginTop: 2 }]}>רציף{meCar != null ? ' · 🔵 אתם' : ''}</Text>
      </View>

      <View style={[st.rowC, { gap: 8, marginTop: 10 }]}>
        <Ionicons name="walk" size={20} color={C.teal} />
        <Text style={[st.body, st.bold, { flex: 1 }]}>{line}</Text>
      </View>
      <Text style={[st.hint, { marginTop: 2 }]}>{sub}</Text>
    </View>
  );
}
