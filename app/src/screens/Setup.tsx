import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, I18nManager, KeyboardAvoidingView, Platform, ScrollView, Text, TextInput, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, DEFAULT_CARS } from '../config';
import { Saved, withDefaults } from '../store';
import { Trip } from '../useGroup';
import { useIsDemo } from '../live';
import LocationCard from './LocationCard';
import { TA, useT } from '../theme';
import { Btn, DemoBadge, Field, IconName, TripFields, buzz, nowHM } from '../ui';

const newCode = () => Math.random().toString(36).slice(2, 7).toUpperCase();
const newId = () => Math.random().toString(36).slice(2) + Date.now().toString(36);

function TrainArt() {
  const { st } = useT();
  const x = useRef(new Animated.Value(I18nManager.isRTL ? 260 : -260)).current;
  useEffect(() => { Animated.timing(x, { toValue: 0, duration: 1100, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start(); }, []);
  const Wheels = () => (
    <View style={[st.row, { position: 'absolute', bottom: -7, left: 8, right: 8, justifyContent: 'space-between' }]}>
      <View style={st.wheel} /><View style={st.wheel} />
    </View>
  );
  return (
    <View style={{ marginTop: 30 }}>
      <Animated.View style={[st.row, { alignItems: 'flex-end', gap: 5, alignSelf: 'center', transform: [{ translateX: x }] }]}>
        <View style={[st.artLoco, { alignItems: I18nManager.isRTL ? 'flex-start' : 'flex-end' }]}><View style={st.artLocoWin} /><Wheels /></View>
        {[0, 1, 2].map(i => (
          <View key={i} style={st.artCar}>
            <View style={[st.row, { gap: 4 }]}>
              {[0, 1, 2].map(w => <View key={w} style={[st.artWin, i === 1 && w === 1 && { backgroundColor: '#ff4d5a' }]} />)}
            </View>
            <Wheels />
          </View>
        ))}
      </Animated.View>
      <View style={st.rail} />
    </View>
  );
}

export default function SetupScreen({ initial, onDone }: { initial: Saved | null; onDone: (s: Saved) => void }) {
  const { st, C } = useT();
  const isDemo = useIsDemo();
  const [name, setName] = useState(initial?.name ?? '');
  const [group, setGroup] = useState(initial?.group || '');
  const [trip, setTrip] = useState<Trip>(initial?.trip ?? { from: 'חיפה מרכז השמונה', to: 'תל אביב סבידור מרכז', time: nowHM() });
  const [cars, setCars] = useState(initial?.cars ?? DEFAULT_CARS);
  const [err, setErr] = useState('');

  const [gps, setGps] = useState(initial?.gps ?? false);
  const go = () => {
    if (!name.trim()) return setErr('איך קוראים לך?');
    if (trip.from === trip.to) return setErr('תחנת היציאה והיעד זהות');
    if (!/^\d{1,2}:\d{2}$/.test(trip.time)) return setErr('שעה בפורמט 08:15');
    buzz();
    onDone(withDefaults({
      ...(initial ?? {}),
      id: initial?.id ?? newId(), name: name.trim(), color: initial?.color ?? COLORS[Math.floor(Math.random() * COLORS.length)],
      group: (group.trim() || newCode()).toUpperCase(), trip, cars, car: 0, last: false, seatId: '', boarded: '', asked: '', load: 0, joinedAt: Date.now(), gps,
    }));
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 40 }}>
        <LinearGradient colors={['#06363b', '#0a7f86']} style={st.hero}>
          <View style={st.brandRow}>
            <View style={st.brandMark}><Ionicons name="train" size={18} color="#0a7f86" /></View>
            <Text style={st.brand}>TrainPal</Text>
          </View>
          <Text style={st.heroTitle}>יודעים בדיוק{'\n'}באיזה קרון כולם</Text>
          <Text style={st.heroSub}>מצטרפים לקבוצה עם החברים ורואים בזמן אמת מי עלה, איפה הוא יושב וכמה עמוס.</Text>
          <View style={st.pills}>
            {([['flash-outline', 'בזמן אמת'], ['lock-closed-outline', 'רק מי שיש לו קוד'], ['speedometer-outline', 'עומס בכל קרון'], ['chatbubbles-outline', 'צ׳אט לקבוצה']] as [IconName, string][]).map(([i, t]) => (
              <View key={t} style={st.pill}><Ionicons name={i} size={14} color="#9fe3e6" /><Text style={st.pillText}>{t}</Text></View>
            ))}
          </View>
          <TrainArt />
        </LinearGradient>

        <View style={[st.card, { marginTop: -30, marginHorizontal: 16 }]}>
          {isDemo && <DemoBadge />}
          <Field icon="person-outline" label="השם שלך">
            <TextInput style={st.inputText} value={name} onChangeText={setName} placeholder="למשל: דנה" placeholderTextColor={C.mut} textAlign={TA} maxLength={20} />
          </Field>
          <Field icon="people-outline" label="קוד קבוצה" hint="קיבלתם קוד מחבר? הזינו אותו. אחרת נפתח קבוצה חדשה. רוצים לנסות עם חברים מדומים? כתבו DEMO.">
            <TextInput style={[st.inputText, { letterSpacing: 2 }]} value={group} onChangeText={setGroup} placeholder="ABC12" placeholderTextColor={C.mut} autoCapitalize="characters" textAlign={TA} maxLength={8} />
          </Field>
          <TripFields trip={trip} onChange={setTrip} favorites={initial?.favorites} cars={cars} onCars={setCars} />
          <LocationCard on={gps} onChange={setGps} card={false} />
          {!!err && <Text style={st.err}>{err}</Text>}
          <Btn label="עלינו לרכבת" icon="arrow-back" onPress={go} />
          <Text style={[st.hint, { textAlign: 'center', marginTop: 14 }]}>רק חברים עם קוד הקבוצה רואים אותך. דיווחי עומס נשמרים בלי שם.</Text>
          <Text style={[st.hint, { textAlign: 'center', marginTop: 6, fontSize: 11 }]}>גרסה 1.4</Text>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
