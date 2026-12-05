// עדכונים: גרסה חדשה של האפליקציה, לוח זמנים חדש, ועבודה בלי אינטרנט (service worker).
import { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { VERSION } from './config';
import { refreshTimetable, timetableExpired } from './timetable';
import { framed } from './live';

const VERSION_URL = 'https://raw.githubusercontent.com/roilocker2006-sudo/trainpal/main/version.json';
const web = Platform.OS === 'web' && typeof window !== 'undefined';

const newer = (a: string, b: string) => {
  const x = a.split('.').map(Number), y = b.split('.').map(Number);
  for (let i = 0; i < Math.max(x.length, y.length); i++) { const d = (x[i] || 0) - (y[i] || 0); if (d) return d > 0; }
  return false;
};

/** בודק בפתיחה אם יש גרסה חדשה. מחזיר את מספר הגרסה החדשה, או null */
export function useUpdate(): string | null {
  const [v, setV] = useState<string | null>(null);
  useEffect(() => {
    if (!web || framed) return;
    let on = true;
    // לוח זמנים: אם הישן כבר פג – טוענים מחדש מיד כשהגיע חדש
    refreshTimetable().then(got => { if (got && timetableExpired()) window.location.reload(); });
    fetch(VERSION_URL, { cache: 'no-store' }).then(r => (r.ok ? r.json() : null)).then(j => {
      if (on && j?.version && newer(String(j.version), VERSION)) setV(String(j.version));
    }).catch(() => {});
    return () => { on = false; };
  }, []);
  return v;
}

/** עדכון: מנקה את המטמון ופותח את הכתובת הקבועה (שתמיד מצביעה על הגרסה האחרונה) */
export async function applyUpdate(v?: string) {
  if (!web) return;
  try { const regs = await navigator.serviceWorker?.getRegistrations(); await Promise.all((regs || []).map(r => r.update().catch(() => {}))); } catch {}
  try { const ks = await caches.keys(); await Promise.all(ks.filter(k => k.startsWith('karon-app')).map(k => caches.delete(k))); } catch {}
  const main = 'https://raw.githack.com/roilocker2006-sudo/trainpal/main/index.html';
  // פרמטר חדש בכתובת = הדפדפן והשרת לא יכולים להחזיר עותק ישן
  window.location.replace(`${main}?v=${encodeURIComponent(v || String(Date.now()))}`);
}

/** עבודה בלי קליטה: שומר את האפליקציה ואת אריחי המפה במכשיר */
export function registerOffline() {
  if (!web || framed || !('serviceWorker' in navigator)) return;
  if (!/^https:/.test(window.location.protocol) && window.location.hostname !== 'localhost') return;
  window.addEventListener('load', () => { navigator.serviceWorker.register('./sw.js').catch(() => {}); });
}

/** מונה שימוש אנונימי: פעם ביום, רק תאריך/שפה/גרסה */
export function countUse(insert: (row: Record<string, unknown>) => PromiseLike<unknown>, lang: string) {
  if (!web || framed || /^(localhost|127\.)/.test(window.location.hostname)) return; // לא סופרים בדיקות
  try {
    const d = new Date(); const today = `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
    if (localStorage.getItem('karon-day') === today) return;
    localStorage.setItem('karon-day', today);
    Promise.resolve(insert({ lang, version: VERSION })).catch(() => {});
  } catch {}
}
