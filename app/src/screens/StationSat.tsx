// התחנה מלמעלה: תמונת לוויין (לא חיה – צולמה לפני חודשים), ועליה הרכבת בדיוק במקום שבו היא עוצרת,
// קרון אחרי קרון (לפי מה שהאפליקציה למדה מנוסעים קודמים), הנקודה שלי, ואיפה עומדים הממתינים.
// מכאן יודעים מול איזה קרון אני עומד – בלי לשאול שאלות.
import { useEffect, useMemo, useState } from 'react';
import { Image, View } from 'react-native';
import { Text } from '../T';
import { Ionicons } from '../Icon';
import { CAR_LEN, MyPos, Point, alongTrack, learnedPoints, suggestCar } from '../gps';
import { stationCoord } from '../timetable';
import { useTrack } from '../track';
import { Platform as Plat } from '../platform';
import { SAT } from './LiveMap';
import { F, useT } from '../theme';
import { short } from '../ui';

const TILE = 256, H = 230;
const proj = (lat: number, lon: number, Z: number): [number, number] => {
  const s = TILE * 2 ** Z, sin = Math.sin((lat * Math.PI) / 180);
  return [((lon + 180) / 360) * s, (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * s];
};

type Props = { from: string; next: string; cars: number; me: MyPos | null; plat?: Plat; untilDep: number | null; gps: boolean; onGps?: () => void; myCar: number };

export default function StationSat({ from, next, cars, me, plat, untilDep, gps, onGps, myCar }: Props) {
  const { st, C } = useT();
  const [w, setW] = useState(0);
  const [pts, setPts] = useState<Point[]>([]);
  const [bad, setBad] = useState(0);
  useEffect(() => { let on = true; learnedPoints(from, next).then(p => on && setPts(p)); return () => { on = false; }; }, [from, next]);
  const seg = useTrack([from, next])[0];

  const geo = useMemo(() => {
    const A = stationCoord(from), B = stationCoord(next);
    if (!A || !B) return null;
    const k = Math.cos((A[0] * Math.PI) / 180) * 111320;
    let ux = (B[1] - A[1]) * k, uy = (B[0] - A[0]) * 110540; const n = Math.hypot(ux, uy); ux /= n; uy /= n;
    // נקודת התחנה מוזזת הצידה אל המסילה עצמה (כדי שהרכבת תצויר על הפסים בתמונה)
    let o = { lat: A[0], lon: A[1] };
    if (seg?.length) {
      let best = Infinity;
      for (const p of seg) { const dx = (p.lon - A[1]) * k, dy = (p.lat - A[0]) * 110540; const d = Math.hypot(dx, dy); if (d < best && d < 250) { best = d; const along = dx * ux + dy * uy; o = { lat: p.lat - (uy * along) / 110540, lon: p.lon - (ux * along) / k }; } }
    }
    const at = (d: number) => ({ lat: o.lat + (uy * d) / 110540, lon: o.lon + (ux * d) / k });
    // כמה מטרים הצידה מהמסילה (לא לאורכה)
    const side = (lat: number, lon: number) => Math.abs(((lon - o.lon) * k) * -uy + ((lat - o.lat) * 110540) * ux);
    return { at, ux, uy, side };
  }, [from, next, seg]);

  // איפה עוצר הקצה הקדמי של קרון 1. בלי מידע – מניחים שהרכבת עוצרת באמצע התחנה
  const learned = pts.length > 0;
  const front = learned ? [...pts.map(p => p.offset + (p.car - 0.5) * CAR_LEN)].sort((a, b) => a - b)[Math.floor(pts.length / 2)] : (cars * CAR_LEN) / 2;
  const myOff = me && !me.stale ? alongTrack(me.lat, me.lon, from, next) : null;
  const near = myOff !== null && Math.abs(myOff) < 450 && !!geo && geo.side(me!.lat, me!.lon) < 80;
  const mine = near && learned ? suggestCar(pts, myOff!, me!.acc) : null;
  const inTrain = near && myOff! <= front + 15 && myOff! >= front - cars * CAR_LEN - 15; // עומדים לאורך הרכבת (ולא הרחק מעבר לקצה)
  const rough = inTrain && !learned ? Math.min(cars, Math.max(1, Math.floor((front - myOff!) / CAR_LEN) + 1)) : null;
  const facing = (inTrain ? mine?.cars[0] : null) ?? rough;

  if (!geo) return null;
  // המרכז: אמצע הרכבת, ואם אני על הרציף – באמצע בינה לביני. זום שמכניס את שניהם
  const tMid = front - (cars * CAR_LEN) / 2;
  const span = Math.max(cars * CAR_LEN, near ? Math.abs(myOff! - tMid) * 2 + 40 : 0) + 30;
  const cOff = near ? (Math.max(front, myOff! + 20) + Math.min(front - cars * CAR_LEN, myOff! - 20)) / 2 : tMid;
  const mid = geo.at(cOff);
  const m1 = (156543.03 * Math.cos((mid.lat * Math.PI) / 180));
  const Z = Math.max(15, Math.min(19, Math.floor(Math.log2((m1 * Math.max(200, w || 320) * .9) / span))));
  const c = proj(mid.lat, mid.lon, Z);
  const px = (lat: number, lon: number) => { const p = proj(lat, lon, Z); return [p[0] - c[0] + w / 2, p[1] - c[1] + H / 2]; };
  const mpp = m1 / 2 ** Z; // מטרים לפיקסל
  const ang = (Math.atan2(-geo.uy, geo.ux) * 180) / Math.PI;
  const tiles: { x: number; y: number; l: number; t: number }[] = [];
  if (w) {
    const x0 = Math.floor((c[0] - w / 2) / TILE), x1 = Math.floor((c[0] + w / 2) / TILE), y0 = Math.floor((c[1] - H / 2) / TILE), y1 = Math.floor((c[1] + H / 2) / TILE);
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) tiles.push({ x, y, l: x * TILE - c[0] + w / 2, t: y * TILE - c[1] + H / 2 });
  }
  const here = untilDep !== null && untilDep <= 1 && untilDep >= -1;
  const status = untilDep === null ? '' : untilDep > 1 ? `הרכבת תעצור כאן בעוד ${untilDep} דק׳` : untilDep >= -1 ? 'הרכבת עוצרת עכשיו בתחנה' : 'הרכבת יצאה מהתחנה';
  const carLen = CAR_LEN / mpp;

  return (
    <View style={st.card}>
      <View style={st.between}>
        <View style={{ flex: 1 }}>
          <Text style={st.h3} numberOfLines={1}>{`התחנה מלמעלה · ${short(from)}`}</Text>
          {!!status && <Text style={[st.hint, here && { color: C.coral, fontFamily: F.b }]}>{status}</Text>}
        </View>
        <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: C.tealSoft, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="earth" size={20} color={C.teal} />
        </View>
      </View>

      <View onLayout={e => setW(e.nativeEvent.layout.width)} style={{ height: H, marginTop: 12, borderRadius: 16, overflow: 'hidden', backgroundColor: '#1d2b2a', direction: 'ltr' } as any}>
        {w > 0 && bad < 4 && tiles.map(t => <Image key={`${Z}/${t.x}/${t.y}`} source={{ uri: SAT.url(Z, t.x, t.y) }} onError={() => setBad(b => b + 1)} style={{ position: 'absolute', left: t.l, top: t.t, width: TILE, height: TILE }} />)}
        {w > 0 && bad >= 4 && <Text style={[st.hint, { color: '#fff', textAlign: 'center', marginTop: H / 2 - 20 }]}>תמונת הלוויין לא נטענה</Text>}
        {/* הקרונות – ראש הרכבת בכיוון הנסיעה */}
        {w > 0 && Array.from({ length: cars }, (_, i) => i + 1).map(n => {
          const p = geo.at(front - (n - 0.5) * CAR_LEN), [x, y] = px(p.lat, p.lon);
          const on = n === facing || n === myCar;
          return (
            <View key={n} style={{ position: 'absolute', left: x - carLen / 2 + 1, top: y - Math.max(10, Math.min(16, 3.2 / mpp)) / 2, width: carLen - 2, height: Math.max(10, Math.min(16, 3.2 / mpp)), borderRadius: 3, backgroundColor: on ? C.coral : here ? '#f4f7f6' : 'rgba(244,247,246,.72)', borderWidth: 1, borderColor: on ? '#fff' : '#0c1f22', alignItems: 'center', justifyContent: 'center', transform: [{ rotate: `${ang}deg` }] }}>
              <Text style={{ fontFamily: F.b, fontSize: 9, lineHeight: 11, color: on ? '#fff' : '#0c1f22', transform: [{ rotate: `${-ang}deg` }] }}>{String(n)}</Text>
            </View>
          );
        })}
        {/* ממתינים על הרציף */}
        {w > 0 && plat?.waits.map(wt => {
          const p = geo.at(wt.off), [x, y] = px(p.lat, p.lon), r = 3 + Math.min(4, wt.n);
          return <View key={wt.off} style={{ position: 'absolute', left: x - r + geo.uy * (9 + r), top: y - r + geo.ux * (9 + r), width: r * 2, height: r * 2, borderRadius: r, backgroundColor: 'rgba(255,179,71,.9)', borderWidth: 1, borderColor: '#fff' }} />;
        })}
        {/* אני */}
        {w > 0 && me && near && (() => {
          const [x, y] = px(me.lat, me.lon), acc = Math.min(60, me.acc) / mpp;
          return (
            <>
              <View style={{ position: 'absolute', left: x - acc, top: y - acc, width: acc * 2, height: acc * 2, borderRadius: acc, backgroundColor: 'rgba(37,132,255,.18)', borderWidth: 1, borderColor: 'rgba(37,132,255,.5)' }} />
              <View style={{ position: 'absolute', left: x - 8, top: y - 8, width: 16, height: 16, borderRadius: 8, backgroundColor: '#2584ff', borderWidth: 3, borderColor: '#fff' }} />
            </>
          );
        })()}
        <Text style={{ position: 'absolute', right: 6, bottom: 4, fontSize: 9, color: 'rgba(255,255,255,.8)', fontFamily: F.r }}>{SAT.credit}</Text>
      </View>

      {facing ? (
        <View style={[st.rowC, { gap: 10, marginTop: 12 }]}>
          <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: '#2584ff', borderWidth: 2, borderColor: '#fff' }} />
          <Text style={[st.body, st.bold, { flex: 1 }]}>{mine?.sure ? `אתם עומדים מול קרון ${facing}` : `נראה שאתם עומדים מול קרון ${facing}`}</Text>
        </View>
      ) : null}
      <Text style={[st.hint, { marginTop: 6 }]}>
        {!gps ? 'הפעילו מיקום כדי לראות איפה אתם עומדים ומול איזה קרון'
          : !near ? 'כשתגיעו לרציף, תופיע כאן הנקודה הכחולה שלכם מול הקרונות'
          : !inTrain ? 'אתם עומדים רחוק מהמקום שבו הרכבת עוצרת. התקרבו לקרונות שבציור'
          : learned ? 'כשהרכבת תצא, נזהה לבד באיזה קרון אתם – בלי לשאול'
          : 'עוד אין מספיק נסיעות מהתחנה הזו, אז מקום העצירה משוער. כל נסיעה משפרת את הדיוק'}
      </Text>
      {!gps && onGps && <Text onPress={onGps} style={[st.hint, { marginTop: 8, color: C.teal, fontFamily: F.m }]}>הפעלת מיקום</Text>}
      <Text style={[st.hint, { marginTop: 6, fontSize: 11 }]}>תמונת הלוויין אינה חיה (צולמה לפני חודשים). הרכבת והנקודה שלכם מצוירות עליה בזמן אמת</Text>
    </View>
  );
}
