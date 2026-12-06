import AsyncStorage from '@react-native-async-storage/async-storage';
import { DEFAULT_CARS } from './config';
import { Floor, Need, Trip } from './useGroup';

export type Saved = {
  id: string; name: string; color: string; group: string; trip: Trip;
  car: number; note: string; load: number; floor: Floor; need: Need; cars: number;
  favorites: Trip[]; notify: boolean;
  emoji: string; seat: boolean; approx?: boolean; meet?: number; meetTs?: number; boarded?: string; seatId?: string; double?: boolean; last?: boolean; gps?: boolean; asked?: string; v?: number; dl?: number; dlTs?: number; tags?: string[]; nudged?: string; voice?: boolean; lt?: number; verified?: string; refreshed?: number; history?: Past[];
  joinedAt: number; // מתי התחלתי את הנסיעה הנוכחית
  stats: Stats;
};
/** נסיעה שהסתיימה – להיסטוריה (נשמר רק במכשיר) */
export type Past = { from: string; to: string; time: string; date: number; car: number; min: number; friends: number };
export type Stats = { trips: number; minutes: number; friends: string[]; cars: Record<string, number> };

const KEY = 'karon';
const defaults = { emoji: '', seat: false, joinedAt: Date.now(), stats: { trips: 0, minutes: 0, friends: [], cars: {} } as Stats, load: 0, floor: 0 as Floor, need: '' as Need, cars: DEFAULT_CARS, favorites: [] as Trip[], notify: true, note: '', car: 0, v: 3 };

export async function loadSaved(): Promise<Saved | null> {
  try { const v = await AsyncStorage.getItem(KEY); if (!v) return null;
    const s = { ...defaults, ...JSON.parse(v) };
    // גרסה ישנה: כולם התחילו ב"קרון 1" גם לפני שעלו. מעכשיו – עד שעולים, לא בקרון
    return s.v === 3 ? s : { ...s, car: 0, last: false, seatId: '', approx: false, v: 3 }; } catch { return null; }
}
export function persist(s: Saved | null) {
  (s ? AsyncStorage.setItem(KEY, JSON.stringify(s)) : AsyncStorage.removeItem(KEY)).catch(() => {});
}
export const withDefaults = (p: Partial<Saved> & Pick<Saved, 'id' | 'name' | 'color' | 'group' | 'trip'>): Saved => ({ ...defaults, ...p });

const ONB = 'karon-onboarded';
export const loadOnboarded = () => AsyncStorage.getItem(ONB).then(v => v === '1').catch(() => true);
export const setOnboarded = () => { AsyncStorage.setItem(ONB, '1').catch(() => {}); };
