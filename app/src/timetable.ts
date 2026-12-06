// לוח הזמנים הרשמי של רכבת ישראל, מתוך המידע הפתוח של משרד התחבורה (GTFS).
// הקובץ נבנה עם scripts/build_timetable.py – להריץ מחדש כדי לעדכן.
import raw from './data/timetable.json';

type Data = {
  source: string; generated: string; validFrom: number; validTo: number;
  stations: [string, number, number][];
  services: [number, number, number][];
  trips: [string, number, number[]][];
};
// לוח זמנים: מה שבא עם האפליקציה, או גרסה חדשה יותר שהורדה ונשמרה במכשיר (מתעדכן כל שבוע)
const TT_KEY = 'karon-tt';
export const TT_URL = 'https://raw.githubusercontent.com/roilocker2006-sudo/trainpal/main/data/timetable.json';
function pickData(): Data {
  const bundled = raw as unknown as Data;
  try {
    if (typeof localStorage === 'undefined') return bundled;
    const c = localStorage.getItem(TT_KEY);
    if (!c) return bundled;
    const j = JSON.parse(c) as Data;
    if (j?.stations?.length && j.trips?.length && j.validTo > bundled.validTo) return j;
  } catch {}
  return bundled;
}
const data = pickData();

/** מוריד לוח זמנים חדש יותר אם יש (נכנס לתוקף בפתיחה הבאה). מחזיר true אם נשמר חדש */
export async function refreshTimetable(): Promise<boolean> {
  try {
    if (typeof localStorage === 'undefined' || typeof fetch === 'undefined') return false;
    const last = +(localStorage.getItem(TT_KEY + '-at') || 0);
    if (Date.now() - last < 12 * 3600 * 1000) return false; // פעם בחצי יום מספיק
    localStorage.setItem(TT_KEY + '-at', String(Date.now()));
    const r = await fetch(TT_URL, { cache: 'no-store' });
    if (!r.ok) return false;
    const j = await r.json() as Data;
    if (!(j?.stations?.length > 30 && j.trips?.length > 100 && j.validTo > data.validTo)) return false;
    localStorage.setItem(TT_KEY, JSON.stringify(j));
    return true;
  } catch { return false; }
}
/** האם לוח הזמנים כבר לא בתוקף (צריך עדכון) */
export const timetableExpired = () => ymd(new Date()) > data.validTo;

// שמות ברורים יותר לכמה תחנות (השם הרשמי נשאר בנתונים)
const ALIAS: Record<string, string> = {
  'השלום': 'תל אביב השלום',
  'חוף הכרמל': 'חיפה חוף הכרמל',
  'בת גלים': 'חיפה בת גלים',
  'חיפה מרכז': 'חיפה מרכז השמונה',
  'מרכזית המפרץ': 'חיפה מרכזית המפרץ',
  'ירושלים/יצחק נבון': 'ירושלים יצחק נבון',
  "נתב''ג": 'נמל התעופה בן גוריון',
  "רשל''צ משה דיין": 'ראשון לציון משה דיין',
  'אשדוד עד הלום- מטרופול': 'אשדוד עד הלום',
  'בית שאן - דוד לוי': 'בית שאן',
  'תל אביב מרכז': 'תל אביב סבידור מרכז',
  'תל אביב האוניברסיטה - אקספו': 'תל אביב אוניברסיטה',
};
// תחנות שהקו שלהן סגור כרגע (אין להן רכבות בלוח הזמנים). מופיעות ברשימה עם הסבר, אחרי כל השאר כדי לא לשנות מספור
const CLOSED: [string, number, number][] = [['ירושלים מלחה', 31.747801, 35.188216], ['ירושלים גן חיות', 31.744791, 35.178044]];
const ACTIVE = data.stations.map(s => ALIAS[s[0]] ?? s[0]);
const CLOSED_NOW = CLOSED.filter(c => !ACTIVE.includes(c[0]));
export const STATION_NAMES = [...ACTIVE, ...CLOSED_NOW.map(c => c[0])];
export const isClosed = (name: string) => CLOSED_NOW.some(c => c[0] === name);
export const STATIONS_SORTED = [...STATION_NAMES].sort((a, b) => a.localeCompare(b, 'he'));
const byName = new Map(STATION_NAMES.map((n, i) => [n, i]));
export const stationIndex = (name: string) => byName.get(name) ?? -1;
/** קואורדינטות התחנה (lat, lon) */
export const stationCoord = (name: string): [number, number] | null => {
  const i = stationIndex(name); if (i < 0) return null;
  const r = data.stations[i] ?? CLOSED_NOW[i - data.stations.length];
  return r ? [r[1], r[2]] : null;
};

