import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, I18nManager, KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { Text, TextInput } from '../T';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '../Icon';
import { COLORS, DEFAULT_CARS } from '../config';
import { Saved, withDefaults } from '../store';
import { Trip } from '../useGroup';
import { useIsDemo } from '../live';
import LocationCard from './LocationCard';
import { Invite } from '../invite';
import { LANG, LANGS, RTL, setLang } from '../i18n';
import Legal from './Legal';
import { VERSION } from '../config';
import { guessTrip, nearestStation } from '../guess';
import { Pressable } from 'react-native';
import { F, TA, useT } from '../theme';
import { Btn, DemoBadge, Field, IconName, TripFields, buzz, nowHM } from '../ui';

const newCode = () => Math.random().toString(36).slice(2, 7).toUpperCase();
const newId = () => Math.random().toString(36).slice(2) + Date.now().toString(36);

function TrainArt() {
  const { st } = useT();
  const x = useRef(new Animated.Value(RTL !== !!I18nManager.isRTL ? 260 : -260)).current;
  useEffect(() => { Animated.timing(x, { toValue: 0, duration: 1100, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start(); }, []);
  const Wheels = () => (
    <View style={[st.row, { position: 'absolute', bottom: -7, left: 8, right: 8, justifyContent: 'space-between' }]}>
      <View style={st.wheel} /><View style={st.wheel} />
    </View>
  );
  return (
    <View style={{ marginTop: 30 }}>
      <Animated.View style={[st.row, { alignItems: 'flex-end', gap: 5, alignSelf: 'center', transform: [{ translateX: x }] }]}>
        <View style={[st.artLoco, { alignItems: RTL !== !!I18nManager.isRTL ? 'flex-end' : 'flex-start' }]}><View style={st.artLocoWin} /><Wheels /></View>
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

export default function SetupScreen({ initial, invite, onDone }: { initial: Saved | null; invite?: Invite | null; onDone: (s: Saved) => void }) {
  const { st, C } = useT();
  const isDemo = useIsDemo();
  const [name, setName] = useState(initial?.name ?? '');
  const [group, setGroup] = useState(invite?.group || initial?.group || '');
  const [trip, setTrip] = useState<Trip>(invite?.trip ?? initial?.trip ?? { from: 'חיפה מרכז השמונה', to: 'תל אביב סבידור מרכז', time: nowHM() });
  const [cars, setCars] = useState(initial?.cars ?? DEFAULT_CARS);
  const [err, setErr] = useState('');
  const [legal, setLegal] = useState(false);
  const [showCode, setShowCode] = useState(!!initial?.group);
  const [editTrip, setEditTrip] = useState(!invite?.trip);
  // "אני בתחנה": התחנה הקרובה לפי המיקום, והיעד לפי המסלולים הקבועים
  const [finding, setFinding] = useState('');
  const findMe = async () => {
    buzz(); setFinding('מחפש/ת את התחנה הקרובה…');
    const r = await nearestStation();
    if (r === 'denied') return setFinding('צריך לאשר מיקום כדי למצוא את התחנה');
    if (!r) return setFinding('לא נמצאה תחנה ב-3 ק"מ ממך');
    const g = guessTrip(r.name, initial?.favorites ?? [], initial?.trip);
    setTrip({ ...g, to: g.to || (trip.to !== r.name ? trip.to : '') });
    setFinding(`נמצאה: ${r.name}${g.to ? '' : ' · בחרו לאן נוסעים'}`);
  };

  const [gps, setGps] = useState(initial?.gps ?? false);
  const go = () => {
    if (!name.trim()) return setErr('איך קוראים לך?');
    if (!trip.to) return setErr('לאן נוסעים?');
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
        <LinearGradient colors={['#0b0d1f', '#1d2266', '#4f5bff']} style={st.hero}>
          <View style={st.brandRow}>
            <View style={st.brandMark}><Ionicons name="location" size={18} color="#ff4d5a" /></View>
            <Text style={st.brand}>בקרון</Text>
            <View style={{ flex: 1 }} />
            {LANGS.map(l => (
              <Pressable key={l.v} onPress={() => l.v !== LANG && setLang(l.v)} hitSlop={4}
                style={{ paddingHorizontal: 8, paddingVertical: 4, borderRadius: 10, backgroundColor: l.v === LANG ? 'rgba(255,255,255,.25)' : 'transparent' }}>
                <Text style={{ color: '#fff', fontSize: 12, fontFamily: l.v === LANG ? F.b : F.r }}>{l.v === 'he' ? 'עב' : l.v === 'en' ? 'EN' : l.v === 'ar' ? 'ع' : 'RU'}</Text>
              </Pressable>
            ))}
          </View>
          <Text style={st.heroTitle}>הרכבת,{'\n'}מבפנים</Text>
          <Text style={st.heroSub}>לאיזה קרון לעלות, איפה לעמוד על הרציף, איפה יש מקום – ואיפה החברים שלך.</Text>
          <View style={st.pills}>
            {([['speedometer-outline', 'עומס בכל קרון'], ['walk-outline', 'איפה לעמוד'], ['time-outline', 'איחורים מנוסעים'], ['people-outline', 'חברים ברכבת']] as [IconName, string][]).map(([i, t]) => (
              <View key={t} style={st.pill}><Ionicons name={i} size={14} color="#9fe3e6" /><Text style={st.pillText}>{t}</Text></View>
            ))}
          </View>
          <TrainArt />
        </LinearGradient>

        <View style={[st.card, { marginTop: -30, marginHorizontal: 16 }]}>
          {isDemo && <DemoBadge />}
          {!!invite && (
            <View style={[st.rowC, { gap: 10, backgroundColor: C.tealSoft, borderRadius: 14, padding: 12, marginBottom: 4 }]}>
              <Text style={{ fontSize: 24 }}>🎉</Text>
              <Text style={[st.body, st.bold, { flex: 1 }]}>{invite.by ? `${invite.by} הזמין/ה אותך לרכבת` : 'הוזמנת לקבוצה'}. רק כתבו שם ולחצו הצטרפות.</Text>
            </View>
          )}
          <Field icon="person-outline" label="השם שלך">
            <TextInput style={st.inputText} value={name} onChangeText={setName} placeholder="למשל: דנה" placeholderTextColor={C.mut} textAlign={TA} maxLength={20} />
          </Field>
          {!invite && !showCode && (
            <Pressable onPress={() => setShowCode(true)} hitSlop={6} style={{ marginTop: 12 }}>
              <Text style={[st.hint, { color: C.teal, fontFamily: F.m }]}>קיבלתם קוד מחבר? להזין אותו</Text>
            </Pressable>
          )}
          {!invite && showCode && <Field icon="people-outline" label="קוד קבוצה" hint="הקוד שקיבלתם מחבר. רוצים לראות איך זה נראה עם חברים מדומים? כתבו DEMO.">
            <TextInput style={[st.inputText, { letterSpacing: 2 }]} value={group} onChangeText={setGroup} placeholder="ABC12" placeholderTextColor={C.mut} autoCapitalize="characters" textAlign={TA} maxLength={8} />
          </Field>}
          {editTrip ? (
            <>
              <Pressable onPress={findMe} style={[st.rowC, { gap: 10, marginTop: 16, padding: 12, borderRadius: 14, borderWidth: 1.5, borderColor: C.teal, backgroundColor: C.tealSoft }]}>
                <Ionicons name="locate" size={20} color={C.teal} />
                <View style={{ flex: 1 }}>
                  <Text style={[st.body, st.bold]}>אני בתחנה – למלא לבד</Text>
                  <Text style={st.hint}>{finding || 'נמצא את התחנה הקרובה ואת הרכבת הבאה'}</Text>
                </View>
              </Pressable>
              <TripFields trip={trip} onChange={setTrip} favorites={initial?.favorites} cars={cars} onCars={setCars} />
            </>
          ) : (
            <Pressable onPress={() => setEditTrip(true)} style={[st.rowC, { gap: 10, marginTop: 16, padding: 14, borderRadius: 14, borderWidth: 1.5, borderColor: C.line }]}>
              <Ionicons name="train" size={22} color={C.teal} />
              <View style={{ flex: 1 }}>
                <Text style={[st.body, st.bold]}>{trip.time} · {trip.from} ← {trip.to}</Text>
                <Text style={st.hint}>הרכבת של {invite?.by || 'החבר'} · לחצו כדי לשנות</Text>
              </View>
            </Pressable>
          )}
          <LocationCard on={gps} onChange={setGps} card={false} />
          {!!err && <Text style={st.err}>{err}</Text>}
          <Btn label={invite ? 'הצטרפות' : 'יאללה'} icon="arrow-back" onPress={go} />
          <Text style={[st.hint, { textAlign: 'center', marginTop: 14 }]}>רק חברים עם קוד הקבוצה רואים אותך. דיווחי עומס נשמרים בלי שם.</Text>
          <Pressable onPress={() => setLegal(true)} hitSlop={6}><Text style={[st.hint, { textAlign: 'center', marginTop: 10, fontSize: 12 }]}>בהמשך אתם מסכימים ל<Text style={{ color: C.teal }}>תנאי השימוש ולמדיניות הפרטיות</Text></Text></Pressable>
          <Text style={[st.hint, { textAlign: 'center', marginTop: 6, fontSize: 11 }]}>גרסה {VERSION}</Text>
          <Legal open={legal} onClose={() => setLegal(false)} />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
