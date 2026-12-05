// "אני בתחנה – למלא לבד": לפי המיקום מוצאים את התחנה הכי קרובה, ולפי המסלולים הקבועים – לאן נוסעים.
import { Platform } from 'react-native';
import { STATION_NAMES, stationCoord } from './timetable';
import { Trip } from './useGroup';
import { bestFix } from './gps';

async function here(): Promise<{ lat: number; lon: number; acc: number } | null> {
  if (Platform.OS !== 'web') {
    try { const L = await import('expo-location'); const { status } = await L.requestForegroundPermissionsAsync(); if (status !== 'granted') return null; } catch { return null; }
  } else if (typeof navigator === 'undefined' || !navigator.geolocation) return null;
  // כמה קריאות עד דיוק טוב (בתחנה עם גג – הקריאה הראשונה לרוב רחוקה)
  return bestFix(7000, 40);
}

/** התחנה הקרובה (עד 3 ק"מ) */
export async function nearestStation(): Promise<{ name: string; m: number } | 'denied' | null> {
  const p = await here();
  if (!p) return 'denied';
  let best: { name: string; m: number } | null = null;
  for (const name of STATION_NAMES) {
    const c = stationCoord(name); if (!c) continue;
    const m = Math.hypot((c[0] - p.lat) * 110540, (c[1] - p.lon) * 111320 * Math.cos((p.lat * Math.PI) / 180));
    if (!best || m < best.m) best = { name, m };
  }
  return best && best.m < 3000 ? best : null;
}

/** נסיעה משוערת מהתחנה הזו: מסלול קבוע שיוצא ממנה, או הדרך חזרה מהנסיעה הקודמת */
export function guessTrip(from: string, favorites: Trip[], last?: Trip): Trip {
  const fav = favorites.find(f => f.from === from);
  let to = fav?.to ?? '';
  if (!to && last) to = last.to === from ? last.from : last.to; // חוזרים הביתה, או שוב לאותו יעד
  return { from, to: to !== from ? to : '', time: '' };
}
