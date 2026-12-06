// איפה הרכבת עומדת ברציף של תחנה: נקודת התחנה, הכיוון, והקצה הקדמי של קרון 1 (מטרים מנקודת התחנה לכיוון התחנה הבאה).
// לפי: מיפוי/נוסעים קודמים → קצה הרציף מ-OpenStreetMap → ניחוש (הרכבת באמצע התחנה).
import { useEffect, useMemo, useState } from 'react';
import { CAR_LEN, Point, learnedPoints } from './gps';
import { stationCoord } from './timetable';
import { usePlatforms } from './platforms';

type Pt = { lat: number; lon: number };

export function useStopLayout(from: string, next: string, cars: number, seg?: Pt[] | null) {
  const [pts, setPts] = useState<Point[]>([]);
  useEffect(() => { let on = true; if (from && next) learnedPoints(from, next).then(p => on && setPts(p)); return () => { on = false; }; }, [from, next]);
  const plats = usePlatforms(from);
  return useMemo(() => {
    const A = stationCoord(from), B = stationCoord(next);
    if (!A || !B || from === next) return null;
    const k = Math.cos((A[0] * Math.PI) / 180) * 111320;
    let ux = (B[1] - A[1]) * k, uy = (B[0] - A[0]) * 110540; const n = Math.hypot(ux, uy); ux /= n; uy /= n;
    let o = { lat: A[0], lon: A[1] };
    if (seg?.length) {
      let best = Infinity;
      for (const p of seg) { const dx = (p.lon - A[1]) * k, dy = (p.lat - A[0]) * 110540; const d = Math.hypot(dx, dy); if (d < best && d < 250) { best = d; const al = dx * ux + dy * uy; o = { lat: p.lat - (uy * al) / 110540, lon: p.lon - (ux * al) / k }; } }
    }
    const at = (d: number): Pt => ({ lat: o.lat + (uy * d) / 110540, lon: o.lon + (ux * d) / k });
    const len = cars * CAR_LEN;
    let front = len / 2, src: 'learned' | 'platform' | 'guess' = 'guess';
    if (pts.length >= 2) { const f = pts.map(p => p.offset + (p.car - 0.5) * CAR_LEN).sort((a, b) => a - b); front = f[f.length >> 1]; src = 'learned'; }
    else {
      const list = plats.map(w => w.map(p => { const dx = (p.lon - A[1]) * k, dy = (p.lat - A[0]) * 110540; return dx * ux + dy * uy; }))
        .map(as => ({ min: Math.min(...as), max: Math.max(...as) })).filter(x => x.max - x.min > 60 && x.max - x.min < 600 && x.min < 250 && x.max > -250)
        .sort((a, b) => (b.max - b.min) - (a.max - a.min));
      if (list[0]) { front = list[0].max - list[0].min > len + 10 ? list[0].max - 8 : list[0].max; src = 'platform'; }
    }
    return { at, front, src, car: (c: number) => [at(front - (c - 1) * CAR_LEN), at(front - c * CAR_LEN)] as [Pt, Pt] };
  }, [from, next, cars, seg, pts, plats]);
}
