// מפת ממתינים על הרציף: מי שמחכה לרכבת שולח (פעם בדקה, רק כשהוא ליד התחנה ועם GPS טוב)
// כמה מטרים הוא מנקודת התחנה לאורך המסילה – בלי שם, בלי קואורדינטות, עם מספר אקראי לנסיעה הזו בלבד.
// כולם רואים איפה עומדים הממתינים, ולפי מקומות העצירה שנלמדו – מול איזה קרון. שם הקרונות יתמלאו.
import { testHost } from './live';
import { useEffect, useRef, useState } from 'react';
import { supabase } from './useGroup';
import { CAR_LEN, MyPos, Point, alongTrack, carStop, learnedPoints } from './gps';
import { stationCoord } from './timetable';

export type Wait = { off: number; n: number };
export type Platform = { waits: Wait[]; total: number; myOff: number | null; perCar: Record<number, number> | null };

const near = (p: MyPos, st: string) => {
  const A = stationCoord(st); if (!A) return false;
  const dy = (p.lat - A[0]) * 111320, dx = (p.lon - A[1]) * 111320 * Math.cos(A[0] * Math.PI / 180);
  return Math.hypot(dx, dy) < 450;
};

// הדגמה: רוב הממתינים באמצע הרציף, מעט בקצוות
const DEMO_WAITS: Wait[] = [{ off: 60, n: 1 }, { off: 30, n: 3 }, { off: 10, n: 6 }, { off: -10, n: 7 }, { off: -30, n: 4 }, { off: -60, n: 2 }, { off: -90, n: 1 }];

export function usePlatform(o: { on: boolean; train?: string; from: string; next?: string; me: MyPos | null; demo: boolean; cars: number }): Platform {
  const { on, train, from, next, me, demo, cars } = o;
  const [waits, setWaits] = useState<Wait[]>([]);
  const [pts, setPts] = useState<Point[]>([]);
  const tok = useRef({ k: '', t: '' });
  const sentAt = useRef(0);
  const myOff = me && !me.stale && me.acc <= 35 && next && near(me, from) ? alongTrack(me.lat, me.lon, from, next) : null;

  // מקומות העצירה של הקרונות בתחנה הזו (מה שהאפליקציה למדה)
  useEffect(() => { if (on && next) learnedPoints(from, next).then(setPts).catch(() => {}); }, [on, from, next]);

  // לשלוח את המקום שלי (פעם בדקה לכל היותר)
  useEffect(() => {
    if (!on || demo || !supabase || !train || myOff === null || Math.abs(myOff) > 400) return;
    if (Date.now() - sentAt.current < 55000) return;
    sentAt.current = Date.now();
    if (tok.current.k !== train) tok.current = { k: train, t: Math.random().toString(36).slice(2, 12) };
    if (!testHost) supabase.from('platform_waits').insert({ train, stn: from, off: Math.round(myOff / 5) * 5, tok: tok.current.t }).then(() => {}, () => {});
  }, [on, demo, train, from, myOff === null ? null : Math.round(myOff / 5)]);

  // לקרוא את כל הממתינים (כל 30 שניות)
  useEffect(() => {
    setWaits([]);
    if (!on || !train) return;
    if (demo) { setWaits(DEMO_WAITS); return; }
    if (!supabase) return;
    let live = true;
    const load = async () => {
      try {
        const { data, error } = await supabase!.rpc('platform_crowd', { p_train: train, p_stn: from });
        if (!error && live) setWaits(((data as { off: number; n: number }[]) ?? []).map(r => ({ off: +r.off, n: +r.n })));
      } catch {}
    };
    load(); const t = setInterval(load, 30000);
    return () => { live = false; clearInterval(t); };
  }, [on, train, from, demo]);

  const total = waits.reduce((a, w) => a + w.n, 0);
  // מול איזה קרון עומד כל ממתין (רק אם כבר יודעים איפה הקרונות עוצרים בתחנה הזו)
  let perCar: Record<number, number> | null = null;
  const ref = demo ? [{ offset: -35, car: 3 }, { offset: -38, car: 3 }] : pts;
  if (ref.length >= 2 && cars >= 2) {
    perCar = {};
    for (let c = 1; c <= cars; c++) perCar[c] = 0;
    for (const w of waits) {
      const st = carStop(ref, 1); if (!st) break;
      const c = Math.floor((st.front - w.off) / CAR_LEN) + 1;
      if (c >= 1 && c <= cars) perCar[c] += w.n;
    }
  }
  return { waits, total, myOff, perCar };
}
