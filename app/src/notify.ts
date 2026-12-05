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

export async function askPermission() {
  if (Platform.OS === 'web') return false;
  try {
    const cur = await Notifications.getPermissionsAsync();
    if (cur.granted) return (allowed = true);
    const res = await Notifications.requestPermissionsAsync();
    return (allowed = res.granted);
  } catch { return (allowed = false); }
}

export async function notify(title0: string, body0: string) {
  const title = tr(title0), body = tr(body0);
  if (Platform.OS === 'web' || AppState.currentState === 'active') return;
  if (allowed === null) await askPermission();
  if (!allowed) return;
  Notifications.scheduleNotificationAsync({ content: { title, body }, trigger: null }).catch(() => {});
}
