// "אני בתחנה – למלא לבד": לפי המיקום מוצאים את התחנה הכי קרובה, ולפי המסלולים הקבועים – לאן נוסעים.
import { Platform } from 'react-native';
import { STATION_NAMES, stationCoord } from './timetable';
import { Trip } from './useGroup';

async function here(): Promise<{ lat: number; lon: number } | null> {
  if (Platform.OS === 'web') {
    const geo = typeof navigator !== 'undefined' ? navigator.geolocation : undefined;
    if (!geo) return null;
    return new Promise(res => geo.getCurrentPosition(p => res({ lat: p.coords.latitude, lon: p.coords.longitude }), () => res(null), { timeout: 15000, maximumAge: 60000 }));
  }
  try {
    const L = await import('expo-location');
    const { status } = await L.requestForegroundPermissionsAsync();
    if (status !== 'granted') return null;
    const p = await L.getCurrentPositionAsync({});
    return { lat: p.coords.latitude, lon: p.coords.longitude };
  } catch { return null; }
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
