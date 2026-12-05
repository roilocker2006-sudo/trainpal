// קישור הזמנה: חבר לוחץ על הקישור בוואטסאפ ונכנס ישר לקבוצה ולרכבת הנכונה – בלי להקליד קוד.
import { Platform } from 'react-native';
import { WEB_URL } from './config';
import { STATION_NAMES, stationIndex } from './timetable';
import { Trip } from './useGroup';

export type Invite = { group: string; by: string; trip?: Trip };

/** קורא הזמנה מכתובת הדף (?g=…) ומנקה אותה מהכתובת */
export function readInvite(): Invite | null {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return null;
  try {
    const q = new URLSearchParams(window.location.search);
    const group = (q.get('g') || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
    if (!group) return null;
    const f = STATION_NAMES[+(q.get('f') ?? -1)], t = STATION_NAMES[+(q.get('t') ?? -1)];
    const time = q.get('h') || '', train = q.get('tr') || undefined;
    window.history.replaceState({}, '', window.location.pathname);
    return { group, by: (q.get('n') || '').slice(0, 20), trip: f && t && /^\d{1,2}:\d{2}$/.test(time) ? { from: f, to: t, time, train } : undefined };
  } catch { return null; }
}

export function inviteUrl(group: string, by: string, trip: Trip) {
  const base = Platform.OS === 'web' && typeof window !== 'undefined' ? window.location.origin + window.location.pathname : WEB_URL;
  const p = new URLSearchParams({ g: group, n: by, f: String(stationIndex(trip.from)), t: String(stationIndex(trip.to)), h: trip.time, ...(trip.train ? { tr: trip.train } : {}) });
  return `${base}?${p.toString()}`;
}
