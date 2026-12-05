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

  if (!loaded || !fonts) return <View style={{ flex: 1, backgroundColor: '#06363b' }} />;
  return (
    <ThemeCtx.Provider value={theme}>
      <View style={theme.st.screen}>
        <StatusBar style="light" />
        {intro ? <Onboarding onDone={() => { setOnboarded(); setIntro(false); }} /> :
          saved?.group ? <MainScreen s={saved} onChange={update} onReset={() => { AsyncStorage.clear().catch(() => {}); setSaved(null); setIntro(true); }} /> : <SetupScreen initial={saved} invite={invite} onDone={s => { setInvite(null); update(s); }} />}
      </View>
    </ThemeCtx.Provider>
  );
}
