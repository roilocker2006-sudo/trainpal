import { useEffect, useMemo, useState } from 'react';
import { View, useColorScheme } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useFonts, Rubik_400Regular, Rubik_500Medium, Rubik_700Bold, Rubik_800ExtraBold } from '@expo-google-fonts/rubik';
import { Saved, loadOnboarded, loadSaved, persist, setOnboarded } from './src/store';
import { ThemeCtx, dark, light, makeStyles } from './src/theme';
import SetupScreen from './src/screens/Setup';
import MainScreen from './src/screens/Main';
import Onboarding from './src/screens/Onboarding';
import { readInvite } from './src/invite';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Pressable, Text } from 'react-native';
import { applyUpdate, countUse, registerOffline, useUpdate } from './src/update';
import { supabase } from './src/useGroup';
import { LANG } from './src/i18n';
import { tr } from './src/i18n';

registerOffline();
if (supabase) countUse(row => supabase!.from('daily_use').insert(row as never), LANG);

export default function App() {
  const scheme = useColorScheme();
  const theme = useMemo(() => { const C = scheme === 'dark' ? dark : light; return { C, st: makeStyles(C), dark: scheme === 'dark' }; }, [scheme]);
  const [fonts] = useFonts({ Rubik_400Regular, Rubik_500Medium, Rubik_700Bold, Rubik_800ExtraBold });
  const [saved, setSaved] = useState<Saved | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [intro, setIntro] = useState(false);
  const [invite, setInvite] = useState(readInvite);

  useEffect(() => {
    Promise.all([loadSaved(), loadOnboarded()]).then(([s, onb]) => {
      // הגיעו מקישור הזמנה ויש כבר פרופיל – מצטרפים ישר לקבוצה ולרכבת של החבר
      if (invite && s?.name) {
        s = { ...s, group: invite.group, ...(invite.trip ? { trip: invite.trip } : {}), car: 0, last: false, seatId: '', boarded: '', asked: '', load: 0, meet: 0, joinedAt: Date.now() };
        persist(s); setInvite(null);
      }
      setSaved(s); setIntro(!onb && !s && !invite); setLoaded(true);
    });
  }, []);
  const update = (s: Saved | null) => { setSaved(s); persist(s); };
  const newVer = useUpdate();

  // מסך הפתיחה (ב-index.html) נעלם בעדינות כשהאפליקציה מוכנה
  useEffect(() => {
    if (!loaded || !fonts || typeof document === 'undefined') return;
    const el = document.getElementById('splash'); if (!el) return;
    const t = setTimeout(() => { el.style.opacity = '0'; setTimeout(() => el.remove(), 450); }, 250);
    return () => clearTimeout(t);
  }, [loaded, fonts]);
  if (!loaded || !fonts) return <View style={{ flex: 1, backgroundColor: '#0c1f22' }} />;
  return (
    <ThemeCtx.Provider value={theme}>
      <View style={theme.st.screen}>
        <StatusBar style="light" />
        {intro ? <Onboarding onDone={() => { setOnboarded(); setIntro(false); }} /> :
          saved?.group ? <MainScreen s={saved} onChange={update} onReset={() => { AsyncStorage.clear().catch(() => {}); setSaved(null); setIntro(true); }} /> : <SetupScreen initial={saved} invite={invite} onDone={s => { setInvite(null); update(s); }} />}
        {!!newVer && (
          <Pressable onPress={() => applyUpdate(newVer ?? undefined)} style={{ position: 'absolute', bottom: 92, left: 16, right: 16, backgroundColor: '#0c1f22', borderRadius: 16, paddingVertical: 13, paddingHorizontal: 16, alignItems: 'center', boxShadow: '0 8px 24px rgba(0,0,0,.25)' } as any}>
            <Text style={{ color: '#fff', fontFamily: 'Rubik_700Bold', fontSize: 15 }}>{`✨ ${tr('יש גרסה חדשה של בקרון')} (${newVer}) · ${tr('לחצו לעדכון')}`}</Text>
          </Pressable>
        )}
      </View>
    </ThemeCtx.Provider>
  );
}
