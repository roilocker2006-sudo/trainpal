// זיהוי עלייה לרכבת לפי GPS, והצעת מספר קרון.
// הרעיון: כשהרכבת עומדת בתחנה, הקרונות לא זזים. ממוצע המיקום שלכם בדקה שלפני שהרכבת יצאה
// אומר באיזו נקודה לאורך הרציף עליתם. מכל אישור של משתמש ("אני בקרון 4") האפליקציה לומדת
// איפה כל קרון עוצר בתחנה הזו – וההצעות הולכות ומשתפרות.
// פרטיות: לא שומרים קואורדינטות – רק מרחק במטרים מהתחנה לאורך המסילה, בלי שם.
import { useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { stationCoord } from './timetable';
import { supabase } from './useGroup';

export const CAR_LEN = 25.5; // מטרים, בערך – קרון נוסעים כולל מצמד

type Sample = { t: number; lat: number; lon: number; acc: number };

/** בקשת הרשאת מיקום. מחזיר אם אושר. */
export async function askLocation(): Promise<boolean> {
  if (Platform.OS === 'web') {
    const geo = typeof navigator !== 'undefined' ? navigator.geolocation : undefined;
    if (!geo) return false;
    return new Promise(res => geo.getCurrentPosition(() => res(true), e => res(e.code !== 1), { timeout: 15000 }));
  }
  try {
    const L = await import('expo-location');
    const { status } = await L.requestForegroundPermissionsAsync();
    return status === 'granted';
  } catch { return false; }
}

/** המיקום שלי בזמן אמת (רק אם אישרו מיקום) – למפה */
export function useMyPos(enabled: boolean) {
  const [p, setP] = useState<Sample | null>(null);
  useEffect(() => { if (!enabled) { setP(null); return; } return watch(setP); }, [enabled]);
  return p;
}

function watch(onSample: (s: Sample) => void): () => void {
  if (Platform.OS === 'web') {
    const geo = typeof navigator !== 'undefined' ? navigator.geolocation : undefined;
    if (!geo) return () => {};
    const id = geo.watchPosition(p => onSample({ t: Date.now(), lat: p.coords.latitude, lon: p.coords.longitude, acc: p.coords.accuracy || 50 }), () => {}, { enableHighAccuracy: true, maximumAge: 0 });
    return () => geo.clearWatch(id);
  }
  let sub: { remove: () => void } | null = null, dead = false;
  import('expo-location').then(L => L.watchPositionAsync({ accuracy: L.Accuracy.BestForNavigation, timeInterval: 2000, distanceInterval: 0 },
    p => onSample({ t: Date.now(), lat: p.coords.latitude, lon: p.coords.longitude, acc: p.coords.accuracy ?? 50 })))
    .then(s => { if (dead) s.remove(); else sub = s; }, () => {});
  return () => { dead = true; sub?.remove(); };
}

// מטרים במישור מקומי סביב נקודה
const xy = (lat: number, lon: number, lat0: number, lon0: number) => [(lon - lon0) * Math.cos(lat0 * Math.PI / 180) * 111320, (lat - lat0) * 110540];
const dist = (a: Sample, b: Sample) => { const [x, y] = xy(b.lat, b.lon, a.lat, a.lon); return Math.hypot(x, y); };

/** מרחק לאורך המסילה מהתחנה (חיובי = בכיוון הנסיעה) */
export function alongTrack(lat: number, lon: number, from: string, next: string): number | null {
  const A = stationCoord(from), B = stationCoord(next);
  if (!A || !B) return null;
  const [bx, by] = xy(B[0], B[1], A[0], A[1]);
  const n = Math.hypot(bx, by); if (n < 1) return null;
  const [px, py] = xy(lat, lon, A[0], A[1]);
  return (px * bx + py * by) / n;
}

export type Departure = { offset: number; acc: number; at: number };

/**
 * מאזין למיקום בזמן שמחכים לרכבת. כשהיא מתחילה לנסוע – מחשב איפה עמדתם לאורך הרציף.
 * נדלק רק כשהמשתמש אישר מיקום, ורק סביב שעת היציאה.
 */
export function useDeparture(opts: { enabled: boolean; from: string; next: string; key: string; onDepart: (d: Departure) => void }) {
  const { enabled, from, next, key } = opts;
  const cb = useRef(opts.onDepart); cb.current = opts.onDepart;
  useEffect(() => {
    if (!enabled) return;
    const A = stationCoord(from);
    if (!A) return;
    const buf: Sample[] = [];
    let fired = false;
    const stop = watch(s => {
      if (fired) return;
      buf.push(s);
      while (buf.length && s.t - buf[0].t > 5 * 60000) buf.shift();
      // עומדים: המדידות מהשתי דקות האחרונות שמתקבצות סביב נקודה אחת (GPS קופץ כמה מטרים גם בעמידה)
      const prevs = buf.filter(x => x !== s && s.t - x.t < 120000);
      if (prevs.length < 3) return;
      let core = prevs;
      for (let k = 0; k < 3; k++) {
        const m: Sample = { t: 0, acc: 0, lat: median(core.map(x => x.lat)), lon: median(core.map(x => x.lon)) };
        core = prevs.filter(x => dist(m, x) < 25 + Math.min(x.acc, 25));
        if (core.length < 3) return;
      }
      const w = core.map(x => 1 / Math.max(9, x.acc * x.acc));
      const W = w.reduce((a, b) => a + b, 0);
      const c: Sample = { t: 0, acc: 0, lat: core.reduce((a, x, i) => a + x.lat * w[i], 0) / W, lon: core.reduce((a, x, i) => a + x.lon * w[i], 0) / W };
      // ליד התחנה?
      const [sx, sy] = xy(c.lat, c.lon, A[0], A[1]);
      if (Math.hypot(sx, sy) > 600) return;
      // התחלנו לנסוע: התרחקנו מנקודת העמידה במהירות של רכבת
      const last = prevs[prevs.length - 1];
      const speed = dist(last, s) / Math.max(1, (s.t - last.t) / 1000);
      // עמדו לפחות 45 שניות במקום אחד (לא רמזור או פקק)
      const span = Math.max(...core.map(x => x.t)) - Math.min(...core.map(x => x.t));
      if (span < 45000) return;
      if (dist(c, s) > 80 && speed > 6) {
        const off = alongTrack(c.lat, c.lon, from, next);
        const now = alongTrack(s.lat, s.lon, from, next);
        if (off == null || now == null) return;
        // זזים לאורך המסילה לכיוון התחנה הבאה – לא ברכב על כביש צדדי
        if (now - off < 0.7 * dist(c, s)) return;
        fired = true;
        const acc = Math.max(3, Math.sqrt(1 / W) * 2); // דיוק משוער של הממוצע (שגיאות GPS תלויות זו בזו, אז לא מחלקים בשורש מלא)
        cb.current({ offset: off, acc, at: Date.now() });
      }
    });
    return stop;
  }, [enabled, from, next, key]);
}

// ---------- למידה: איפה כל קרון עוצר בכל תחנה ----------
export type Point = { offset: number; car: number };
const LKEY = 'karon-stops';
const pkey = (from: string, next: string) => `${from}>${next}`;

async function localPoints(from: string, next: string): Promise<Point[]> {
  try { const all = JSON.parse((await AsyncStorage.getItem(LKEY)) || '{}'); return all[pkey(from, next)] || []; } catch { return []; }
}

export async function learnedPoints(from: string, next: string): Promise<Point[]> {
  const local = await localPoints(from, next);
  if (!supabase) return local;
  try {
    const { data } = await supabase.from('stop_points').select('offset_m, car').eq('station', from).eq('next_station', next).order('created_at', { ascending: false }).limit(60);
    return [...local, ...((data as { offset_m: number; car: number }[] | null) ?? []).map(r => ({ offset: r.offset_m, car: r.car }))];
  } catch { return local; }
}

/** שומר אישור של משתמש – בלי שם ובלי קואורדינטות */
export async function savePoint(from: string, next: string, p: Point, acc: number) {
  if (!(p.car >= 1 && p.car <= 16) || acc > 30) return; // מדידה לא מדויקת – לא לומדים ממנה
  try {
    const all = JSON.parse((await AsyncStorage.getItem(LKEY)) || '{}');
    all[pkey(from, next)] = [{ offset: Math.round(p.offset), car: p.car }, ...(all[pkey(from, next)] || [])].slice(0, 30);
    await AsyncStorage.setItem(LKEY, JSON.stringify(all));
  } catch {}
  supabase?.from('stop_points').insert({ station: from, next_station: next, offset_m: Math.round(p.offset), car: p.car }).then(() => {}, () => {});
}

const median = (a: number[]) => { const b = [...a].sort((x, y) => x - y); const m = b.length >> 1; return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2; };

/**
 * הצעה לקרון לפי המיקום. מחזיר עד שני קרונות (הכי סביר ראשון) ורמת ביטחון.
 * בלי נתונים מהתחנה – אין הצעה (לא מנחשים).
 */
export function suggestCar(points: Point[], offset: number, acc: number): { cars: number[]; sure: boolean } | null {
  if (!points.length) return null;
  const fronts = points.map(p => p.offset + (p.car - 0.5) * CAR_LEN); // איפה עוצר הקצה הקדמי של קרון 1
  const F = median(fronts);
  const spread = median(fronts.map(f => Math.abs(f - F)));
  const real = (F - offset) / CAR_LEN + 0.5;
  const best = Math.max(1, Math.round(real));
  const other = Math.max(1, real >= best ? best + 1 : best - 1);
  const sure = points.length >= 5 && spread < CAR_LEN * 0.35 && acc < 12 && Math.abs(real - best) < 0.3;
  return { cars: sure || other === best ? [best] : [best, other], sure };
}

/** איפה עוצר קרון מסוים בתחנה (מטרים מנקודת התחנה, חיובי = בכיוון הנסיעה) – לפי מה שנלמד */
export function carStop(points: Point[], car: number): { front: number; at: number; n: number } | null {
  if (points.length < 2) return null;
  const front = median(points.map(p => p.offset + (p.car - 0.5) * CAR_LEN));
  return { front, at: front - (car - 0.5) * CAR_LEN, n: points.length };
}
