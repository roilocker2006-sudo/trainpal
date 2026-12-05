// המסילה האמיתית על המפה: הטלפון מוריד פעם אחת את קווי המסילה מ-OpenStreetMap (Overpass),
// מוצא את הדרך הקצרה על המסילה בין כל שתי עצירות, ושומר במכשיר. אם משהו נכשל – נשארים עם הקו דרך התחנות.
import { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { stationCoord } from './timetable';
import { framed } from './live';

type Pt = { lat: number; lon: number };
const KEY = 'karon-trk:';
const API = 'https://overpass-api.de/api/interpreter';
const web = Platform.OS === 'web' && typeof window !== 'undefined';

const m = (a: Pt, b: Pt) => Math.hypot((a.lat - b.lat) * 110540, (a.lon - b.lon) * 111320 * Math.cos((a.lat * Math.PI) / 180));

function cached(a: string, b: string): Pt[] | null {
  try {
    const v = localStorage.getItem(KEY + a + '|' + b) ?? localStorage.getItem(KEY + b + '|' + a);
    if (!v) return null;
    const flat = JSON.parse(v) as number[]; const pts: Pt[] = [];
    for (let i = 0; i + 1 < flat.length; i += 2) pts.push({ lat: flat[i], lon: flat[i + 1] });
    const ca = stationCoord(a);
    // נשמר בכיוון ההפוך? הופכים
    return ca && pts.length && m(pts[0], { lat: ca[0], lon: ca[1] }) > m(pts[pts.length - 1], { lat: ca[0], lon: ca[1] }) ? pts.reverse() : pts;
  } catch { return null; }
}
function save(a: string, b: string, pts: Pt[]) {
  try { localStorage.setItem(KEY + a + '|' + b, JSON.stringify(pts.flatMap(p => [+p.lat.toFixed(5), +p.lon.toFixed(5)]))); } catch {}
}

/** פישוט קו (דאגלס-פויקר) – פחות נקודות, אותה צורה */
function simplify(pts: Pt[], tol = 8): Pt[] {
  if (pts.length < 3) return pts;
  const keep = new Array(pts.length).fill(false); keep[0] = keep[pts.length - 1] = true;
  const stack: [number, number][] = [[0, pts.length - 1]];
  while (stack.length) {
    const [s, e] = stack.pop()!; let best = -1, bi = -1;
    const A = pts[s], B = pts[e], kx = Math.cos((A.lat * Math.PI) / 180);
    const bx = (B.lon - A.lon) * kx * 111320, by = (B.lat - A.lat) * 110540, L = Math.hypot(bx, by) || 1e-9;
    for (let i = s + 1; i < e; i++) {
      const px = (pts[i].lon - A.lon) * kx * 111320, py = (pts[i].lat - A.lat) * 110540;
      const d = Math.abs(by * px - bx * py) / L;
      if (d > best) { best = d; bi = i; }
    }
    if (best > tol) { keep[bi] = true; stack.push([s, bi], [bi, e]); }
  }
  return pts.filter((_, i) => keep[i]);
}

type Graph = { pts: Pt[]; adj: { to: number; w: number }[][] };
/** בונה גרף מקווי המסילה (נקודות משותפות = צמתים) */
export function buildGraph(ways: { geometry?: { lat: number; lon: number }[] }[]): Graph {
  const idx = new Map<string, number>(); const pts: Pt[] = []; const adj: { to: number; w: number }[][] = [];
  const id = (p: Pt) => { const k = `${p.lat.toFixed(6)},${p.lon.toFixed(6)}`; let i = idx.get(k); if (i == null) { i = pts.length; idx.set(k, i); pts.push(p); adj.push([]); } return i; };
  for (const w of ways) {
    const g = w.geometry; if (!g || g.length < 2) continue;
    for (let k = 1; k < g.length; k++) { const a = id(g[k - 1]), b = id(g[k]); if (a === b) continue; const d = m(pts[a], pts[b]); adj[a].push({ to: b, w: d }); adj[b].push({ to: a, w: d }); }
  }
  return { pts, adj };
}
function nearest(g: Graph, p: Pt, max = 600): number {
  let best = -1, bd = max;
  g.pts.forEach((q, i) => { const d = m(p, q); if (d < bd) { bd = d; best = i; } });
  return best;
}
/** הדרך הקצרה על המסילה בין שתי נקודות (דייקסטרה) */
export function route(g: Graph, a: Pt, b: Pt): Pt[] | null {
  const s = nearest(g, a), t = nearest(g, b); if (s < 0 || t < 0) return null;
  const dist = new Float64Array(g.pts.length).fill(Infinity), prev = new Int32Array(g.pts.length).fill(-1);
  dist[s] = 0; const heap: [number, number][] = [[0, s]];
  const push = (x: [number, number]) => { heap.push(x); let i = heap.length - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => { const top = heap[0], last = heap.pop()!; if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let k = i; if (l < heap.length && heap[l][0] < heap[k][0]) k = l; if (r < heap.length && heap[r][0] < heap[k][0]) k = r; if (k === i) break; [heap[k], heap[i]] = [heap[i], heap[k]]; i = k; } } return top; };
  while (heap.length) {
    const [d, u] = pop(); if (d > dist[u]) continue; if (u === t) break;
    for (const e of g.adj[u]) { const nd = d + e.w; if (nd < dist[e.to]) { dist[e.to] = nd; prev[e.to] = u; push([nd, e.to]); } }
  }
  if (!isFinite(dist[t])) return null;
  const direct = m(a, b);
  if (dist[t] > direct * 2.2 + 2000) return null; // עיקוף מוזר – לא סומכים
  const out: Pt[] = []; for (let u = t; u >= 0; u = prev[u]) out.push(g.pts[u]);
  return simplify([a, ...out.reverse(), b]);
}

