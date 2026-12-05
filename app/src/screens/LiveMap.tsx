// מפה חיה בסגנון גוגל מפות / מוביט: המסלול, התחנות, איפה הרכבת עכשיו (לפי לוח הזמנים),
// החברים שעל הרכבת, ונקודה כחולה של המיקום שלך (אם אישרת מיקום).
// בלי ספריות: אריחי מפה של OpenStreetMap וסימונים מעליהם. הקו עובר דרך כל התחנות שבדרך, צמוד למסילה.
// לפני הפצה רחבה: לעבור לספק אריחים עם מפתח (למשל MapTiler) – השרת של OSM מיועד לשימוש קל בלבד.
import { useEffect, useMemo, useRef, useState } from 'react';
import { I18nManager, Image, PanResponder, Platform, Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Member, Trip } from '../useGroup';
import { railSegments, stationCoord, trainStops, ymd } from '../timetable';
import { useMyPos } from '../gps';
import { F, useT } from '../theme';
import { Avatar, short, tap } from '../ui';

const TILE = 256;
const L = I18nManager.isRTL ? 'right' : 'left'; // צד שמאל אמיתי של המסך גם בעברית
const project = (lat: number, lon: number, z: number): [number, number] => {
  const s = TILE * 2 ** z, sin = Math.sin((lat * Math.PI) / 180);
  return [((lon + 180) / 360) * s, (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * s];
};
const tileUrl = (z: number, x: number, y: number) => `https://tile.openstreetmap.org/${z}/${x}/${y}.png`;

type Pt = { lat: number; lon: number };
const dur = (m: number) => (m >= 60 ? `${Math.floor(m / 60)} ש׳${m % 60 ? ` ${m % 60} דק׳` : ''}` : `${m} דק׳`);
type Stop = { name: string; min: number; lat: number; lon: number };
const mlen = (a: Pt, b: Pt) => Math.hypot((a.lat - b.lat) * 110.54, (a.lon - b.lon) * 111.32 * Math.cos((a.lat * Math.PI) / 180));
/** נקודה בחלק f של קו שבור */
function along(pts: Pt[], f: number): Pt {
  const lens = pts.slice(1).map((p, i) => mlen(pts[i], p));
  let d = lens.reduce((a, b) => a + b, 0) * Math.max(0, Math.min(1, f));
  for (let i = 0; i < lens.length; i++) {
    if (d <= lens[i] || i === lens.length - 1) { const k = lens[i] ? Math.min(1, d / lens[i]) : 0; return { lat: pts[i].lat + (pts[i + 1].lat - pts[i].lat) * k, lon: pts[i].lon + (pts[i + 1].lon - pts[i].lon) * k }; }
    d -= lens[i];
  }
  return pts[pts.length - 1];
}

/** איפה הרכבת עכשיו לפי לוח הזמנים – בין שתי תחנות */
function trainNow(stops: Stop[], date: number) {
  if (stops.length < 2) return null;
  const now = new Date();
  const off = ymd(now) === date ? 0 : ymd(now) > date ? 1440 : -1440;
  const t = now.getHours() * 60 + now.getMinutes() + now.getSeconds() / 60 + off;
  if (t <= stops[0].min) return { at: stops[0] as Pt, state: 'before' as const, mins: Math.ceil(stops[0].min - t), next: stops[0], seg: -1, f: 0 };
  const last = stops[stops.length - 1];
  if (t >= last.min) return { at: last as Pt, state: 'arrived' as const, mins: 0, next: last, seg: stops.length, f: 0 };
  const i = stops.findIndex(s => s.min > t), a = stops[i - 1], b = stops[i];
  const f = b.min > a.min ? (t - a.min) / (b.min - a.min) : 0;
  return { at: { lat: a.lat + (b.lat - a.lat) * f, lon: a.lon + (b.lon - a.lon) * f }, state: 'riding' as const, mins: Math.ceil(b.min - t), next: b, prev: a, seg: i - 1, f };
}

type Props = { trip: Trip; gps: boolean; onGps?: () => void; people: Member[]; meId: string };

export default function LiveMap({ trip, gps, onGps, people, meId }: Props) {
  const { st, C } = useT();
  const [W, setW] = useState(0);
  const H = 300;
  const [, setTick] = useState(0);
  useEffect(() => { const i = setInterval(() => setTick(x => x + 1), 10000); return () => clearInterval(i); }, []);
  const me = useMyPos(gps);

  const stops: Stop[] = useMemo(() => {
    const raw = trip.train ? trainStops(trip.train, trip.from, trip.to) : [];
    const list = raw.length ? raw : [{ name: trip.from, min: 0 }, { name: trip.to, min: 0 }];
    return list.map(s => { const c = stationCoord(s.name); return c ? { ...s, lat: c[0], lon: c[1] } : null; }).filter(Boolean) as Stop[];
  }, [trip.train, trip.from, trip.to]);
  // הקו לאורך המסילה: לכל קטע בין שתי עצירות – כל התחנות שבדרך
  const segs = useMemo(() => {
    const s = railSegments(stops.map(x => x.name));
    return s.map((pts, i) => (pts.length >= 2 ? pts.map(([lat, lon]) => ({ lat, lon })) : [stops[i], stops[i + 1]] as Pt[]));
  }, [stops]);
  const tr0 = trip.train ? trainNow(stops, +trip.train.split('@')[1]) : null;
  // מיקום הרכבת לאורך הקו (ולא בקו ישר)
  const tr = tr0 && tr0.state === 'riding' && segs[tr0.seg] ? { ...tr0, at: along(segs[tr0.seg], tr0.f) } : tr0;
  const riders = people.filter(m => m.car > 0 || m.last);

  // מצב המפה: זום ומרכז (בפיקסלים של העולם בזום הנוכחי)
  const [z, setZ] = useState(10);
  const [c, setC] = useState<[number, number] | null>(null);
  const fit = (pts: Pt[]) => {
    if (!W || !pts.length) return;
    let zz = 16;
    for (; zz > 6; zz--) {
      const p = pts.map(q => project(q.lat, q.lon, zz));
      const xs = p.map(q => q[0]), ys = p.map(q => q[1]);
      if (Math.max(...xs) - Math.min(...xs) < W - 70 && Math.max(...ys) - Math.min(...ys) < H - 90) break;
    }
    const p = pts.map(q => project(q.lat, q.lon, zz));
    const xs = p.map(q => q[0]), ys = p.map(q => q[1]);
    setZ(zz); setC([(Math.max(...xs) + Math.min(...xs)) / 2, (Math.max(...ys) + Math.min(...ys)) / 2 + 10]);
  };
  const fitted = useRef('');
  useEffect(() => {
    const key = `${W}|${trip.from}|${trip.to}|${trip.train}`;
    if (!W || fitted.current === key) return;
    fitted.current = key;
    fit(segs.flat());
  }, [W, stops]);

  // מעקב כמו בגוגל מפות: המפה זזה עם הנקודה הכחולה (או עם הרכבת) עד שגוררים אותה
  const [follow, setFollow] = useState<'me' | 'train' | null>(null);
  const meKey = me ? `${me.lat},${me.lon}` : '';
  const trKey = tr ? `${tr.at.lat.toFixed(5)},${tr.at.lon.toFixed(5)}` : '';
  useEffect(() => {
    const p = follow === 'me' ? me : follow === 'train' ? tr?.at : null;
    if (!p) return;
    const q = project(p.lat, p.lon, z); setC([q[0], q[1] + 10]);
  }, [follow, meKey, trKey, z]);
  // כמו במוביט: ברגע שיש מיקום – המפה נפתחת סביבך (פעם אחת, אם עוד לא הזזת אותה)
  const touched = useRef(false), auto = useRef(false);
  useEffect(() => { if (me && !auto.current && !touched.current && W) { auto.current = true; setZ(14); setFollow('me'); } }, [!!me, W]);
  const cRef = useRef(c); cRef.current = c;
  const start = useRef<[number, number]>([0, 0]);
  const pan = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: () => { start.current = cRef.current ?? [0, 0]; },
    onPanResponderStart: () => { touched.current = true; setFollow(null); },
    onPanResponderMove: (_, g) => setC([start.current[0] - g.dx, start.current[1] - g.dy]),
  }), []);
  const zoom = (d: number) => { tap(); const nz = Math.max(6, Math.min(17, z + d)); if (nz === z || !c) return; const k = 2 ** (nz - z); setZ(nz); setC([c[0] * k, c[1] * k]); };
  const centerOn = (p: Pt, zz = Math.max(z, 14)) => { tap(); const q = project(p.lat, p.lon, zz); setZ(zz); setC([q[0], q[1] + 10]); };

  const scr = (p: Pt) => { const q = project(p.lat, p.lon, z); return [q[0] - (c?.[0] ?? 0) + W / 2, q[1] - (c?.[1] ?? 0) + H / 2]; };

  // אריחים שנראים עכשיו
  const tiles: { x: number; y: number; l: number; t: number }[] = [];
  if (c && W) {
    const n = 2 ** z, x0 = Math.floor((c[0] - W / 2) / TILE), x1 = Math.floor((c[0] + W / 2) / TILE), y0 = Math.floor((c[1] - H / 2) / TILE), y1 = Math.floor((c[1] + H / 2) / TILE);
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) if (y >= 0 && y < n) tiles.push({ x: ((x % n) + n) % n, y, l: x * TILE - c[0] + W / 2, t: y * TILE - c[1] + H / 2 });
  }

  const line = stops.map(scr);
  const meR = me ? Math.min(140, Math.max(10, me.acc / ((156543.03 * Math.cos((me.lat * Math.PI) / 180)) / 2 ** z))) : 0;
  const status = !trip.train ? `${short(trip.from)} ← ${short(trip.to)}`
    : !tr ? 'אין מידע על הרכבת היום'
    : tr.state === 'before' ? `הרכבת עוד לא יצאה · יוצאת בעוד ${dur(tr.mins)}`
    : tr.state === 'arrived' ? `הרכבת הגיעה ל${short(trip.to)}`
    : `הרכבת בדרך ל${short(tr.next.name)} · עוד ${dur(tr.mins)}`;

  return (
    <View style={[st.card, { padding: 0, overflow: 'hidden' }]}>
      <View onLayout={e => setW(e.nativeEvent.layout.width)} {...pan.panHandlers}
        style={[{ height: H, backgroundColor: '#e8eef0', overflow: 'hidden' }, Platform.OS === 'web' && ({ touchAction: 'none', cursor: 'grab' } as object)]}>
        {tiles.map(t => <Image key={`${z}/${t.x}/${t.y}/${t.l}`} source={{ uri: tileUrl(z, t.x, t.y) }} style={{ position: 'absolute', [L]: t.l, top: t.t, width: TILE, height: TILE }} />)}

        {/* המסלול – כמו במוביט: קו עבה עם שוליים לבנים, מה שהרכבת כבר עברה באפור */}
        {[0, 1].map(layer => segs.map((seg, si) => {
          const passed = tr ? si < tr.seg : false;
          const P = seg.map(scr);
          return P.slice(1).map((b, i) => {
            const a = P[i], len = Math.hypot(b[0] - a[0], b[1] - a[1]), ang = Math.atan2(b[1] - a[1], b[0] - a[0]), w = layer ? 6 : 11;
            return <View key={`${layer}-${si}-${i}`} pointerEvents="none" style={{ position: 'absolute', [L]: (a[0] + b[0]) / 2 - (len + w) / 2, top: (a[1] + b[1]) / 2 - w / 2, width: len + w, height: w, borderRadius: w / 2, backgroundColor: layer ? (passed ? '#9aa5a8' : C.teal) : '#fff', transform: [{ rotate: `${ang}rad` }] }} />;
          });
        }))}
        {/* תחנות */}
        {stops.map((s, i) => {
          const [x, y] = line[i], end = i === 0 || i === stops.length - 1;
          return (
            <View key={s.name} pointerEvents="none" style={{ position: 'absolute', [L]: x - 60, top: y - (end ? 8 : 5), width: 120, alignItems: 'center' }}>
              <View style={{ width: end ? 16 : 10, height: end ? 16 : 10, borderRadius: 8, backgroundColor: '#fff', borderWidth: end ? 4 : 2.5, borderColor: end ? C.deep : C.teal }} />
              {(end || z >= 12) && <Text numberOfLines={1} style={{ marginTop: 2, fontFamily: end ? F.b : F.m, fontSize: end ? 12 : 10, color: C.deep, backgroundColor: 'rgba(255,255,255,.85)', paddingHorizontal: 4, borderRadius: 4, overflow: 'hidden' }}>{short(s.name)}</Text>}
            </View>
          );
        })}

        {/* אני – נקודה כחולה */}
        {me && (() => {
          const [x, y] = scr(me);
          return (
            <View pointerEvents="none" style={{ position: 'absolute', [L]: x - meR, top: y - meR, width: meR * 2, height: meR * 2, borderRadius: meR, backgroundColor: 'rgba(26,115,232,.15)', borderWidth: 1, borderColor: 'rgba(26,115,232,.35)', alignItems: 'center', justifyContent: 'center' }}>
              <View style={{ width: 18, height: 18, borderRadius: 9, backgroundColor: '#1a73e8', borderWidth: 3, borderColor: '#fff', shadowColor: '#000', shadowOpacity: .3, shadowRadius: 3 }} />
            </View>
          );
        })()}

        {/* הרכבת והחברים שעליה */}
        {tr && (() => {
          const [x, y] = scr(tr.at);
          return (
            <View pointerEvents="none" style={{ position: 'absolute', [L]: x - 60, top: y - 18, width: 120, alignItems: 'center' }}>
              <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: C.deep, borderWidth: 3, borderColor: '#fff', alignItems: 'center', justifyContent: 'center', shadowColor: '#000', shadowOpacity: .3, shadowRadius: 4 }}>
                <Ionicons name="train" size={18} color="#fff" />
              </View>
              {riders.length > 0 && (
                <View style={[st.rowC, { marginTop: 3, backgroundColor: '#fff', borderRadius: 14, padding: 2, paddingHorizontal: 4 }]}>
                  {riders.slice(0, 4).map((m, i) => <View key={m.id} style={{ marginStart: i ? -6 : 0 }}><Avatar m={m} size={20} me={m.id === meId} /></View>)}
                  {riders.length > 4 && <Text style={{ fontSize: 10, marginHorizontal: 3, fontFamily: F.b, color: C.deep }}>+{riders.length - 4}</Text>}
                </View>
              )}
            </View>
          );
        })()}

        {/* מצב הרכבת */}
        <View pointerEvents="none" style={[st.rowC, { position: 'absolute', top: 10, start: 10, end: 60, gap: 6, backgroundColor: 'rgba(255,255,255,.95)', paddingVertical: 7, paddingHorizontal: 10, borderRadius: 12 }]}>
          <Ionicons name="train" size={14} color={C.teal} />
          <Text numberOfLines={1} style={{ flex: 1, fontFamily: F.m, fontSize: 13, color: C.deep }}>{status}</Text>
        </View>

        {/* כפתורים */}
        <View style={{ position: 'absolute', top: 10, end: 10, gap: 8 }}>
          {([
            ['add', () => zoom(1), 'הגדלה'],
            ['remove', () => zoom(-1), 'הקטנה'],
            ...(tr ? [['train', () => { centerOn(tr.at); setFollow('train'); }, 'הרכבת'] as const] : []),
            ...(me ? [[follow === 'me' ? 'navigate' : 'locate', () => { centerOn(me, Math.max(z, 15)); setFollow('me'); }, 'המיקום שלי'] as const] : []),
            ['scan-outline', () => { tap(); setFollow(null); fit([...segs.flat(), ...(me ? [me] : [])]); }, 'כל המסלול'],
          ] as [keyof typeof Ionicons.glyphMap, () => void, string][]).map(([icon, fn, label]) => (
            <Pressable key={label} onPress={fn} accessibilityLabel={label} style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: (label === 'המיקום שלי' && follow === 'me') || (label === 'הרכבת' && follow === 'train') ? '#e3efff' : '#fff', alignItems: 'center', justifyContent: 'center', shadowColor: '#000', shadowOpacity: .15, shadowRadius: 4 }}>
              <Ionicons name={icon} size={20} color={icon === 'locate' || icon === 'navigate' ? '#1a73e8' : C.deep} />
            </Pressable>
          ))}
        </View>

        <Text pointerEvents="none" style={{ position: 'absolute', bottom: 3, [L]: 6, fontSize: 9, color: '#555', backgroundColor: 'rgba(255,255,255,.7)', paddingHorizontal: 3 }}>© OpenStreetMap</Text>
      </View>

      {!gps && onGps && (
        <Pressable onPress={onGps} style={[st.rowC, { gap: 10, padding: 14 }]}>
          <View style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: '#1a73e8', borderWidth: 2, borderColor: '#fff' }} />
          <Text style={[st.body, { flex: 1 }]}>להראות גם אותי על המפה</Text>
          <Text style={[st.hint, { color: C.teal, fontFamily: F.m }]}>הפעלת מיקום</Text>
        </Pressable>
      )}
    </View>
  );
}
