// מיקום חי של הרכבת: נוסע שנמצא עליה עם בקרון פתוח הוא "המשדר" – והממתינים ברציף רואים אותה מתקרבת באמת.
import { useEffect, useRef, useState } from 'react';
import { supabase } from './useGroup';
import { testHost } from './live';
import { MyPos } from './gps';

export type LivePos = { lat: number; lon: number; acc: number; spd: number; car: number; at: number }; // at = מתי נמדד (ms)

let lastPush = 0;
/** שולח את המיקום שלי כמיקום הרכבת (לכל היותר פעם ב-8 שניות) */
export function pushTrainPos(train: string, me: MyPos, car: number) {
  const now = Date.now();
  if (testHost || !supabase || now - lastPush < 8000 || me.acc > 80) return;
  lastPush = now;
  supabase.from('train_live').insert({
    train, lat: +me.lat.toFixed(6), lon: +me.lon.toFixed(6), acc: Math.round(me.acc),
    spd: me.speed != null && me.speed >= 0 ? Math.min(80, me.speed) : null, car: Math.max(0, Math.min(16, car | 0)),
  }).then(() => {}, () => {});
}

/** המיקום החי האחרון של רכבת (מתעדכן כל 5 שניות כשפעיל) */
export function useTrainLive(train: string | undefined, on: boolean): LivePos | null {
  const [p, setP] = useState<LivePos | null>(null);
  const key = useRef('');
  useEffect(() => {
    setP(null);
    if (!on || !train || !supabase) return;
    key.current = train;
    let stop = false;
    const go = async () => {
      try {
        const { data } = await supabase!.rpc('train_live_pos', { p_train: train });
        const r = Array.isArray(data) ? data[0] : null;
        if (stop || key.current !== train) return;
        setP(r ? { lat: r.lat, lon: r.lon, acc: r.acc, spd: r.spd ?? 0, car: r.car ?? 0, at: Date.now() - (r.age ?? 0) * 1000 } : null);
      } catch {}
    };
    go();
    const i = setInterval(go, 5000);
    return () => { stop = true; clearInterval(i); };
  }, [train, on]);
  return p;
}
