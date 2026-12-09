// מפה חיה בסגנון גוגל מפות / מוביט: המסלול, התחנות, איפה הרכבת עכשיו (לפי לוח הזמנים),
// החברים שעל הרכבת, ונקודה כחולה של המיקום שלך (אם אישרת מיקום).
// בלי ספריות: אריחי מפה של OpenStreetMap וסימונים מעליהם. הקו עובר דרך כל התחנות שבדרך, צמוד למסילה.
// לפני הפצה רחבה: לעבור לספק אריחים עם מפתח (למשל MapTiler) – השרת של OSM מיועד לשימוש קל בלבד.
import { MAPTILER_KEY } from '../config';
import { useEffect, useMemo, useRef, useState } from 'react';
import { I18nManager, Image, Modal, PanResponder, Platform, Pressable, View, useWindowDimensions } from 'react-native';
import { Text } from '../T';
import { Ionicons } from '../Icon';
import { Member, Trip } from '../useGroup';
import { railSegments, stationCoord, trainPrev, trainStops, ymd } from '../timetable';
import { useStopLayout } from '../stopLayout';
import { useMyPos } from '../gps';
import { useTrack } from '../track';
import { F, useT } from '../theme';
import { Avatar, short, tap } from '../ui';
import { Crowd } from '../crowd';
import { CAR_LEN } from '../gps';
import CarTop from './CarTop';
import { LivePos, pushTrainPos } from '../trainLive';
import { alongTrack, savePoint } from '../gps';
import CarStrip, { carVal, loadColor } from './CarStrip';