// ---------- חיפוש תחנה ----------
// מילים שאנשים מחפשים ולא מופיעות בשם הרשמי
const KEYWORDS: Record<string, string> = {
  'תל אביב סבידור מרכז': 'ארלוזורוב סבידור מרכזית תא תל-אביב',
  'תל אביב השלום': 'עזריאלי השלום תא',
  'תל אביב ההגנה': 'ההגנה תחנה מרכזית תא',
  'תל אביב אוניברסיטה': 'אוניברסיטה אקספו גני התערוכה רמת אביב תא',
  'נמל התעופה בן גוריון': 'נתבג נתב"ג נתב״ג שדה תעופה נמל תעופה בן גוריון',
  'ראשון לציון משה דיין': 'רשלצ ראשלצ ראשון לציון',
  'ראשונים': 'ראשון לציון הראשונים רשלצ ראשלצ',
  'כפר יהושע': 'יקנעם יוקנעם',
  'כפר ברוך': 'מגדל העמק',
  'סגולה': 'פתח תקווה פתח תקוה פ"ת',
  'קרית אריה': 'פתח תקווה פתח תקוה פ"ת',
  'מזכרת בתיה': 'עקרון',
  'כפר סבא': 'נורדאו',
  'באר שבע צפון': 'אוניברסיטה בן גוריון',
  'חיפה מרכזית המפרץ': 'לב המפרץ',
  'חוצות מפרץ': 'חיפה קריות',
  'קרית חיים': 'חיפה קריות',
  'קרית מוצקין': 'קריות',
  'קיסריה פרדס חנה': 'פרדס חנה כרכור',
  'ירושלים יצחק נבון': 'נבון מרכזית',
  'ירושלים מלחה': 'מלחה קניון',
  'ירושלים גן חיות': 'גן החיות התנכי',
  'להבים רהט': 'רהט להבים',
  'חולון וולפסון': 'וולפסון',
};
const norm = (s: string) => s.toLowerCase().replace(/קריי/g, 'קרי').replace(/תקוה/g, 'תקווה').replace(/[^\p{L}\p{N}]/gu, '');
let hay: Map<string, string> | null = null;
/** מחפש תחנה לפי שם, כינוי, כתיב (קריית/קרית, נתב״ג) או שם בשפה אחרת */
export function searchStations(q: string, extra: (name: string) => string[] = () => []): string[] {
  const words = q.trim().split(/\s+/).map(norm).filter(Boolean);
  if (!words.length) return STATIONS_SORTED;
  hay ??= new Map(STATIONS_SORTED.map(n => [n, norm([n, KEYWORDS[n] ?? '', ...extra(n)].join(' '))]));
  const hit = STATIONS_SORTED.filter(n => words.every(w => hay!.get(n)!.includes(w)));
  // קודם תחנות שהשם שלהן מתחיל במה שהוקלד
  const rank = (n: string) => (isClosed(n) ? 2 : 0) + (norm(n).startsWith(words[0]) ? 0 : 1);
  return hit.sort((a, b) => rank(a) - rank(b));
}
export const timetableInfo = { source: data.source, generated: data.generated, validFrom: data.validFrom, validTo: data.validTo };

