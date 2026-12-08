// הרציפים האמיתיים של התחנה מ-OpenStreetMap: איפה הרציף מתחיל ונגמר.
// הרכבת עוצרת לאורך הרציף, ובדרך כלל הקטר מגיע עד קרוב לקצה שבכיוון הנסיעה – זו נקודת ההתחלה לפני שיש דיווחים.
import { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { stationCoord } from './timetable';
import { framed } from './live';
import { overpass } from './overpass';

export type Pt = { lat: number; lon: number };
const KEY = 'karon-plt:';
const web = Platform.OS === 'web' && typeof window !== 'undefined';
const read = (st: string): Pt[][] | null => { try { const v = localStorage.getItem(KEY + st); return v ? JSON.parse(v) : null; } catch { return null; } };

export function usePlatforms(st: string): Pt[][] {
  const [p, setP] = useState<Pt[][]>(() => (web ? read(st) ?? [] : []));
  useEffect(() => {
    const c = web ? read(st) : null;
    setP(c ?? []);
    if (!web || framed || c) return;
    const A = stationCoord(st); if (!A) return;
    let on = true;
    const a = `(around:350,${A[0].toFixed(5)},${A[1].toFixed(5)})`;
    const q = `[out:json][timeout:20];(way["railway"="platform"]${a};way["public_transport"="platform"]["train"="yes"]${a};);out geom;`;
    overpass(q)
      .then(j => {
        if (!j) return;
        const seen = new Set<number>();
        const ways: Pt[][] = (j.elements ?? []).filter((e: any) => e.geometry?.length >= 2 && !seen.has(e.id) && seen.add(e.id))
          .map((e: any) => e.geometry.map((g: any) => ({ lat: +g.lat.toFixed(6), lon: +g.lon.toFixed(6) })));
        try { localStorage.setItem(KEY + st, JSON.stringify(ways)); } catch {}
        if (on) setP(ways);
      }, () => {});
    return () => { on = false; };
  }, [st]);
  return p;
}

/** פסי המסילה האמיתיים סביב התחנה (OpenStreetMap) – כדי לצייר את הקרונות על הפסים עצמם, כולל עיקולים */
const RKEY = 'karon-rails:';
const readR = (st: string): Pt[][] | null => { try { const v = localStorage.getItem(RKEY + st); return v ? JSON.parse(v) : null; } catch { return null; } };
export function useStationRails(st: string): Pt[][] {
  const [p, setP] = useState<Pt[][]>(() => (web ? readR(st) ?? [] : []));
  useEffect(() => {
    const c = web ? readR(st) : null;
    setP(c ?? []);
    if (!web || framed || c) return;
    const A = stationCoord(st); if (!A) return;
    let on = true;
    const q = `[out:json][timeout:20];way["railway"="rail"]["service"!~"yard|spur"](around:450,${A[0].toFixed(5)},${A[1].toFixed(5)});out geom;`;
    overpass(q).then(j => {
      if (!j) return;
      const seen = new Set<number>();
      const ways: Pt[][] = (j.elements ?? []).filter((e: any) => e.geometry?.length >= 2 && !seen.has(e.id) && seen.add(e.id))
        .map((e: any) => e.geometry.map((g: any) => ({ lat: +g.lat.toFixed(6), lon: +g.lon.toFixed(6) })));
      try { localStorage.setItem(RKEY + st, JSON.stringify(ways)); } catch {}
      if (on) setP(ways);
    }, () => {});
    return () => { on = false; };
  }, [st]);
  return p;
}
