// התחנה מלמעלה: תמונת לוויין (לא חיה – צולמה לפני חודשים), ועליה הרכבת בדיוק במקום שבו היא עוצרת,
// קרון אחרי קרון (לפי מה שהאפליקציה למדה מנוסעים קודמים), הנקודה שלי, ואיפה עומדים הממתינים.
// מכאן יודעים מול איזה קרון אני עומד – בלי לשאול שאלות.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Image, Pressable, View } from 'react-native';
import { Text } from '../T';
import { Ionicons } from '../Icon';
import { CAR_LEN, MyPos, Point, alongTrack, learnedPoints, saveAnchor, savePoint } from '../gps';
import { stationCoord } from '../timetable';
import { useTrack } from '../track';
import { usePlatforms, useStationRails } from '../platforms';
import { Platform as Plat } from '../platform';
import { SAT } from './LiveMap';
import { F, useT } from '../theme';
import { short, tap } from '../ui';
import { framed } from '../live';
import CarTop from './CarTop';
import { LivePos } from '../trainLive';

const TILE = 256, H = 230;
const proj = (lat: number, lon: number, Z: number): [number, number] => {
  const s = TILE * 2 ** Z, sin = Math.sin((lat * Math.PI) / 180);
  return [((lon + 180) / 360) * s, (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * s];
};

type Props = { from: string; next: string; cars: number; me: MyPos | null; plat?: Plat; untilDep: number | null; arrAt?: number | null; live?: LivePos | null; askCount?: boolean; onCount?: (n: number) => void; known?: boolean; gps: boolean; onGps?: () => void; myCar: number; trainNo?: string; onCars?: (n: number) => void };

export default function StationSat({ from, next, cars, me: raw, plat, untilDep, arrAt = null, live = null, askCount = false, onCount, known = true, gps, onGps, myCar, trainNo, onCars }: Props) {
  const { st, C } = useT();
  const [w, setW] = useState(0);
  const [pts, setPts] = useState<Point[]>([]);
  const [bad, setBad] = useState(0);
  const [rev, setRev] = useState(0);
  // כיוונון ידני: מזיזים את הרכבת על התמונה עד שהיא יושבת על הפסים; נשמר לתחנה (אצלי – מיד, ולכולם – כמיפוי)
  const akey = `${from}|${next}`;
  const [adj, setAdj] = useState(false);
  const [delta, setDelta] = useState(0);
  const [manual, setManual] = useState<number | null>(() => { try { const v = localStorage.getItem('karon-man:' + akey); return v === null ? null : +v; } catch { return null; } });
  const [trackPick, setTrackPick] = useState(() => { try { return +(localStorage.getItem('karon-trkpick:' + akey) || 0); } catch { return 0; } });
  useEffect(() => {
    try { const v = localStorage.getItem('karon-man:' + akey); setManual(v === null ? null : +v); setTrackPick(+(localStorage.getItem('karon-trkpick:' + akey) || 0)); } catch {}
    setAdj(false); setDelta(0);
  }, [akey]);
  useEffect(() => { let on = true; learnedPoints(from, next).then(p => on && setPts(p)); return () => { on = false; }; }, [from, next, rev]);
  // GPS נקי יותר: ממוצע של המדידות מ-15 השניות האחרונות כשעומדים במקום (משוקלל לפי הדיוק של כל מדידה)
  const buf = useRef<MyPos[]>([]);
  const me = useMemo(() => {
    if (!raw || raw.stale) { buf.current = []; return null; }
    const k = Math.cos((raw.lat * Math.PI) / 180) * 111320;
    const d = (x: MyPos) => Math.hypot((x.lat - raw.lat) * 110540, (x.lon - raw.lon) * k);
    const b = [...buf.current.filter(x => x.t !== raw.t), raw].filter(x => raw.t - x.t < 15000 && d(x) < Math.max(12, raw.acc));
    buf.current = b;
    let W = 0, la = 0, lo = 0;
    for (const x of b) { const wt = 1 / Math.max(3, x.acc) ** 2; W += wt; la += x.lat * wt; lo += x.lon * wt; }
    const acc = Math.max(3, Math.min(...b.map(x => x.acc)) / Math.sqrt(b.length));
    return { ...raw, lat: la / W, lon: lo / W, acc, n: b.length };
  }, [raw?.t, raw?.lat, raw?.lon, raw?.stale]);
  // הרכבת נכנסת לתחנה: שעון מהיר (5 פעמים בשנייה) רק בדקות שסביב העצירה
  const [now, setNow] = useState(Date.now());
  const fast = (arrAt !== null && Math.abs(now - arrAt) < 4 * 60000) || (!!live && now - live.at < 90000);
  useEffect(() => { const i = setInterval(() => setNow(Date.now()), fast ? 200 : 5000); return () => clearInterval(i); }, [fast]);
  const [tilt, setTilt] = useState(() => { try { return localStorage.getItem('karon-3d') !== '0'; } catch { return true; } });
  const smooth = useRef<number | null>(null);
  const [mapMsg, setMapMsg] = useState('');
  const [mapOpen, setMapOpen] = useState(false);
  const seg = useTrack([from, next])[0];
  const plats = usePlatforms(from);

  const fr = useMemo(() => {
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
    // מטרים לאורך המסילה (מנקודת התחנה) ולרוחב – כמו alongTrack
    const loc = (lat: number, lon: number) => { const dx = (lon - A[1]) * k, dy = (lat - A[0]) * 110540; return { a: dx * ux + dy * uy, l: -dx * uy + dy * ux }; };
    const oL = loc(o.lat, o.lon).l;
    const atL = (d: number, l: number) => { const p = at(d), sh = l - oL; return { lat: p.lat + (ux * sh) / 110540, lon: p.lon - (uy * sh) / k }; };
    return { at, atL, ux, uy, side, loc, A, k, oL };
  }, [from, next, seg]);

  const myOff = me && !me.stale ? alongTrack(me.lat, me.lon, from, next) : null;
  // הרציף: מ-OpenStreetMap. אם אני על הרציף – הרציף שעליו אני עומד; אחרת הארוך והקרוב לתחנה
  const pf = useMemo(() => {
    if (!fr || !plats.length) return null;
    const ms = me && !me.stale ? fr.loc(me.lat, me.lon) : null;
    const list = plats.map(w => { const q = w.map(p => fr.loc(p.lat, p.lon)); const as = q.map(x => x.a); return { min: Math.min(...as), max: Math.max(...as), l: q.reduce((t, x) => t + x.l, 0) / q.length }; })
      .filter(x => x.max - x.min > 60 && x.max - x.min < 600 && x.min < 250 && x.max > -250);
    if (!list.length) return null;
    const score = (x: typeof list[0]) => ms && ms.a > x.min - 20 && ms.a < x.max + 20 ? Math.abs(ms.l - x.l) : 1000 + Math.abs(x.l) - (x.max - x.min) / 10;
    return list.sort((a, b) => score(a) - score(b))[0];
  }, [fr, plats, me?.lat, me?.lon]);

  // הפסים האמיתיים: בוחרים את המסילה שצמודה לרציף (או הקרובה לתחנה) – והקרונות מצוירים עליה, כולל עיקולים
  const rails = useStationRails(from);
  const geo = useMemo(() => {
    if (!fr) return null;
    if (!rails.length) return fr;
    const ways = rails.map(w => w.map(p => fr.loc(p.lat, p.lon)).filter(q => q.a > -700 && q.a < 700)).filter(w => w.length >= 2)
      .map(w => ({ w, l: w.reduce((t, q) => t + q.l, 0) / w.length, span: Math.max(...w.map(q => q.a)) - Math.min(...w.map(q => q.a)) }))
      .filter(x => x.span > 30 && Math.max(...x.w.map(q => q.l)) - Math.min(...x.w.map(q => q.l)) < Math.max(25, x.span * 0.35)); // לאורך התחנה, לא חוצה
    if (!ways.length) return fr;
    // ליד הרציף: המסילה הכי קרובה לקצה הרציף (לא מתחתיו); בלי רציף – הכי קרובה לנקודת התחנה
    const want = pf ? pf.l : fr.oL;
    const score = (x: typeof ways[0]) => (pf ? Math.abs(Math.abs(x.l - pf.l) - 5) : Math.abs(x.l - want)) - Math.min(x.span, 400) / 200;
    // מסילות שונות (מקבצים לפי המרחק הצידה), מהמתאימה ביותר – ואפשר לבחור ידנית אחרת
    const sorted = ways.slice().sort((a, b) => score(a) - score(b));
    const groups: typeof ways[0][] = [];
    for (const x of sorted) if (!groups.some(g => Math.abs(g.l - x.l) < 3.5)) groups.push(x);
    const best = groups[trackPick % groups.length];
    // כל חלקי אותה מסילה (באותו קו רוחבי), ממוינים לאורך
    const pts = ways.filter(x => Math.abs(x.l - best.l) < 3.5).flatMap(x => x.w).sort((a, b) => a.a - b.a);
    if (pts.length < 2) return fr;
    const lAt = (d: number) => {
      if (d <= pts[0].a) return pts[0].l;
      if (d >= pts[pts.length - 1].a) return pts[pts.length - 1].l;
      let i = 1; while (pts[i].a < d) i++;
      const p0 = pts[i - 1], p1 = pts[i], t = (d - p0.a) / Math.max(0.01, p1.a - p0.a);
      return p0.l + (p1.l - p0.l) * t;
    };
    const { A, k, ux, uy } = fr;
    const at = (d: number) => { const l = lAt(d), dx = d * ux - l * uy, dy = d * uy + l * ux; return { lat: A[0] + dy / 110540, lon: A[1] + dx / k }; };
    return { ...fr, at, real: true, tracks: groups.length };
  }, [fr, rails, pf?.l, trackPick]);
  // איפה עוצר הקצה הקדמי של קרון 1: לפי נוסעים קודמים (הכי מדויק), אחרת לפי קצה הרציף, אחרת – באמצע התחנה
  const learned = pts.length >= 2;
  const len = cars * CAR_LEN;
  const front0 = manual !== null ? manual : learned ? [...pts.map(p => p.offset + (p.car - 0.5) * CAR_LEN)].sort((a, b) => a - b)[Math.floor(pts.length / 2)]
    : pf ? (pf.max - pf.min > len + 10 ? pf.max - 8 : pf.max) : len / 2;
  const front = front0 + (adj ? delta : 0);
  const src: 'learned' | 'platform' | 'guess' = learned ? 'learned' : pf ? 'platform' : 'guess';
  const near = myOff !== null && Math.abs(myOff) < 450 && !!geo && geo.side(me!.lat, me!.lon) < 80;
  const inTrain = near && myOff! <= front + 15 && myOff! >= front - cars * CAR_LEN - 15; // עומדים לאורך הרכבת (ולא הרחק מעבר לקצה)
  // מול איזה קרון. קרוב לגבול בין שני קרונות (פחות מהדיוק של ה-GPS) – אומרים את שניהם
  const facingList = (() => {
    if (!inTrain) return [] as number[];
    const real = Math.min(cars - 1e-6, Math.max(0, (front - myOff!) / CAR_LEN));
    const c = Math.floor(real) + 1, frac = real - Math.floor(real);
    const nb = frac < .5 ? c - 1 : c + 1;
    const two = Math.min(frac, 1 - frac) * CAR_LEN < me!.acc && nb >= 1 && nb <= cars;
    return two ? [Math.min(c, nb), Math.max(c, nb)] : [c];
  })();
  const facing = facingList.length === 1 ? facingList[0] : null;
  const sure = src === 'learned' && !!me && me.acc <= 8 && facingList.length === 1;
  // מיפוי ידני: עומדים ליד קרון 1 (או הקרון האחרון) כשהרכבת בתחנה, ולוחצים
  const mapHere = async (kind: 'first' | 'last') => {
    tap();
    if (!me || myOff === null) return;
    if (me.acc > 15) { setMapMsg(`מחכים למיקום מדויק יותר (כרגע ±${Math.round(me.acc)} מ׳). עמדו במקום כמה שניות`); return; }
    if (kind === 'first') {
      await saveAnchor(from, next, myOff + CAR_LEN / 2, me.acc);
      savePoint(from, next, { offset: myOff, car: 1 }, me.acc);
      setMapMsg('נשמר! מעכשיו האפליקציה יודעת איפה קרון 1 עוצר בתחנה הזו – אצלכם ואצל כל הנוסעים');
    } else {
      const n = Math.round((front - myOff) / CAR_LEN + 0.5);
      if (n < 2 || n > 16) { setMapMsg('זה לא נראה כמו הקרון האחרון – עמדו ליד הקרון האחרון ונסו שוב'); return; }
      if (src === 'learned') savePoint(from, next, { offset: myOff, car: n }, me.acc);
      onCars?.(n);
      setMapMsg(`נשמר! ברכבת הזו ${n} קרונות`);
    }
    setRev(r => r + 1);
  };

  // תנועה: הרכבת בולמת לאורך 90 שניות (מ-60 קמ״ש לעצירה) – כמה מטרים הראש עוד לפני (שלילי) או אחרי (חיובי) מקום העצירה
  const BRAKE = 90, ACC = 16.7 / BRAKE, DWELL = 45;
  const tArr = arrAt === null ? null : (now - arrAt) / 1000; // שניות מהעצירה
  const phaseS: 'far' | 'coming' | 'stopped' | 'leaving' | 'gone' | null = tArr === null ? null : tArr < -BRAKE ? 'far' : tArr < 0 ? 'coming' : tArr < DWELL ? 'stopped' : tArr < DWELL + 60 ? 'leaving' : 'gone';
  const shiftS = phaseS === 'coming' ? -0.5 * ACC * tArr! * tArr! : phaseS === 'leaving' ? 0.5 * 0.5 * (tArr! - DWELL) ** 2 : phaseS === 'stopped' ? 0 : null;
  // מיקום חי מנוסע שעל הרכבת: איפה ראש הרכבת ביחס למקום העצירה (מטרים), עם המשך תנועה לפי המהירות מאז המדידה
  const liveShift = (() => {
    if (!live || !geo || now - live.at > 90000) return null;
    const q = geo.loc(live.lat, live.lon);
    if (Math.abs(q.l) > 150) return null; // לא על המסילה הזו
    let head = q.a + (live.car > 0 ? (live.car - 0.5) * CAR_LEN : (cars * CAR_LEN) / 2);
    const dt = Math.min(30, (now - live.at) / 1000);
    if (head < front && live.spd > 0.5) {
      // מתקרבת לעצירה: בולמת כך שתעצור בדיוק במקום (ולא "קופצת" מעבר)
      const d = front - head, a = Math.max(0.25, (live.spd * live.spd) / (2 * d)), t = Math.min(dt, live.spd / a);
      head = Math.min(front, head + live.spd * t - 0.5 * a * t * t);
    } else if (head >= front) head += live.spd * dt;
    const d = head - front;
    return d > -3000 && d < 500 ? d : null;
  })();
  const phase: typeof phaseS = liveShift === null ? phaseS
    : liveShift < -400 ? 'far' : liveShift < -3 ? 'coming' : liveShift <= 15 && (live!.spd ?? 0) < 2 ? 'stopped' : liveShift > 15 ? 'leaving' : 'coming';
  const target = liveShift === null ? shiftS : phase === 'far' ? null : phase === 'stopped' ? 0 : liveShift;
  // תנועה רכה: כשמגיעה נקודה חדשה הרכבת לא קופצת – מחליקה אליה
  if (target === null) smooth.current = null;
  else if (smooth.current === null || Math.abs(target - smooth.current) > 250) smooth.current = target;
  else smooth.current += (target - smooth.current) * 0.3;
  const shift = adj ? 0 : target === null ? null : Math.abs(target - smooth.current!) < 0.3 ? target : smooth.current;
  const liveOn = liveShift !== null;
  const comingIn = liveOn && phase === 'far' && live!.spd > 3 ? Math.round(-liveShift! / live!.spd) : arrAt !== null ? Math.max(0, Math.round((arrAt - now) / 1000)) : null;
  if (!geo) return null;
  // המרכז: אמצע הרכבת, ואם אני על הרציף – באמצע בינה לביני. זום שמכניס את שניהם
  const tMid = front - (cars * CAR_LEN) / 2;
    const cOff = near ? (Math.max(front, myOff! + 20) + Math.min(front - cars * CAR_LEN, myOff! - 20)) / 2 : tMid;
  // הרכבת בדרך פנימה: מרחיבים את התמונה לכיוון שממנו היא מגיעה (עד 350 מ׳), כדי לראות אותה נכנסת
  const extra = phase === 'coming' ? 160 : 0;
  const span = Math.max(cars * CAR_LEN, near ? Math.abs(myOff! - tMid) * 2 + 40 : 0) + 30 + extra;
  const mid = geo.at(cOff - extra / 2);
  const m1 = (156543.03 * Math.cos((mid.lat * Math.PI) / 180));
  const Z = Math.max(15, Math.min(SAT.max + 1, Math.floor(Math.log2((m1 * Math.max(200, w || 320) * .9) / span))));
  // תמונות הלוויין מגיעות עד זום 19 – מעבר לזה מגדילים את אותה תמונה
  const TZ = Math.min(Z, SAT.max), TS = TILE * 2 ** (Z - TZ);
  const c = proj(mid.lat, mid.lon, Z);
  const px = (lat: number, lon: number) => { const p = proj(lat, lon, Z); return [p[0] - c[0] + w / 2, p[1] - c[1] + H / 2]; };
  const mpp = m1 / 2 ** Z; // מטרים לפיקסל
  const ang = (Math.atan2(-geo.uy, geo.ux) * 180) / Math.PI;
  const tiles: { x: number; y: number; l: number; t: number }[] = [];
  if (w) {
    // בתלת-ממד רואים יותר רחוק (למעלה) – טוענים גם אריחים מסביב
    const pad = tilt ? 1 : 0;
    const x0 = Math.floor((c[0] - w / 2) / TS) - pad, x1 = Math.floor((c[0] + w / 2) / TS) + pad, y0 = Math.floor((c[1] - H / 2) / TS) - pad * 2, y1 = Math.floor((c[1] + H / 2) / TS) + pad;
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) tiles.push({ x, y, l: x * TS - c[0] + w / 2, t: y * TS - c[1] + H / 2 });
  }
  const here = phase === 'coming' || phase === 'stopped';
  const nCars = known ? `${cars} קרונות` : `לפחות ${cars} קרונות`;
  const status = phase === null ? (untilDep === null ? '' : `הרכבת תעצור כאן בעוד ${untilDep} דק׳`)
    : phase === 'far' ? (liveOn && comingIn === null ? `הרכבת במרחק ${Math.round(-liveShift! / 50) * 50} מ׳ · ${nCars}` : `הרכבת תיכנס לתחנה בעוד ${comingIn! >= 120 ? `${Math.round(comingIn! / 60)} דק׳` : `${comingIn} שנ׳`} · ${nCars}`)
    : phase === 'coming' ? `🚆 הרכבת נכנסת לתחנה עכשיו · ${nCars}`
    : phase === 'stopped' ? `הרכבת עומדת ברציף · ${nCars} · לעלות!`
    : 'הרכבת יצאה מהתחנה';
  const statusFull = status && liveOn ? `📡 ${status} · מיקום חי` : status;
  const carLen = CAR_LEN / mpp;

  return (
    <View style={st.card}>
      <View style={st.between}>
        <View style={{ flex: 1 }}>
          <Text style={st.h3} numberOfLines={1}>{`התחנה מלמעלה · ${short(from)}`}</Text>
          {!!statusFull && <Text style={[st.hint, here && { color: C.coral, fontFamily: F.b }]}>{statusFull}</Text>}
        </View>
        <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: C.tealSoft, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="earth" size={20} color={C.teal} />
        </View>
      </View>

      <View onLayout={e => setW(e.nativeEvent.layout.width)} style={{ height: H, marginTop: 12, borderRadius: 16, overflow: 'hidden', backgroundColor: '#1d2b2a', direction: 'ltr' } as any}>
        <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, width: w, height: H, transform: tilt ? [{ perspective: 650 }, { rotateX: '48deg' }, { scale: 1.25 }] : [] } as any}>
        {w > 0 && bad < 4 && tiles.map(t => <Image key={`${SAT.mt ? 1 : 0}${TZ}/${t.x}/${t.y}`} source={{ uri: SAT.url(TZ, t.x, t.y) }} onError={() => setBad(b => { if (b + 1 >= 4 && SAT.fail()) return 0; return b + 1; })} style={{ position: 'absolute', left: t.l, top: t.t, width: TS, height: TS }} />)}
        {/* הרציף */}
        {/* הרציפים בצורה האמיתית שלהם (OpenStreetMap) */}
        {w > 0 && plats.map((wy, wi) => wy.slice(1).map((b, i) => {
          const a = wy[i], [x1, y1] = px(a.lat, a.lon), [x2, y2] = px(b.lat, b.lon), L2 = Math.hypot(x2 - x1, y2 - y1), T = Math.max(5, 4 / mpp);
          if (Math.max(x1, x2) < -20 || Math.min(x1, x2) > w + 20 || Math.max(y1, y2) < -60 || Math.min(y1, y2) > H + 20) return null;
          return <View key={`pl${wi}-${i}`} style={{ position: 'absolute', left: (x1 + x2) / 2 - (L2 + T) / 2, top: (y1 + y2) / 2 - T / 2, width: L2 + T, height: T, borderRadius: T / 2, backgroundColor: 'rgba(255,255,255,.30)', transform: [{ rotate: `${Math.atan2(y2 - y1, x2 - x1)}rad` }] }} />;
        }))}
        {/* שאר המסילות בתחנה – דקות */}
        {w > 0 && rails.map((wy, wi) => wy.slice(1).map((b, i) => {
          const a = wy[i], [x1, y1] = px(a.lat, a.lon), [x2, y2] = px(b.lat, b.lon), L2 = Math.hypot(x2 - x1, y2 - y1);
          if (Math.max(x1, x2) < -20 || Math.min(x1, x2) > w + 20 || Math.max(y1, y2) < -60 || Math.min(y1, y2) > H + 20) return null;
          return <View key={`rl${wi}-${i}`} style={{ position: 'absolute', left: (x1 + x2) / 2 - L2 / 2, top: (y1 + y2) / 2 - 1, width: L2, height: 2, backgroundColor: 'rgba(210,214,218,.45)', transform: [{ rotate: `${Math.atan2(y2 - y1, x2 - x1)}rad` }] }} />;
        }))}
        {/* המסילה – פסים כהים לאורך הקו שעליו הרכבת נוסעת */}
        {w > 0 && Array.from({ length: 18 }, (_, i) => front - 600 + i * 50).map(o => {
          const a0 = geo.at(o), a1 = geo.at(o + 50), [x1, y1] = px(a0.lat, a0.lon), [x2, y2] = px(a1.lat, a1.lon);
          const L3 = Math.hypot(x2 - x1, y2 - y1) + 1, g = Math.max(3, Math.min(7, 1.5 / mpp)), an = (Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI;
          return (
            <View key={`r${o}`} pointerEvents="none" style={{ position: 'absolute', left: (x1 + x2) / 2 - L3 / 2, top: (y1 + y2) / 2 - g / 2 - 1.2, width: L3, height: g + 2.4, transform: [{ rotate: `${an}deg` }] }}>
              <View style={{ position: 'absolute', left: 0, right: 0, top: 0, height: 1.2, backgroundColor: 'rgba(200,205,210,.8)' }} />
              <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 1.2, backgroundColor: 'rgba(200,205,210,.8)' }} />
              <View style={{ position: 'absolute', left: 0, right: 0, top: 1.2, bottom: 1.2, backgroundColor: 'rgba(60,52,45,.45)' }} />
            </View>
          );
        })}
        {/* איפה הקרונות יעצרו (סימון שקוף) – והרכבת עצמה, שנכנסת, בולמת ועוצרת בדיוק שם */}
        {w > 0 && [0, 1].map(layer => {
          if (layer === 1 && shift === null) return null;
          const sh = layer === 1 ? shift! : 0, ghost = layer === 0 && shift !== null && shift !== 0;
          if (layer === 0 && shift === 0) return null;
          const hgt = Math.max(9, Math.min(18, 3.2 / mpp));
          return Array.from({ length: cars }, (_, i) => i + 1).map(n => {
            // שני קצות הקרון על הפסים – כך הוא מסתובב יחד עם העיקול
            const pa = geo.at(front + sh - (n - 1) * CAR_LEN), pb = geo.at(front + sh - n * CAR_LEN);
            const [xa, ya] = px(pa.lat, pa.lon), [xb, yb] = px(pb.lat, pb.lon), x = (xa + xb) / 2, y = (ya + yb) / 2;
            if (x < -carLen || x > w + carLen || y < -carLen || y > H + carLen) return null;
            const hot = !ghost && (facingList.includes(n));
            const a2 = (Math.atan2(ya - yb, xa - xb) * 180) / Math.PI;
            return <CarTop key={`${layer}-${n}`} x={x} y={y} len={Math.hypot(xa - xb, ya - yb)} h={hgt} ang={a2} n={n} head={n === 1} dir={-1} ghost={ghost}
              mine={n === myCar} hot={hot || (ghost && facingList.includes(n))} hot2={C.coral} />;
          });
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
        </View>
        {/* שמיים מעל האופק בתלת-ממד */}
        {tilt && w > 0 && <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 0, height: 34, backgroundColor: 'rgba(170,200,225,.35)' }} />}
        {w > 0 && framed && <View style={{ position: 'absolute', left: 12, right: 12, bottom: 26, backgroundColor: 'rgba(12,31,34,.88)', borderRadius: 12, padding: 10 }}><Text style={{ fontFamily: F.m, fontSize: 13, color: '#fff', textAlign: 'center' }}>כאן בתוך Claude התמונה והמיקום חסומים. פתחו את בקרון בספארי מהקישור הרגיל כדי לראות את הלוויין ואת עצמכם</Text></View>}
        {w > 0 && !framed && bad >= 4 && <Text style={[st.hint, { color: '#fff', textAlign: 'center', marginTop: H / 2 - 20 }]}>תמונת הלוויין לא נטענה</Text>}
        {/* תווית: כמה קרונות */}
        {w > 0 && (
          <View pointerEvents="none" style={{ position: 'absolute', left: 8, top: 8, flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: 'rgba(12,31,34,.85)', borderRadius: 10, paddingVertical: 4, paddingHorizontal: 8 }}>
            <Ionicons name="train" size={12} color="#fff" />
            <Text style={{ fontFamily: F.b, fontSize: 12, color: '#fff' }}>{phase === 'coming' ? `נכנסת · ${nCars}` : nCars}</Text>
          </View>
        )}
        {/* מעבר בין מבט מלמעלה לתלת-ממד */}
        {w > 0 && (
          <Pressable onPress={() => { tap(); setTilt(t => { const v = !t; try { localStorage.setItem('karon-3d', v ? '1' : '0'); } catch {} return v; }); }} accessibilityLabel={tilt ? 'מבט מלמעלה' : 'תלת-ממד'}
            style={{ position: 'absolute', right: 8, top: 8, backgroundColor: 'rgba(12,31,34,.85)', borderRadius: 10, paddingVertical: 4, paddingHorizontal: 9 }}>
            <Text style={{ fontFamily: F.b, fontSize: 12, color: '#fff' }}>{tilt ? '2D' : '3D'}</Text>
          </Pressable>
        )}
        <Text style={{ position: 'absolute', right: 6, bottom: 4, fontSize: 9, color: 'rgba(255,255,255,.8)', fontFamily: F.r }}>{SAT.credit}</Text>
      </View>

      {/* כיוונון ידני על תמונת הלוויין */}
      {w > 0 && !framed && (adj ? (
        <View style={{ marginTop: 10, padding: 10, borderRadius: 16, backgroundColor: C.tealSoft, gap: 8 }}>
          <Text style={[st.hint, { fontFamily: F.m, color: C.deep }]}>הזיזו את הרכבת עד שהיא יושבת בדיוק על הפסים בתמונה, ושקרון 1 במקום שבו הוא באמת עוצר</Text>
          <View style={{ flexDirection: 'row', gap: 6, justifyContent: 'center', flexWrap: 'wrap' }}>
            {([[-10, '−10 מ׳'], [-2, '−2 מ׳'], [2, '+2 מ׳'], [10, '+10 מ׳']] as [number, string][]).map(([d, l]) => (
              <Pressable key={d} onPress={() => { tap(); setDelta(x => x + d); }} style={{ paddingVertical: 8, paddingHorizontal: 12, borderRadius: 12, backgroundColor: '#fff' }}>
                <Text style={{ fontFamily: F.b, fontSize: 14, color: C.deep }}>{l}</Text>
              </Pressable>
            ))}
          </View>
          <Text style={[st.hint, { textAlign: 'center', fontSize: 12 }]}>{`+ = קדימה בכיוון הנסיעה · הוזז ${delta > 0 ? '+' : ''}${delta} מ׳`}</Text>
          <View style={{ flexDirection: 'row', gap: 8, justifyContent: 'center', flexWrap: 'wrap' }}>
            {(geo as any).tracks > 1 && (
              <Pressable onPress={() => { tap(); const v = trackPick + 1; setTrackPick(v); try { localStorage.setItem('karon-trkpick:' + akey, String(v % (geo as any).tracks)); } catch {} }} style={{ paddingVertical: 9, paddingHorizontal: 14, borderRadius: 12, backgroundColor: '#fff' }}>
                <Text style={{ fontFamily: F.m, fontSize: 14, color: C.deep }}>{`מסילה אחרת (${(trackPick % (geo as any).tracks) + 1}/${(geo as any).tracks})`}</Text>
              </Pressable>
            )}
            <Pressable onPress={async () => { tap(); const f = Math.round(front); try { localStorage.setItem('karon-man:' + akey, String(f)); } catch {} setManual(f); setDelta(0); setAdj(false); await saveAnchor(from, next, f, 3); setRev(x => x + 1); setMapMsg('נשמר. תודה – זה עוזר לכל מי שמחכה בתחנה הזו'); }}
              style={{ paddingVertical: 9, paddingHorizontal: 16, borderRadius: 12, backgroundColor: C.teal }}>
              <Text style={{ fontFamily: F.b, fontSize: 14, color: '#fff' }}>שמירה</Text>
            </Pressable>
            <Pressable onPress={() => { tap(); setDelta(0); setAdj(false); }} style={{ paddingVertical: 9, paddingHorizontal: 14, borderRadius: 12 }}>
              <Text style={{ fontFamily: F.m, fontSize: 14, color: C.mut }}>ביטול</Text>
            </Pressable>
          </View>
        </View>
      ) : (
        <Pressable hitSlop={8} onPress={() => { tap(); setAdj(true); setDelta(0); }} style={{ marginTop: 8 }}>
          <Text style={[st.hint, { color: C.teal, fontFamily: F.m }]}>הרכבת לא יושבת נכון על התמונה? לכוון</Text>
        </Pressable>
      ))}
      {!adj && mapMsg.startsWith('נשמר. תודה') && (
        <Text style={[st.hint, { color: C.green, fontFamily: F.m, marginTop: 4 }]}>{mapMsg}</Text>
      )}
      {/* הרכבת נכנסת/עומדת ועוד לא ספרו היום: סופרים את הקרונות – לחיצה אחת */}
      {askCount && onCount && (phase === 'coming' || phase === 'stopped') && (
        <View style={{ marginTop: 10, padding: 10, borderRadius: 12, backgroundColor: C.tealSoft }}>
          <Text style={[st.hint, { fontFamily: F.m, color: C.deep }]}>רואים את הרכבת? כמה קרונות יש בה?</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
            {[2, 3, 4, 5, 6, 7, 8, 9, 10].map(n => (
              <Pressable key={n} accessibilityLabel={`${n} קרונות`} onPress={() => { tap(); onCount(n); }}
                style={{ minWidth: 34, paddingVertical: 7, paddingHorizontal: 8, borderRadius: 10, alignItems: 'center', backgroundColor: '#fff' }}>
                <Text style={{ fontFamily: F.b, fontSize: 14, color: C.deep }}>{String(n)}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      )}
      {facingList.length > 0 && (
        <View style={[st.rowC, { gap: 10, marginTop: 12 }]}>
          <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: '#2584ff', borderWidth: 2, borderColor: '#fff' }} />
          <View style={{ flex: 1 }}>
            <Text style={[st.body, st.bold]}>{facing ? (sure ? `אתם עומדים מול קרון ${facing}` : `נראה שאתם עומדים מול קרון ${facing}`) : `אתם בין קרון ${facingList[0]} לקרון ${facingList[1]}`}</Text>
            <Text style={[st.hint, { fontSize: 12 }]}>{`דיוק המיקום: ±${Math.round(me!.acc)} מ׳`}</Text>
          </View>
        </View>
      )}
      <Text style={[st.hint, { marginTop: 6 }]}>
        {!gps ? 'הפעילו מיקום כדי לראות איפה אתם עומדים ומול איזה קרון'
          : !near ? 'כשתגיעו לרציף, תופיע כאן הנקודה הכחולה שלכם מול הקרונות'
          : !inTrain ? 'אתם עומדים רחוק מהמקום שבו הרכבת עוצרת. התקרבו לקרונות שבציור'
          : src === 'learned' ? 'מקום העצירה לפי נוסעים קודמים. כשהרכבת תצא, נזהה לבד באיזה קרון אתם'
          : src === 'platform' ? 'מקום העצירה לפי מפת הרציף: הקטר עוצר ליד קצה הרציף בכיוון הנסיעה. כל נסיעה משפרת את הדיוק'
          : 'עוד אין מספיק נסיעות מהתחנה הזו, אז מקום העצירה משוער. כל נסיעה משפרת את הדיוק'}
      </Text>
      {!gps && onGps && <Text onPress={onGps} style={[st.hint, { marginTop: 8, color: C.teal, fontFamily: F.m }]}>הפעלת מיקום</Text>}
      {near && !framed && (
        <View style={{ marginTop: 12, borderTopWidth: 1, borderTopColor: C.line, paddingTop: 10 }}>
          <Pressable onPress={() => { tap(); setMapOpen(!mapOpen); }} style={[st.rowC, { gap: 8 }]} accessibilityRole="button">
            <Ionicons name="flag" size={18} color={C.teal} />
            <Text style={[st.body, st.bold, { flex: 1, color: C.teal }]}>מיפוי התחנה – לדיוק מקסימלי</Text>
            <Ionicons name={mapOpen ? 'chevron-up' : 'chevron-down'} size={18} color={C.mut} />
          </Pressable>
          {mapOpen && (
            <View style={{ marginTop: 8, gap: 8 }}>
              <Text style={st.hint}>כשהרכבת עומדת בתחנה: עמדו ליד קרון 1 (הראשון אחרי הקטר, בכיוון הנסיעה) ולחצו. פעם אחת לכל תחנה וכיוון – ומאז הזיהוי כאן מדויק</Text>
              <Pressable onPress={() => mapHere('first')} style={({ pressed }) => [st.rowC, { gap: 10, padding: 12, borderRadius: 14, backgroundColor: C.teal }, pressed && { opacity: .85 }]}>
                <Ionicons name="locate" size={20} color="#fff" />
                <Text style={[st.body, st.bold, { color: '#fff', flex: 1 }]}>אני עומד/ת ליד קרון 1</Text>
              </Pressable>
              <Pressable onPress={() => mapHere('last')} style={({ pressed }) => [st.rowC, { gap: 10, padding: 12, borderRadius: 14, backgroundColor: C.tealSoft }, pressed && { opacity: .85 }]}>
                <Ionicons name="resize" size={20} color={C.teal} />
                <Text style={[st.body, st.bold, { color: C.teal, flex: 1 }]}>אני עומד/ת ליד הקרון האחרון</Text>
              </Pressable>
              <Text style={[st.hint, { fontSize: 12 }]}>הקרון האחרון מלמד כמה קרונות יש ברכבת הזו</Text>
              {!!mapMsg && <Text style={[st.body, { color: C.teal, fontFamily: F.m }]}>{mapMsg}</Text>}
            </View>
          )}
        </View>
      )}
      <Text style={[st.hint, { marginTop: 6, fontSize: 11 }]}>תמונת הלוויין אינה חיה (צולמה לפני חודשים). הרכבת והנקודה שלכם מצוירות עליה בזמן אמת</Text>
    </View>
  );
}