export const ymd = (d: Date) => d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
export const fmt = (min: number) => `${String(Math.floor(min / 60) % 24).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
export const toMin = (hm: string) => { const [h, m] = hm.split(':').map(Number); return h * 60 + m; };

function runsOn(serviceIdx: number, date: Date) {
  const [mask, from, to] = data.services[serviceIdx];
  const d = ymd(date);
  return d >= from && d <= to && (mask & (1 << date.getDay())) !== 0;
}

export type Train = {
  id: string;       // מספר רכבת + תאריך – מזהה ייחודי שכל החברים חולקים
  no: string;       // מספר הרכבת
  dep: number; arr: number; // דקות מחצות בתחנת העלייה / הירידה
  stops: number;    // כמה תחנות בדרך
  trip: number;     // אינדקס פנימי
  date: number;     // yyyymmdd
};

/** כל הרכבות ביום מסוים שעוצרות ב-from ואחר כך ב-to */
export function findTrains(from: string, to: string, date: Date): Train[] {
  const a = stationIndex(from), b = stationIndex(to);
  if (a < 0 || b < 0 || a === b) return [];
  const out: Train[] = [];
  data.trips.forEach(([no, svc, flat], i) => {
    if (!runsOn(svc, date)) return;
    let ia = -1, ib = -1;
    for (let k = 0; k < flat.length; k += 2) {
      if (flat[k] === a && ia < 0) ia = k;
      else if (flat[k] === b && ia >= 0) { ib = k; break; }
    }
    if (ia < 0 || ib < 0) return;
    out.push({ id: `${no}@${ymd(date)}`, no, dep: flat[ia + 1], arr: flat[ib + 1], stops: (ib - ia) / 2 - 1, trip: i, date: ymd(date) });
  });
  return out.sort((x, y) => x.dep - y.dep);
}

export type BoardTrain = { id: string; no: string; dep: number; dest: string; next: { name: string; min: number }[]; date: number };
/** לוח רכבות: הרכבות הבאות שיוצאות מתחנה (לכל היעדים) */
export function departures(station: string, date: Date, after: number, limit = 40): BoardTrain[] {
  const a = stationIndex(station); if (a < 0) return [];
  const out: BoardTrain[] = [];
  for (const [no, svc, flat] of data.trips) {
    if (!runsOn(svc, date)) continue;
    for (let k = 0; k < flat.length - 2; k += 2) {
      if (flat[k] !== a) continue;
      if (flat[k + 1] < after) break;
      const next: { name: string; min: number }[] = [];
      for (let j = k + 2; j < flat.length; j += 2) next.push({ name: STATION_NAMES[flat[j]], min: flat[j + 1] });
      out.push({ id: `${no}@${ymd(date)}`, no, dep: flat[k + 1], dest: next[next.length - 1].name, next, date: ymd(date) });
      break;
    }
  }
  return out.sort((x, y) => x.dep - y.dep).slice(0, limit);
}

/** אין רכבת ישירה? מחפש החלפה אחת: התחנה שדרכה מגיעים הכי מוקדם (לפחות 4 דק׳ להחלפה) */
export function findTransfer(from: string, to: string, date: Date, after: number): { via: string; first: Train; second: Train } | null {
  let best: { via: string; first: Train; second: Train } | null = null;
  for (const via of STATION_NAMES) {
    if (via === from || via === to || isClosed(via)) continue;
    const legs1 = findTrains(from, via, date).filter(t => t.dep >= after);
    if (!legs1.length) continue;
    const legs2 = findTrains(via, to, date);
    if (!legs2.length) continue;
    for (const f of legs1.slice(0, 4)) {
      const sec = legs2.find(t => t.dep >= f.arr + 4);
      if (sec && (!best || sec.arr < best.second.arr || (sec.arr === best.second.arr && f.dep > best.first.dep))) best = { via, first: f, second: sec };
    }
  }
  return best;
}

/** כל התחנות של הרכבת בין העלייה לירידה, עם שעות */
export function trainStops(trainId: string, from: string, to: string): { name: string; min: number }[] {
  const [no, d] = trainId.split('@');
  const a = stationIndex(from), b = stationIndex(to);
  const date = new Date(Math.floor(+d / 10000), Math.floor(+d / 100) % 100 - 1, +d % 100);
  for (const [n, svc, flat] of data.trips) {
    if (n !== no || !runsOn(svc, date)) continue;
    const all: { idx: number; min: number }[] = [];
    for (let k = 0; k < flat.length; k += 2) all.push({ idx: flat[k], min: flat[k + 1] });
    const ia = all.findIndex(s => s.idx === a), ib = all.findIndex((s, i) => i > ia && s.idx === b);
    if (ia >= 0 && ib > ia) return all.slice(ia, ib + 1).map(s => ({ name: STATION_NAMES[s.idx], min: s.min }));
  }
  return [];
}

/** התחנות שהרכבת עוצרת בהן לפני התחנה שלי (עד n), כולל התחנה שלי בסוף – כדי לראות אותה מתקרבת */
export function trainPrev(trainId: string, from: string, n = 2): { name: string; min: number }[] {
  const [no, d] = trainId.split('@');
  const a = stationIndex(from);
  const date = new Date(Math.floor(+d / 10000), Math.floor(+d / 100) % 100 - 1, +d % 100);
  for (const [tn, svc, flat] of data.trips) {
    if (tn !== no || !runsOn(svc, date)) continue;
    const all: { idx: number; min: number }[] = [];
    for (let k = 0; k < flat.length; k += 2) all.push({ idx: flat[k], min: flat[k + 1] });
    const ia = all.findIndex(s => s.idx === a);
    if (ia >= 0) return all.slice(Math.max(0, ia - n), ia + 1).map(s => ({ name: STATION_NAMES[s.idx], min: s.min }));
  }
  return [];
}

/** איפה הרכבת עכשיו לפי לוח הזמנים */
export function progress(stops: { name: string; min: number }[], trainDate: number, delay = 0) {
  if (!stops.length) return null;
  const now = new Date();
  const dayOffset = ymd(now) === trainDate ? 0 : ymd(now) > trainDate ? 1440 : -1440;
  const t = now.getHours() * 60 + now.getMinutes() + dayOffset - delay;
  if (t < stops[0].min) return { state: 'before' as const, mins: stops[0].min - t };
  const last = stops[stops.length - 1];
  if (t >= last.min) return { state: 'arrived' as const, mins: t - last.min };
  const i = stops.findIndex(s => s.min > t);
  return { state: 'riding' as const, next: stops[i], prev: stops[i - 1], left: last.min - t, pct: (t - stops[0].min) / (last.min - stops[0].min) };
}

// ---------- מסלול על המסילה ----------
// אין לנו את צורת המסילה, אבל יש את כל התחנות שבדרך: שתי תחנות "שכנות" אם רכבת כלשהי עוצרת בהן ברצף.
// בין שתי תחנות של הרכבת שלכם עוברים דרך התחנות השכנות (גם אלה שהרכבת לא עוצרת בהן) – וכך הקו צמוד למסילה.
let adj: Map<number, Set<number>> | null = null;
const km = (a: number, b: number) => {
  const A = data.stations[a], B = data.stations[b];
  const dy = (A[1] - B[1]) * 110.54, dx = (A[2] - B[2]) * 111.32 * Math.cos((A[1] * Math.PI) / 180);
  return Math.hypot(dx, dy);
};
function graph() {
  if (adj) return adj;
  adj = new Map();
  for (const [, , flat] of data.trips) for (let k = 2; k < flat.length; k += 2) {
    const a = flat[k - 2], b = flat[k];
    if (a === b) continue;
    if (!adj.has(a)) adj.set(a, new Set()); if (!adj.has(b)) adj.set(b, new Set());
    adj.get(a)!.add(b); adj.get(b)!.add(a);
  }
  // רכבות מהירות "מדלגות" על תחנות: מוחקים קשת a–b אם יש דרך דרך תחנות אחרות שכמעט לא ארוכה יותר
  const edges: [number, number][] = [];
  for (const [a, s] of adj) for (const b of s) if (a < b) edges.push([a, b]);
  edges.sort((x, y) => km(y[0], y[1]) - km(x[0], x[1])); // קודם הארוכות
  for (const [a, b] of edges) {
    adj.get(a)!.delete(b); adj.get(b)!.delete(a);
    const d = shortest(adj, a, b);
    if (!(d && d.len <= km(a, b) * 1.2 + 1)) { adj.get(a)!.add(b); adj.get(b)!.add(a); }
  }
  return adj;
}
function shortest(g: Map<number, Set<number>>, a: number, b: number) {
  const dist = new Map<number, number>([[a, 0]]), prev = new Map<number, number>(), done = new Set<number>();
  while (true) {
    let u = -1, best = Infinity;
    for (const [n, d] of dist) if (!done.has(n) && d < best) { best = d; u = n; }
    if (u < 0) return null;
    if (u === b) break;
    done.add(u);
    for (const v of g.get(u) ?? []) { const nd = best + km(u, v); if (nd < (dist.get(v) ?? Infinity)) { dist.set(v, nd); prev.set(v, u); } }
  }
  const path = [b];
  while (path[0] !== a) path.unshift(prev.get(path[0])!);
  return { path, len: dist.get(b)! };
}
/** התחנות שבדרך בין שתי תחנות (כולל שתיהן), לפי הדרך הכי קצרה ברשת המסילות */
function between(a: number, b: number): number[] {
  const r = shortest(graph(), a, b);
  // אם המעקף ארוך בהרבה מהקו הישר – כנראה אין חיבור אמיתי; עדיף קו ישר
  return r && r.len <= km(a, b) * 1.6 + 3 ? r.path : [a, b];
}
/** לכל קטע בין שתי תחנות עצירה – הנקודות לאורך המסילה */
export function railSegments(names: string[]): [number, number][][] {
  const idx = names.map(stationIndex);
  return idx.slice(1).map((b, i) => {
    const a = idx[i];
    if (a < 0 || b < 0) return [];
    return between(a, b).map(s => [data.stations[s][1], data.stations[s][2]] as [number, number]);
  });
}

/** הרכבת הבאה בין שתי תחנות: היום (מעכשיו), ואם אין – מחר */
export function nextTrip(from: string, to: string): { from: string; to: string; time: string; arr: string; train: string } | null {
  const now = new Date(), m = now.getHours() * 60 + now.getMinutes();
  for (let d = 0; d < 2; d++) {
    const date = new Date(Date.now() + d * 86400000);
    const t = findTrains(from, to, date).find(x => d > 0 || x.dep >= m - 2);
    if (t) return { from, to, time: fmt(t.dep), arr: fmt(t.arr), train: t.id };
  }
  return null;
}
