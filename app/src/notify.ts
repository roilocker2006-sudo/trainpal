import { tr } from './i18n';
import { AppState, Platform } from 'react-native';
import * as Notifications from 'expo-notifications';

// התראות מקומיות: כשהאפליקציה ברקע (והחיבור עדיין פעיל) מקבלים התראה על חבר שהתחבר או כתב.
// התראות כשהאפליקציה סגורה לגמרי (Push) דורשות שרת – ראו README.
if (Platform.OS !== 'web') {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: false, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
  });
}

let allowed: boolean | null = null;

const webN = () => (Platform.OS === 'web' && typeof window !== 'undefined' && 'Notification' in window ? (window as any).Notification : null);
/** באתר: אפשר לבקש התראות? (באייפון – רק כשהאפליקציה נוספה למסך הבית) */
export const canAskWeb = () => { const N = webN(); return !!N && N.permission === 'default'; };

export async function askPermission() {
  if (Platform.OS === 'web') {
    const N = webN(); if (!N) return false;
    try { return (allowed = (await N.requestPermission()) === 'granted'); } catch { return (allowed = false); }
  }
  try {
    const cur = await Notifications.getPermissionsAsync();
    if (cur.granted) return (allowed = true);
    const res = await Notifications.requestPermissionsAsync();
    return (allowed = res.granted);
  } catch { return (allowed = false); }
}

export async function notify(title0: string, body0: string) {
  const title = tr(title0), body = tr(body0);
  if (Platform.OS === 'web') {
    // באתר: התראה רק כשהאפליקציה ברקע (כשהיא פתוחה – רטט והקראה)
    const N = webN();
    if (!N || N.permission !== 'granted' || !document.hidden) return;
    try {
      const reg = await navigator.serviceWorker?.getRegistration();
      if (reg) await reg.showNotification(title, { body, icon: './img/icon-192.png', tag: title });
      else new N(title, { body });
    } catch {}
    return;
  }
  if (AppState.currentState === 'active') return;
  if (allowed === null) await askPermission();
  if (!allowed) return;
  Notifications.scheduleNotificationAsync({ content: { title, body }, trigger: null }).catch(() => {});
}
