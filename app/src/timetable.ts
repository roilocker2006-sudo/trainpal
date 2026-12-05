// לוח הזמנים הרשמי של רכבת ישראל, מתוך המידע הפתוח של משרד התחבורה (GTFS).
// הקובץ נבנה עם scripts/build_timetable.py – להריץ מחדש כדי לעדכן.
import raw from './data/timetable.json';

type Data = {
  source: string; generated: string; validFrom: number; validTo: number;
  stations: [string, number, number][];
  services: [number, number, number][];
  trips: [string, number, number[]][];
};
const data = raw as unknown as Data;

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
export const STATION_NAMES = data.stations.map(s => ALIAS[s[0]] ?? s[0]);
export const STATIONS_SORTED = [...STATION_NAMES].sort((a, b) => a.localeCompare(b, 'he'));
const byName = new Map(STATION_NAMES.map((n, i) => [n, i]));
export const stationIndex = (name: string) => byName.get(name) ?? -1;
/** קואורדינטות התחנה (lat, lon) */
export const stationCoord = (name: string): [number, number] | null => { const i = stationIndex(name); return i < 0 ? null : [data.stations[i][1], data.stations[i][2]]; };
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

/** איפה הרכבת עכשיו לפי לוח הזמנים */
export function progress(stops: { name: string; min: number }[], trainDate: number) {
  if (!stops.length) return null;
  const now = new Date();
  const dayOffset = ymd(now) === trainDate ? 0 : ymd(now) > trainDate ? 1440 : -1440;
  const t = now.getHours() * 60 + now.getMinutes() + dayOffset;
  if (t < stops[0].min) return { state: 'before' as const, mins: stops[0].min - t };
  const last = stops[stops.length - 1];
  if (t >= last.min) return { state: 'arrived' as const, mins: t - last.min };
  const i = stops.findIndex(s => s.min > t);
  return { state: 'riding' as const, next: stops[i], prev: stops[i - 1], left: last.min - t, pct: (t - stops[0].min) / (last.min - stops[0].min) };
}
