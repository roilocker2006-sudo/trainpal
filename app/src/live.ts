// חיבור חי בין חברים בגרסת הדפדפן: "חדר" משותף של הדף ב-Claude.
// כל מכשיר מפרסם את המצב שלו (קרון, עומס, הודעות אחרונות) וכולם רואים מיד.
import { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config';

// בתוך Claude הדף רץ במסגרת שחוסמת חיבור לשרתים חיצוניים – שם משתמשים בחדר של Claude
export const framed = Platform.OS === 'web' && typeof window !== 'undefined' && window.self !== window.top;
export const hasSupabase = !!SUPABASE_URL && !!SUPABASE_ANON_KEY && !framed;
export const DEMO_CODE = 'DEMO';
/** בדיקות על המחשב (localhost): לא כותבים כלום לשרת האמיתי */
export const testHost = Platform.OS === 'web' && typeof window !== 'undefined' && /^(localhost|127\.)/.test(window.location.hostname);

let roomP: Promise<any | null> | null = null;
export function getRoom(): Promise<any | null> {
  if (roomP) return roomP;
  if (Platform.OS !== 'web') return (roomP = Promise.resolve(null));
  roomP = new Promise(resolve => {
    let tries = 0;
    const look = () => {
      const c = (globalThis as any).claude;
      if (c && typeof c.use === 'function') {
        const t = setTimeout(() => resolve(null), 12000);
        Promise.resolve(c.use('room')).then(r => { clearTimeout(t); resolve(r || null); }, () => { clearTimeout(t); resolve(null); });
      } else if (++tries < 30) setTimeout(look, 100);
      else resolve(null);
    };
    look();
  });
  return roomP;
}

/** null = עוד בודקים, true = יש חיבור חי, false = אין */
export function useLiveAvailable(): boolean | null {
  const [v, setV] = useState<boolean | null>(hasSupabase ? true : null);
  useEffect(() => { if (!hasSupabase) getRoom().then(r => setV(!!r)); }, []);
  return v;
}

/** האם מוצגים חברים מדומים */
export function useIsDemo(group?: string | null) {
  const live = useLiveAvailable();
  if (group && group.toUpperCase() === DEMO_CODE) return true;
  return live === false;
}