const inflight = new Set<string>();
async function fetchChunk(names: string[]): Promise<void> {
  const cs = names.map(n => stationCoord(n)).filter(Boolean) as [number, number][];
  if (cs.length < 2) return;
  const pad = 0.012;
  const S = Math.min(...cs.map(c => c[0])) - pad, N = Math.max(...cs.map(c => c[0])) + pad, W = Math.min(...cs.map(c => c[1])) - pad, E = Math.max(...cs.map(c => c[1])) + pad;
  const q = `[out:json][timeout:25];way["railway"="rail"]["service"!~"yard|siding|spur"](${S.toFixed(4)},${W.toFixed(4)},${N.toFixed(4)},${E.toFixed(4)});out geom;`;
  const r = await fetch(API, { method: 'POST', body: 'data=' + encodeURIComponent(q), headers: { 'Content-Type': 'application/x-www-form-urlencoded' } });
  if (!r.ok) return;
  const j = await r.json();
  const g = buildGraph(j.elements ?? []);
  if (g.pts.length < 2) return;
  for (let i = 0; i + 1 < names.length; i++) {
    const A = stationCoord(names[i]), B = stationCoord(names[i + 1]); if (!A || !B) continue;
    const p = route(g, { lat: A[0], lon: A[1] }, { lat: B[0], lon: B[1] });
    if (p) save(names[i], names[i + 1], p);
  }
}

/** קווי המסילה לכל קטע בין עצירות (null לקטע שאין עדיין) */
export function useTrack(stops: string[]): (Pt[] | null)[] {
  const read = () => stops.slice(1).map((b, i) => (web ? cached(stops[i], b) : null));
  const [segs, setSegs] = useState(read);
  const key = stops.join('|');
  useEffect(() => {
    setSegs(read());
    if (!web || framed || stops.length < 2 || inflight.has(key)) return;
    const missing = read().some(s => !s);
    if (!missing) return;
    let on = true; inflight.add(key);
    (async () => {
      // בחלקים של עד 5 עצירות – בקשות קטנות, ונשמר לכל זוג תחנות לשימוש חוזר
      for (let i = 0; i < stops.length - 1; i += 4) {
        const chunk = stops.slice(i, i + 5);
        if (chunk.slice(1).every((b, k) => cached(chunk[k], b))) continue;
        try { await fetchChunk(chunk); } catch {}
        if (on) setSegs(read());
      }
      inflight.delete(key);
    })();
    return () => { on = false; };
  }, [key]);
  return segs;
}