const TILE = 256;
const L = I18nManager.isRTL ? 'right' : 'left'; // צד שמאל אמיתי של המסך גם בעברית
const project = (lat: number, lon: number, z: number): [number, number] => {
  const s = TILE * 2 ** z, sin = Math.sin((lat * Math.PI) / 180);
  return [((lon + 180) / 360) * s, (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * s];
};
// כמה ספקי מפה: אם אחד חסום או לא עונה בטלפון – עוברים לבא בתור
const PROVIDERS: { url: (z: number, x: number, y: number) => string; credit: string }[] = [
  ...(MAPTILER_KEY ? [{ url: (z: number, x: number, y: number) => `https://api.maptiler.com/maps/streets-v2/256/${z}/${x}/${y}.png?key=${MAPTILER_KEY}`, credit: '© MapTiler © OpenStreetMap' }] : []),
  { url: (z, x, y) => `https://tile.openstreetmap.org/${z}/${x}/${y}.png`, credit: '© OpenStreetMap' },
  { url: (z, x, y) => `https://a.tile.openstreetmap.fr/hot/${z}/${x}/${y}.png`, credit: '© OpenStreetMap France' },
  { url: (z, x, y) => `https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/${z}/${y}/${x}`, credit: '© Esri' },
];
let provider = 0; // משותף לכל המפות באפליקציה
// מצב לווין: תמונות אוויר (לא חיות – צולמו לפני חודשים/שנים), ומעליהן שמות מקומות
const ESRI_SAT = { url: (z: number, x: number, y: number) => `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`, credit: '© Esri, Maxar, Earthstar Geographics', max: 19 };
const MT_SAT = { url: (z: number, x: number, y: number) => `https://api.maptiler.com/maps/satellite/256/${z}/${x}/${y}.jpg?key=${MAPTILER_KEY}`, credit: '© MapTiler © Maxar', max: 20 };
// MapTiler (חד יותר) כשיש מפתח; אם הוא לא עובד בטלפון – עוברים לבד ל-Esri
let mtBad = !MAPTILER_KEY;
export const SAT = {
  get url() { return (mtBad ? ESRI_SAT : MT_SAT).url; },
  get credit() { return (mtBad ? ESRI_SAT : MT_SAT).credit; },
  get max() { return (mtBad ? ESRI_SAT : MT_SAT).max; },
  get mt() { return !mtBad; },
  /** הרבה תמונות נכשלו: מחזיר true אם עברנו לספק אחר (ואז כדאי לנסות שוב) */
  fail() { if (mtBad) return false; mtBad = true; return true; },
};
const SAT_LABELS = (z: number, x: number, y: number) => `https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/${z}/${y}/${x}`;
let satPref = (() => { try { return localStorage.getItem('karon-sat') === '1'; } catch { return false; } })();
// לא בחרו בעצמם? בזום קרוב (תחנה, רציף) עוברים לבד לתמונת לוויין – נראה כמו המקום האמיתי
let satAuto = (() => { try { return localStorage.getItem('karon-sat') === null; } catch { return true; } })();
async function tileOk(i: number) {
  try {
    const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const tm = setTimeout(() => ctl?.abort(), 6000);
    const r = await fetch(PROVIDERS[i].url(8, 152, 106), { signal: ctl?.signal } as RequestInit);
    clearTimeout(tm);
    return r.ok && (r.headers.get('content-type') || '').startsWith('image');
  } catch { return false; }
}

// מפה רגועה יותר: צבעים מעומעמים כדי שהמסלול, הרכבת והנקודה הכחולה יבלטו
const TILE_LOOK = (Platform.OS === 'web' ? { filter: 'saturate(.5) contrast(.93) brightness(1.05)' } : {}) as object;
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

// תנועה מציאותית: הרכבת עומדת בכל תחנה כחצי דקה לפני היציאה, מאיצה בהתחלה ומאטה לפני התחנה הבאה
const DW = 0.5;
const ease = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
const segF = (a: number, b: number, t: number) => ease((t - a) / Math.max(0.3, b - a - DW));
const tNow = (date: number, delay = 0) => { const now = new Date(); return now.getHours() * 60 + now.getMinutes() + now.getSeconds() / 60 + (ymd(now) === date ? 0 : ymd(now) > date ? 1440 : -1440) - delay; };
/** איפה הרכבת עכשיו לפי לוח הזמנים – בין שתי תחנות */
function trainNow(stops: Stop[], date: number, delay = 0) {
  if (stops.length < 2) return null;
  const now = new Date();
  const off = ymd(now) === date ? 0 : ymd(now) > date ? 1440 : -1440;
  const t = now.getHours() * 60 + now.getMinutes() + now.getSeconds() / 60 + off - delay;
  if (t <= stops[0].min) return { at: stops[0] as Pt, state: 'before' as const, mins: Math.ceil(stops[0].min - t), next: stops[0], seg: -1, f: 0 };
  const last = stops[stops.length - 1];
  if (t >= last.min) return { at: last as Pt, state: 'arrived' as const, mins: 0, next: last, seg: stops.length, f: 0 };
  const i = stops.findIndex(s => s.min > t), a = stops[i - 1], b = stops[i];
  const f = b.min > a.min ? segF(a.min, b.min, t) : 0;
  return { at: { lat: a.lat + (b.lat - a.lat) * f, lon: a.lon + (b.lon - a.lon) * f }, state: 'riding' as const, mins: Math.ceil(b.min - t), next: b, prev: a, seg: i - 1, f };
}

type Props = { trip: Trip; gps: boolean; onGps?: () => void; people: Member[]; meId: string; riding?: boolean; onDelay?: (d: number) => void; cars?: number; crowd?: Crowd; myCar?: number; live?: LivePos | null; carSure?: boolean };

/** איפה אני על הקו (הנקודה הקרובה), ואיזו שעה לפי לוח הזמנים מתאימה לנקודה הזו */
function timeAt(segs: Pt[][], stops: Stop[], p: Pt): { min: number; off: number } | null {
  let best: { d: number; min: number } | null = null;
  segs.forEach((pts, i) => {
    const a = stops[i], b = stops[i + 1]; if (!a || !b) return;
    const lens = pts.slice(1).map((q, k) => mlen(pts[k], q)); const tot = lens.reduce((x, y) => x + y, 0) || 1;
    let acc = 0;
    lens.forEach((L, k) => {
      const A = pts[k], B = pts[k + 1], kx = Math.cos((A.lat * Math.PI) / 180);
      const bx = (B.lon - A.lon) * kx, by = B.lat - A.lat, px = (p.lon - A.lon) * kx, py = p.lat - A.lat;
      const u = Math.max(0, Math.min(1, (px * bx + py * by) / (bx * bx + by * by || 1)));
      const d = mlen(p, { lat: A.lat + (B.lat - A.lat) * u, lon: A.lon + (B.lon - A.lon) * u });
      if (!best || d < best.d) best = { d, min: a.min + ((acc + L * u) / tot) * (b.min - a.min) };
      acc += L;
    });
  });
  const r = best as { d: number; min: number } | null;
  return r ? { min: r.min, off: r.d } : null;
}

/** הנקודה הקרובה על הקו למיקום שלי (להצמדה למסילה כשנוסעים) */
function snapTo(segs: Pt[][], p: Pt): { at: Pt; d: number } | null {
  let best: { at: Pt; d: number } | null = null;
  for (const pts of segs) for (let k = 0; k + 1 < pts.length; k++) {
    const A = pts[k], B = pts[k + 1], kx = Math.cos((A.lat * Math.PI) / 180);
    const bx = (B.lon - A.lon) * kx, by = B.lat - A.lat, px = (p.lon - A.lon) * kx, py = p.lat - A.lat;
    const u = Math.max(0, Math.min(1, (px * bx + py * by) / (bx * bx + by * by || 1)));
    const at = { lat: A.lat + (B.lat - A.lat) * u, lon: A.lon + (B.lon - A.lon) * u };
    const d = mlen(p, at) * 1000;
    if (!best || d < best.d) best = { at, d };
  }
  return best;
}

export default function LiveMap({ trip, gps, onGps, people, meId, riding, onDelay, cars = 0, crowd = {}, myCar = 0, live = null, carSure = false }: Props) {
  const { st, C } = useT();
  const [W, setW] = useState(0);
  const H = 300;
  const win = useWindowDimensions();
  const [full, setFull] = useState(false);
  const [, setTick] = useState(0);
  useEffect(() => { const i = setInterval(() => setTick(x => x + 1), 2000); return () => clearInterval(i); }, []);
  const me = useMyPos(gps);

  const stops: Stop[] = useMemo(() => {
    const raw = trip.train ? trainStops(trip.train, trip.from, trip.to) : [];
    const list = raw.length ? raw : [{ name: trip.from, min: 0 }, { name: trip.to, min: 0 }];
    return list.map(s => { const c = stationCoord(s.name); return c ? { ...s, lat: c[0], lon: c[1] } : null; }).filter(Boolean) as Stop[];
  }, [trip.train, trip.from, trip.to]);
  // הקו לאורך המסילה: לכל קטע בין שתי עצירות – כל התחנות שבדרך
  const track = useTrack(stops.map(x => x.name)); // המסילה האמיתית (אם כבר הורדה)
  const segs = useMemo(() => {
    const s = railSegments(stops.map(x => x.name));
    return s.map((pts, i) => track[i] ?? (pts.length >= 2 ? pts.map(([lat, lon]) => ({ lat, lon })) : [stops[i], stops[i + 1]] as Pt[]));
  }, [stops, track]);
  // איחור: מה שמדדו הנוסעים שעל הרכבת ב-10 הדקות האחרונות (חציון)
  const dls = people.filter(m => (m.car > 0 || m.last) && m.dlTs && Date.now() - m.dlTs < 600000).map(m => m.dl ?? 0).sort((a, b) => a - b);
  const delay = dls.length ? dls[dls.length >> 1] : 0;
  const tr0 = trip.train ? trainNow(stops, +trip.train.split('@')[1], delay) : null;
  // לפני שהרכבת מגיעה אליי: התחנות הקודמות שלה – כדי לראות אותה מתקרבת
  const pre: Stop[] = useMemo(() => {
    const raw = trip.train ? trainPrev(trip.train, trip.from, 2) : [];
    return raw.map(s => { const c = stationCoord(s.name); return c ? { ...s, lat: c[0], lon: c[1] } : null; }).filter(Boolean) as Stop[];
  }, [trip.train, trip.from]);
  const preTrack = useTrack(pre.map(x => x.name));
  const preSegs = useMemo(() => {
    const s = railSegments(pre.map(x => x.name));
    return s.map((pts, i) => preTrack[i] ?? (pts.length >= 2 ? pts.map(([lat, lon]) => ({ lat, lon })) : [pre[i], pre[i + 1]] as Pt[]));
  }, [pre, preTrack]);
  const tt = trip.train ? tNow(+trip.train.split('@')[1], delay) : 0;
  const appr = (() => {
    if (!tr0 || tr0.state !== 'before') return null;
    if (pre.length >= 2 && tt >= pre[0].min) {
      const i = pre.findIndex(x => x.min > tt) - 1;
      if (i < 0) return null;
      const a = pre[i], b = pre[i + 1], f = segF(a.min, b.min, tt), poly = preSegs[i];
      const at = poly ? along(poly, f) : { lat: a.lat + (b.lat - a.lat) * f, lon: a.lon + (b.lon - a.lon) * f };
      return { ...tr0, at, state: 'approach' as const, seg: i, f, poly, next: b, prev: a, parked: i === pre.length - 2 && f >= 1, near: pre[pre.length - 1].min - tt };
    }
    // הרכבת יוצאת מהתחנה שלי (תחנת מוצא): עומדת ברציף כמה דקות לפני
    if (pre.length < 2 && tr0.mins <= 4) return { ...tr0, state: 'approach' as const, poly: null, parked: true, near: tr0.mins };
    return null;
  })();
  // מיקום הרכבת לאורך הקו (ולא בקו ישר)
  const tr1 = appr ?? (tr0 && tr0.state === 'riding' && segs[tr0.seg] ? { ...tr0, at: along(segs[tr0.seg], tr0.f), poly: segs[tr0.seg] } : tr0);
  // אני ברכבת ויש GPS טוב ליד המסילה: הנקודה שלי "נצמדת" למסילה, והרכבת מוצגת איפה שאני באמת
  const snap = me && !me.stale && riding && me.acc < 150 ? snapTo(segs, me) : null;
  const onTrack = !!snap && snap.d < Math.max(300, me!.acc * 1.5); // הקו בין תחנות ישר, המסילה האמיתית מתעקלת
  const meAt: Pt | null = me ? (onTrack ? snap!.at : me) : null;
  // מישהו ברכבת משדר את המיקום שלו (ואני לא עליה): הרכבת מוצגת איפה שהיא באמת
  const lsnap = !riding && live && Date.now() - live.at < 90000 ? snapTo([...preSegs, ...segs], live) : null;
  const tr = tr1 && onTrack && tr1.state !== 'arrived' ? { ...tr1, at: snap!.at, live: true }
    : tr1 && lsnap && lsnap.d < 300 && tr1.state !== 'arrived' ? { ...tr1, at: lsnap.at, live: true } : tr1;
  // לומדים לבד איפה הרכבת עוצרת: אני בקרון ידוע, הרכבת עומדת (לא זזה 8 שניות) ליד תחנה –
  // המיקום שלי ברגע הזה = מקום העצירה של הקרון שלי. כל עצירה של כל נוסע מדייקת את המיפוי לכולם.
  const still = useRef<{ t: number; lat: number; lon: number } | null>(null);
  const learnedAt = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (!riding || !me || me.stale || !carSure || myCar < 1 || me.acc > 20 || stops.length < 2) { still.current = null; return; }
    const moving = me.speed != null ? me.speed > 0.7 : false;
    const p0 = still.current;
    if (moving || !p0 || mlen(p0, me) * 1000 > 4) { still.current = { t: me.t, lat: me.lat, lon: me.lon }; return; }
    if (me.t - p0.t < 8000) return;
    // התחנה הקרובה במסלול (לא האחרונה – אין לנו את התחנה שאחריה)
    let bi = -1, bd = 0.4;
    for (let i = 0; i < stops.length - 1; i++) { const d = mlen(stops[i], me); if (d < bd) { bd = d; bi = i; } }
    if (bi < 0) return;
    const key = `${trip.train}|${stops[bi].name}`;
    if (learnedAt.current.has(key)) return;
    const off = alongTrack(me.lat, me.lon, stops[bi].name, stops[bi + 1].name);
    if (off === null || Math.abs(off) > 450) return;
    learnedAt.current.add(key);
    savePoint(stops[bi].name, stops[bi + 1].name, { offset: off, car: myCar }, me.acc);
  }, [me?.t, riding, myCar, carSure]);
  // אני ברכבת עם GPS טוב: משדר (בלי שם) כדי שהממתינים בתחנות הבאות יראו אותה מתקרבת
  useEffect(() => { if (riding && onTrack && me && me.acc <= 60 && trip.train) pushTrainPos(trip.train, me, myCar); }, [riding, onTrack, me?.t]);
  const riders = people.filter(m => m.car > 0 || m.last);
  // אני על הרכבת ויש GPS: משווים את המקום שלי ללוח הזמנים ומדווחים לחברים כמה הרכבת מאחרת
  const meK = me ? `${me.lat.toFixed(4)},${me.lon.toFixed(4)}` : '';
  useEffect(() => {
    if (!riding || !me || me.acc > 100 || !onDelay || !trip.train || stops.length < 2) return;
    const at = timeAt(segs, stops, me);
    if (!at || at.off > 300) return; // לא על המסילה של הרכבת הזו
    const now = new Date(), date = +trip.train.split('@')[1];
    const t = now.getHours() * 60 + now.getMinutes() + (ymd(now) === date ? 0 : ymd(now) > date ? 1440 : -1440);
    const d = Math.round(t - at.min);
    if (d >= 0 && d <= 180) onDelay(d);
  }, [meK, riding]);

  // מצב המפה: זום ומרכז (בפיקסלים של העולם בזום הנוכחי)
  const [z, setZ] = useState(10);
  const [prov, setProv] = useState(provider);
  const [sat, setSat] = useState(satPref);
  const satOn = sat || (satAuto && z >= 16);
  const satErr = useRef(0);
  const satFail = () => { if (++satErr.current >= 6) { satErr.current = 0; if (SAT.fail()) { setTick(x => x + 1); return; } satPref = false; satAuto = false; setSat(false); } };
  const toggleSat = () => { tap(); const v = !satOn; satPref = v; satAuto = false; setSat(v); try { localStorage.setItem('karon-sat', v ? '1' : '0'); } catch {} };
  const errs = useRef(0);
  const nextProv = () => { if (prov < PROVIDERS.length - 1) { provider = prov + 1; errs.current = 0; setProv(provider); } };
  // בדיקה בהתחלה: אם ספק המפה לא עונה כמו שצריך – מחליפים לפני שהמשתמש רואה מפה ריקה
  useEffect(() => {
    let on = true;
    (async () => { for (let i = provider; i < PROVIDERS.length; i++) { if (await tileOk(i)) { if (on && i !== provider) { provider = i; setProv(i); } return; } } })();
    return () => { on = false; };
  }, []);
  const [c, setC] = useState<[number, number] | null>(null);
  const dims = useRef({ w: 0, h: H }); // גודל המפה שמוצגת עכשיו (רגילה או מסך מלא)
  dims.current = full ? { w: win.width, h: win.height } : { w: W, h: H };
  const fit = (pts: Pt[]) => {
    const { w, h } = dims.current;
    if (!w || !pts.length) return;
    let zz = 16;
    for (; zz > 6; zz--) {
      const p = pts.map(q => project(q.lat, q.lon, zz));
      const xs = p.map(q => q[0]), ys = p.map(q => q[1]);
      if (Math.max(...xs) - Math.min(...xs) < w - 140 && Math.max(...ys) - Math.min(...ys) < h - 130) break;
    }
    const p = pts.map(q => project(q.lat, q.lon, zz));
    const xs = p.map(q => q[0]), ys = p.map(q => q[1]);
    // לא מתחת לכפתורים (בצד) ולא מתחת לשורת המצב (למעלה)
    setZ(zz); setC([(Math.max(...xs) + Math.min(...xs)) / 2 + (L === 'left' ? 25 : -25), (Math.max(...ys) + Math.min(...ys)) / 2 - 12]);
  };
  const fitted = useRef('');
  useEffect(() => {
    const key = `${W}|${trip.from}|${trip.to}|${trip.train}`;
    if (!W || fitted.current === key) return;
    fitted.current = key;
    fit([...(tr0?.state === 'before' ? preSegs.flat() : []), ...segs.flat()]);
  }, [W, stops]);

  // מעקב כמו בגוגל מפות: המפה זזה עם הנקודה הכחולה (או עם הרכבת) עד שגוררים אותה
  const [follow, setFollow] = useState<'me' | 'train' | null>(null);
  const meKey = me ? `${me.lat},${me.lon}` : '';
  const trKey = tr ? `${tr.at.lat.toFixed(5)},${tr.at.lon.toFixed(5)}` : '';
  useEffect(() => {
    const p = follow === 'me' ? meAt : follow === 'train' ? tr?.at : null;
    if (!p) return;
    const q = project(p.lat, p.lon, z); setC([q[0], q[1] + 10]);
  }, [follow, meKey, trKey, z]);
  // הרכבת מגיעה אליי (3 דקות לפני, או כבר ברציף): המפה מתקרבת לתחנה לבד ומראה את הקרונות ברציף – פעם אחת
  const layout = useStopLayout(trip.from, stops[1]?.name ?? '', cars || 4, segs[0]);
  const arrivedFor = useRef('');
  useEffect(() => {
    if (!tr || riding || tr.state !== 'approach' || touched.current || !layout) return;
    // המפתח כולל את מקום העצירה – כשהוא נטען מהשרת אחרי רגע, המפה מתמרכזת שוב (עד שהמשתמש מזיז אותה)
    const key = `${trip.train ?? ''}|${Math.round(layout.front / 25)}`;
    if (!((tr as any).parked || (tr as any).near <= 3.5) || arrivedFor.current === key) return;
    arrivedFor.current = key;
    const m = layout.at(layout.front - ((cars || 4) * CAR_LEN) / 2), zz = 17, q = project(m.lat, m.lon, zz);
    setFollow(null); setZ(zz); setC([q[0], q[1] + 10]);
  }, [trKey, riding, layout?.front]);
  // הרכבת בדרך אליי (ועוד לא ממש קרובה): המפה מראה את הרכבת ואת התחנה שלי יחד ומתעדכנת איתה
  const apprKey = useRef('');
  useEffect(() => {
    if (!tr || riding || tr.state !== 'approach' || (tr as any).parked || (tr as any).near <= 3.5 || touched.current || follow) return;
    const poly = (tr as any).poly as Pt[] | null, f = (tr as any).f ?? 0;
    const st0 = stops[0]; if (!st0) return;
    const k = `${tr.at.lat.toFixed(3)},${tr.at.lon.toFixed(3)}`;
    if (apprKey.current === k) return;
    apprKey.current = k;
    const ahead: Pt[] = [];
    if (poly) for (let q = f; q <= 1.0001; q += 0.1) ahead.push(along(poly, Math.min(1, q)));
    const rest = preSegs.slice(((tr as any).seg ?? 0) + 1).flat();
    const mine = me && !me.stale && mlen(me, st0) < 3 ? [me] : [];
    fit([tr.at, ...ahead, ...rest, st0, ...mine]);
  }, [trKey, riding, follow]);
  // כמו במוביט: ברגע שיש מיקום – המפה נפתחת סביבך (פעם אחת, אם עוד לא הזזת אותה)
  const touched = useRef(false), auto = useRef(false);
  useEffect(() => { if (me && !auto.current && !touched.current && W && tr?.state !== 'approach') { auto.current = true; setZ(14); setFollow('me'); } }, [!!me, W]);

  const cRef = useRef(c); cRef.current = c;
  const zRef = useRef(z); zRef.current = z;
  /** זום סביב נקודה במסך (mx,my) – הנקודה שמתחת לאצבע נשארת במקום */
  const zoomAt = (dz: number, mx: number, my: number, from = cRef.current) => {
    const nz = Math.max(6, Math.min(19, zRef.current + dz)); if (!from) return;
    const k = 2 ** (nz - zRef.current), { w, h } = dims.current;
    const wx = from[0] + mx - w / 2, wy = from[1] + my - h / 2;
    setZ(nz); setC([wx * k - (mx - w / 2), wy * k - (my - h / 2)]);
  };
  // גרירה באצבע אחת, צביטה בשתי אצבעות, הקשה כפולה = התקרבות
  const [pinch, setPinch] = useState<{ s: number; mx: number; my: number } | null>(null);
  const g = useRef({ c0: [0, 0] as [number, number], off: [0, 0], d0: 0, mx: 0, my: 0, s: 1, pinching: false, moved: false, lastTap: 0 });
  const pts = (e: any) => { const T = (e.nativeEvent.touches?.length ? e.nativeEvent.touches : [e.nativeEvent]) as { pageX: number; pageY: number }[]; return T.map(q => [q.pageX - g.current.off[0], q.pageY - g.current.off[1]]); };
  const pan = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: e => {
      const n = e.nativeEvent;
      Object.assign(g.current, { c0: cRef.current ?? [0, 0], off: [n.pageX - n.locationX, n.pageY - n.locationY], pinching: false, moved: false, s: 1 });
      touched.current = true; setFollow(null);
    },
    onPanResponderMove: (e, gs) => {
      const P = pts(e), G = g.current;
      if (P.length >= 2) {
        const d = Math.hypot(P[0][0] - P[1][0], P[0][1] - P[1][1]);
        if (!G.pinching) Object.assign(G, { pinching: true, d0: d || 1, mx: (P[0][0] + P[1][0]) / 2, my: (P[0][1] + P[1][1]) / 2, c0: cRef.current ?? [0, 0] });
        G.s = Math.max(0.25, Math.min(8, d / G.d0));
        setPinch({ s: G.s, mx: G.mx, my: G.my });
      } else if (!G.pinching) {
        if (Math.abs(gs.dx) + Math.abs(gs.dy) > 6) G.moved = true;
        setC([G.c0[0] - gs.dx, G.c0[1] - gs.dy]);
      }
    },
    onPanResponderRelease: e => {
      const G = g.current;
      if (G.pinching) { setPinch(null); const dz = Math.round(Math.log2(G.s)); if (dz) zoomAt(dz, G.mx, G.my, G.c0); return; }
      if (G.moved) return;
      const now = Date.now();
      if (now - G.lastTap < 320) { const [p] = pts(e); zoomAt(1, p[0], p[1]); G.lastTap = 0; } else G.lastTap = now;
    },
  }), []);
  // במחשב: גלגלת העכבר
  const boxRef = useRef<any>(null), fullRef = useRef<any>(null);
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const el = (full ? fullRef.current : boxRef.current) as HTMLElement | null;
    if (!el?.addEventListener) return;
    let acc = 0;
    const onWheel = (ev: WheelEvent) => {
      ev.preventDefault(); acc += ev.deltaY;
      if (Math.abs(acc) < 60) return;
      const r = el.getBoundingClientRect(); zoomAt(acc < 0 ? 1 : -1, ev.clientX - r.left, ev.clientY - r.top); acc = 0;
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [full, W]);

  const zoom = (d: number) => { tap(); const { w, h } = dims.current; zoomAt(d, w / 2, h / 2); };
  const centerOn = (p: Pt, zz = Math.max(z, 14)) => { tap(); const q = project(p.lat, p.lon, zz); setZ(zz); setC([q[0], q[1] + 10]); };

  const meR = me ? Math.min(140, Math.max(10, me.acc / ((156543.03 * Math.cos((me.lat * Math.PI) / 180)) / 2 ** z))) : 0;
  const status = (!trip.train ? `${short(trip.from)} ← ${short(trip.to)}`
    : !tr ? 'אין מידע על הרכבת היום'
    : tr.state === 'approach' ? ((tr as any).parked ? 'הרכבת עומדת עכשיו ברציף שלך' : `הרכבת בדרך אליך · יצאה מ${short((tr as any).prev?.name ?? '')} · מגיעה בעוד ${dur(Math.max(1, Math.ceil((tr as any).near - DW)))}`)
    : tr.state === 'before' ? `יוצאת בעוד ${dur(tr.mins)}`
    : tr.state === 'arrived' ? `הרכבת הגיעה ל${short(trip.to)}`
    : `הרכבת בדרך ל${short(tr.next.name)} · עוד ${dur(tr.mins)}`)
    + (tr && tr.state !== 'arrived' && delay >= 2 ? ` · מאחרת ${delay} דק'` : '')
    + (tr && tr.state !== 'arrived' && trip.train ? ((tr as any).live ? ' · מיקום חי' : dls.length ? ' · לפי נוסעים' : ' · משוער') : '');

  const map = (w: number, h: number, isFull: boolean) => {
    const scr = (p: Pt) => { const q = project(p.lat, p.lon, z); return [q[0] - (c?.[0] ?? 0) + w / 2, q[1] - (c?.[1] ?? 0) + h / 2]; };
    const tiles: { x: number; y: number; l: number; t: number }[] = [];
    if (c && w) {
      const n = 2 ** z, m = pinch && pinch.s < 1 ? (1 / pinch.s - 1) / 2 : 0; // בזמן הקטנה – לטעון גם מסביב
      const x0 = Math.floor((c[0] - w / 2 - w * m) / TILE), x1 = Math.floor((c[0] + w / 2 + w * m) / TILE), y0 = Math.floor((c[1] - h / 2 - h * m) / TILE), y1 = Math.floor((c[1] + h / 2 + h * m) / TILE);
      for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) if (y >= 0 && y < n) tiles.push({ x: ((x % n) + n) % n, y, l: x * TILE - c[0] + w / 2, t: y * TILE - c[1] + h / 2 });
    }
    const line = stops.map(scr);
    const ps = pinch ?? { s: 1, mx: w / 2, my: h / 2 };
    return (
      <View ref={isFull ? fullRef : boxRef} onLayout={isFull ? undefined : e => setW(e.nativeEvent.layout.width)} {...pan.panHandlers}
        style={[{ height: h, backgroundColor: '#e8eef0', overflow: 'hidden' }, Platform.OS === 'web' && ({ touchAction: 'none', cursor: 'grab', userSelect: 'none' } as object)]}>
        <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, transform: [{ translateX: (ps.mx - w / 2) * (1 - ps.s) }, { translateY: (ps.my - h / 2) * (1 - ps.s) }, { scale: ps.s }] }}>
          {satOn ? <>
            {tiles.map(t => <Image key={`s${SAT.mt ? 1 : 0}${z}/${t.x}/${t.y}/${t.l}`} source={{ uri: SAT.url(Math.min(z, SAT.max), t.x, t.y) }} onLoad={() => { satErr.current = 0; }} onError={satFail} style={{ position: 'absolute', [L]: t.l, top: t.t, width: TILE, height: TILE }} />)}
            {!SAT.mt && tiles.map(t => <Image key={`l${z}/${t.x}/${t.y}/${t.l}`} source={{ uri: SAT_LABELS(z, t.x, t.y) }} style={{ position: 'absolute', [L]: t.l, top: t.t, width: TILE, height: TILE }} />)}
          </> : tiles.map(t => <Image key={`${z}/${t.x}/${t.y}/${t.l}`} source={{ uri: PROVIDERS[prov].url(z, t.x, t.y) }} onError={() => { if (++errs.current >= 4) nextProv(); }} style={[{ position: 'absolute', [L]: t.l, top: t.t, width: TILE, height: TILE }, TILE_LOOK]} />)}

          {/* הרכבת בדרך אליי: הקטע שממנו היא מגיעה – קו מקווקו דק */}
          {tr && tr.state === 'approach' && !(tr as any).parked && preSegs.map((seg, si) => {
            const P = seg.map(scr);
            return P.slice(1).map((b, i) => {
              const a = P[i], len = Math.hypot(b[0] - a[0], b[1] - a[1]), ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
              return <View key={`pre-${si}-${i}`} style={{ position: 'absolute', [L]: (a[0] + b[0]) / 2 - (len + 5) / 2, top: (a[1] + b[1]) / 2 - 2.5, width: len + 5, height: 5, borderRadius: 3, backgroundColor: 'rgba(12,31,34,.55)', borderWidth: 1, borderColor: '#fff', transform: [{ rotate: `${ang}rad` }] }} />;
            });
          })}
          {/* המסלול – כמו במוביט: קו עבה עם שוליים לבנים, מה שהרכבת כבר עברה באפור */}
          {[0, 1].map(layer => segs.map((seg, si) => {
            const passed = tr && tr.state === 'riding' ? si < tr.seg : false;
            const P = seg.map(scr);
            return P.slice(1).map((b, i) => {
              const a = P[i], len = Math.hypot(b[0] - a[0], b[1] - a[1]), ang = Math.atan2(b[1] - a[1], b[0] - a[0]), lw = layer ? 6 : 11;
              return <View key={`${layer}-${si}-${i}`} style={{ position: 'absolute', [L]: (a[0] + b[0]) / 2 - (len + lw) / 2, top: (a[1] + b[1]) / 2 - lw / 2, width: len + lw, height: lw, borderRadius: lw / 2, backgroundColor: layer ? (passed ? '#9aa5a8' : C.teal) : '#fff', transform: [{ rotate: `${ang}rad` }] }} />;
            });
          }))}
          {/* תחנות */}
          {stops.map((s, i) => {
            const [x, y] = line[i], end = i === 0 || i === stops.length - 1;
            return (
              <View key={s.name} style={{ position: 'absolute', [L]: x - 60, top: y - (end ? 8 : 5), width: 120, alignItems: 'center' }}>
                <View style={{ width: end ? 16 : 10, height: end ? 16 : 10, borderRadius: 8, backgroundColor: '#fff', borderWidth: end ? 4 : 2.5, borderColor: end ? C.deep : C.teal }} />
                {(end || z >= 12) && !(i === 0 && tr && (tr as any).parked && z >= 15) && <Text numberOfLines={1} style={{ marginTop: 2, fontFamily: end ? F.b : F.m, fontSize: end ? 12 : 10, color: C.deep, backgroundColor: 'rgba(255,255,255,.85)', paddingHorizontal: 4, borderRadius: 4, overflow: 'hidden' }}>{short(s.name)}</Text>}
              </View>
            );
          })}

          {/* אני – נקודה כחולה */}
          {me && meAt && !(tr as any)?.live && (() => {
            const [x, y] = scr(meAt);
            const blue = me.stale ? '#8a96a3' : '#1a73e8';
            const hd = me.heading;
            return (
              <View style={{ position: 'absolute', [L]: x - meR, top: y - meR, width: meR * 2, height: meR * 2, borderRadius: meR, backgroundColor: me.stale ? 'rgba(138,150,163,.15)' : 'rgba(26,115,232,.13)', borderWidth: 1, borderColor: me.stale ? 'rgba(138,150,163,.4)' : 'rgba(26,115,232,.3)', alignItems: 'center', justifyContent: 'center' }}>
                {hd != null && !me.stale && (
                  <View style={{ position: 'absolute', width: 44, height: 44, alignItems: 'center', transform: [{ rotate: `${L === 'left' ? hd : -hd}deg` }] }}>
                    <View style={{ width: 0, height: 0, borderLeftWidth: 13, borderRightWidth: 13, borderBottomWidth: 22, borderLeftColor: 'transparent', borderRightColor: 'transparent', borderBottomColor: 'rgba(26,115,232,.45)' }} />
                  </View>
                )}
                <View style={{ width: 18, height: 18, borderRadius: 9, backgroundColor: blue, borderWidth: 3, borderColor: '#fff', shadowColor: '#000', shadowOpacity: .3, shadowRadius: 3 }} />
              </View>
            );
          })()}

          {/* בזום קרוב: הקרונות עצמם על המסילה, צבועים לפי העומס */}
          {tr && cars > 0 && z >= 16 && (tr.state === 'riding' || tr.state === 'approach') && (tr as any).poly && !(tr as any).parked && (() => {
            const sg = (tr as any).poly as Pt[];
            let km = 0; for (let i = 1; i < sg.length; i++) km += mlen(sg[i - 1], sg[i]);
            if (km <= 0) return null;
            const df = CAR_LEN / 1000 / km;
            return Array.from({ length: cars }, (_, i) => i + 1).map(n => {
              const fa = tr.f - (n - 1) * df, fb = tr.f - n * df;
              if (fb < 0) return null;
              const [x1, y1] = scr(along(sg, fa)), [x2, y2] = scr(along(sg, fb));
              const cx = (x1 + x2) / 2, cy = (y1 + y2) / 2, len = Math.hypot(x2 - x1, y2 - y1);
              const a2 = Math.atan2(y2 - y1, (x2 - x1) * (L === 'left' ? 1 : -1)) * 180 / Math.PI;
              const x = carVal(crowd, n);
              return <CarTop key={n} x={L === 'left' ? cx : w - cx} y={cy} len={len} h={Math.max(8, Math.min(16, len * 0.13))} ang={a2} n={n} head={n === 1} dir={1} load={x ? loadColor(x.v, C) : null} mine={myCar === n} />;
            });
          })()}

          {/* הרכבת עומדת ברציף שלי: הקרונות במקום שבו הם עוצרים */}
          {tr && cars > 0 && z >= 15 && (tr as any).parked && layout && Array.from({ length: cars }, (_, i) => i + 1).map(n => {
            const [pa, pb] = layout.car(n), [x1, y1] = scr(pa), [x2, y2] = scr(pb);
            const cx = (x1 + x2) / 2, cy = (y1 + y2) / 2, len = Math.hypot(x2 - x1, y2 - y1);
            const a2 = Math.atan2(y2 - y1, (x2 - x1) * (L === 'left' ? 1 : -1)) * 180 / Math.PI;
            const x = carVal(crowd, n);
            return <CarTop key={`p${n}`} x={L === 'left' ? cx : w - cx} y={cy} len={len} h={Math.max(8, Math.min(16, len * 0.13))} ang={a2} n={n} head={n === 1} dir={1} load={x ? loadColor(x.v, C) : null} mine={myCar === n} />;
          })}

          {/* הרכבת והחברים שעליה */}
          {tr && (() => {
            // הרכבת ברציף: הסמל בראש הרכבת, צמוד לקרונות
            const [x, y] = scr((tr as any).parked && layout && cars > 0 ? layout.at(layout.front + 32) : tr.at);
            const carsShown = cars > 0 && (((tr as any).parked && z >= 15) || (z >= 16 && (tr as any).poly));
            // לאן הרכבת נוסעת: נקודה קצת קדימה על המסילה → חץ שמסתובב עם הקו
            const sg = tr.state === 'riding' ? segs[tr.seg] : null;
            let ang: number | null = null;
            if (sg) {
              const [x2, y2] = scr(along(sg, Math.min(1, tr.f + 0.02))), [x1, y1] = tr.f + 0.02 > 1 ? scr(along(sg, tr.f - 0.02)) : [x, y];
              const dx = (x2 - x1) * (L === 'left' ? 1 : -1), dy = y2 - y1;
              if (Math.abs(dx) + Math.abs(dy) > 0.5) ang = Math.atan2(dy, dx) * 180 / Math.PI;
            }
            return (
              <View style={{ position: 'absolute', [L]: x - 60, top: y - 18, width: 120, alignItems: 'center' }}>
                {ang != null && (
                  <View pointerEvents="none" style={{ position: 'absolute', top: -8, width: 52, height: 52, direction: 'ltr', flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', transform: [{ rotate: `${ang}deg` }] }}>
                    <View style={{ width: 0, height: 0, borderTopWidth: 7, borderBottomWidth: 7, borderLeftWidth: 10, borderTopColor: 'transparent', borderBottomColor: 'transparent', borderLeftColor: C.coral }} />
                  </View>
                )}
                <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: C.deep, borderWidth: 3, borderColor: (tr as any).live ? '#1a73e8' : '#fff', alignItems: 'center', justifyContent: 'center', shadowColor: '#000', shadowOpacity: .3, shadowRadius: 4 }}>
                  <Ionicons name="train" size={18} color="#fff" />
                </View>
                {cars > 0 && !carsShown && (
                  <View pointerEvents="none" style={{ flexDirection: 'row', direction: 'ltr', gap: 2, marginTop: 3, backgroundColor: '#fff', borderRadius: 6, padding: 2, shadowColor: '#000', shadowOpacity: .2, shadowRadius: 3 } as any}>
                    <View style={{ width: 7, height: 9, borderTopLeftRadius: 5, borderRadius: 2, backgroundColor: C.deep }} />
                    {Array.from({ length: cars }, (_, i) => i + 1).map(n => { const x = carVal(crowd, n); return <View key={n} style={{ width: 9, height: 9, borderRadius: 2, backgroundColor: x ? loadColor(x.v, C) : '#c9d1cf', opacity: x && !x.now ? .6 : 1, borderWidth: myCar === n ? 1.5 : 0, borderColor: '#2584ff' }} />; })}
                  </View>
                )}
                {riders.length > 0 && !carsShown && (
                  <View style={[st.rowC, { marginTop: 3, backgroundColor: '#fff', borderRadius: 14, padding: 2, paddingHorizontal: 4 }]}>
                    {riders.slice(0, 4).map((m, i) => <View key={m.id} style={{ marginStart: i ? -6 : 0 }}><Avatar m={m} size={20} me={m.id === meId} /></View>)}
                    {riders.length > 4 && <Text style={{ fontSize: 10, marginHorizontal: 3, fontFamily: F.b, color: C.deep }}>+{riders.length - 4}</Text>}
                  </View>
                )}
              </View>
            );
          })()}
        </View>

        {/* מצב הרכבת */}
        <View pointerEvents="none" style={[st.rowC, { position: 'absolute', top: isFull ? 54 : 10, start: 10, end: 60, gap: 6, backgroundColor: 'rgba(255,255,255,.95)', paddingVertical: 7, paddingHorizontal: 10, borderRadius: 12 }]}>
          <Ionicons name="train" size={14} color={C.teal} />
          <Text numberOfLines={1} style={{ flex: 1, fontFamily: F.m, fontSize: 13, color: C.deep }}>{status}</Text>
        </View>

        {/* כפתורים */}
        <View style={{ position: 'absolute', top: isFull ? 54 : 10, end: 10, gap: 8 }}>
          {([
            [isFull ? 'close' : 'expand', () => { tap(); setFull(!isFull); }, isFull ? 'סגירת מסך מלא' : 'מסך מלא'],
            [satOn ? 'map-outline' : 'earth', toggleSat, satOn ? 'מפה רגילה' : 'מבט לווין'],
            ['add', () => zoom(1), 'הגדלה'],
            ['remove', () => zoom(-1), 'הקטנה'],
            ...(tr ? [['train', () => { centerOn(tr.at); setFollow('train'); }, 'הרכבת'] as const] : []),
            ...(me && meAt ? [[follow === 'me' ? 'navigate' : 'locate', () => { centerOn(meAt, Math.max(z, 15)); setFollow('me'); }, 'המיקום שלי'] as const] : []),
            ['scan-outline', () => { tap(); setFollow(null); fit([...segs.flat(), ...(me ? [me] : [])]); }, 'כל המסלול'],
          ] as [keyof typeof Ionicons.glyphMap, () => void, string][]).map(([icon, fn, label]) => (
            <Pressable key={label} onPress={fn} accessibilityLabel={label} style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: (label === 'המיקום שלי' && follow === 'me') || (label === 'הרכבת' && follow === 'train') ? '#e3efff' : '#fff', alignItems: 'center', justifyContent: 'center', shadowColor: '#000', shadowOpacity: .15, shadowRadius: 4 }}>
              <Ionicons name={icon} size={20} color={icon === 'locate' || icon === 'navigate' ? '#1a73e8' : C.deep} />
            </Pressable>
          ))}
        </View>

        <Text pointerEvents="none" style={{ position: 'absolute', bottom: isFull ? 24 : 3, [L]: 6, fontSize: 9, color: '#555', backgroundColor: 'rgba(255,255,255,.7)', paddingHorizontal: 3 }}>{satOn ? SAT.credit : PROVIDERS[prov].credit}</Text>
      </View>
    );
  };

  return (
    <View style={[st.card, { padding: 0, overflow: 'hidden' }]}>
      {map(W, H, false)}
      {me ? (
        <View style={[st.rowC, { gap: 8, justifyContent: 'center', paddingTop: 9 }]}>
          <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: me.stale ? C.mut : me.acc <= 25 ? C.green : me.acc <= 80 ? C.amber : C.red }} />
          <Text style={[st.hint, { fontSize: 12 }]}>{me.stale ? 'מחפש אות GPS…' : onTrack ? `על המסילה · דיוק ±${Math.round(me.acc)} מ׳` : me.acc <= 25 ? `מיקום מדויק · ±${Math.round(me.acc)} מ׳` : me.acc <= 80 ? `מיקום בינוני · ±${Math.round(me.acc)} מ׳` : `מיקום חלש · ±${Math.round(me.acc)} מ׳ – צאו לשטח פתוח`}</Text>
        </View>
      ) : <Text style={[st.hint, { textAlign: 'center', paddingTop: 8, fontSize: 12 }]}>גוררים כדי לזוז · שתי אצבעות או הקשה כפולה לזום</Text>}
      {!gps && onGps && (
        <Pressable onPress={onGps} style={[st.rowC, { gap: 10, padding: 14 }]}>
          <View style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: '#1a73e8', borderWidth: 2, borderColor: '#fff' }} />
          <Text style={[st.body, { flex: 1 }]}>להראות גם אותי על המפה</Text>
          <Text style={[st.hint, { color: C.teal, fontFamily: F.m }]}>הפעלת מיקום</Text>
        </Pressable>
      )}
      {(!gps && onGps) ? null : <View style={{ height: 8 }} />}
      {cars > 0 && trip.train && (
        <View style={{ paddingHorizontal: 16, paddingBottom: 14, paddingTop: 6, borderTopWidth: 1, borderTopColor: C.line }}>
          <Text style={[st.label, { marginTop: 4 }]}>{`הקרונות ברכבת ${trip.train.split('@')[0]}`}</Text>
          <CarStrip cars={cars} crowd={crowd} dest={trip.to} myCar={myCar} />
        </View>
      )}
      <Modal visible={full} animationType="fade" onRequestClose={() => setFull(false)}>
        {full && map(win.width, win.height, true)}
      </Modal>
    </View>
  );
}
