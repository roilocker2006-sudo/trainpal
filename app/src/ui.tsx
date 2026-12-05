import { t } from './i18n';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, FlatList, Modal, Platform, Pressable, ScrollView, View } from 'react-native';
import { Text, TextInput } from './T';
import { Ionicons } from './Icon';
import * as Haptics from 'expo-haptics';
import { CAR_OPTIONS } from './config';
import { Train, findTrains, findTransfer, fmt, isClosed, searchStations, timetableInfo, ymd } from './timetable';
import { STATIONS as STATION_TR } from './dict';
import { FeedItem, Member, Need, Trip } from './useGroup';
import { Colors, F, TA, useT } from './theme';

export type IconName = keyof typeof Ionicons.glyphMap;

export const nowHM = (plus = 0) => {
  const d = new Date(Date.now() + plus * 60000);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};
export const short = (s: string) => s.replace('תל אביב', 'ת״א').replace('ירושלים', 'י־ם');
// רטט קטן בלחיצה. בדפדפן: אנדרואיד דרך vibrate; באייפון (ספארי 18+) דרך "מתג" נסתר – הדרך היחידה לרטט בדפדפן של אייפון
let sw: HTMLLabelElement | null = null;
const webHaptic = (ms: number) => {
  try {
    const n = navigator as any;
    if (n.vibrate) { n.vibrate(ms); return; }
    if (!/iP(hone|ad|od)/.test(n.userAgent)) return;
    if (!sw) {
      sw = document.createElement('label');
      const i = document.createElement('input'); i.type = 'checkbox'; i.setAttribute('switch', '');
      sw.appendChild(i); sw.style.cssText = 'position:fixed;width:1px;height:1px;opacity:0;pointer-events:none;left:-9px;top:0';
      document.body.appendChild(sw);
    }
    sw.click();
  } catch {}
};
export const tap = () => { if (Platform.OS !== 'web') Haptics.selectionAsync().catch(() => {}); else webHaptic(8); };
export const buzz = () => { if (Platform.OS !== 'web') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {}); else webHaptic(25); };
export const hhmm = (ts: number) => new Date(ts).toTimeString().slice(0, 5);
export const sameTrip = (a: Trip, b: Trip) => a.from === b.from && a.to === b.to && a.time === b.time && a.train === b.train;

export const loads = (C: Colors) => [
  { v: 1, label: 'פנוי', color: C.green, icon: 'happy-outline' as IconName },
  { v: 2, label: 'בינוני', color: C.amber, icon: 'remove-circle-outline' as IconName },
  { v: 3, label: 'עמוס', color: C.red, icon: 'people' as IconName },
];
export const EMOJIS = ['', '😎', '🦊', '🐱', '🐼', '🦁', '🐸', '🎧', '📚', '☕', '⚽', '🎮', '🌻', '🚀', '🍕', '🎸'];

/** כמה דקות עד שעת היציאה (שלילי = כבר יצאה). מתחשב במעבר חצות. */
export const minutesUntil = (time: string) => {
  const [h, m] = time.split(':').map(Number);
  if (isNaN(h) || isNaN(m)) return null;
  const d = new Date();
  let diff = h * 60 + m - (d.getHours() * 60 + d.getMinutes());
  if (diff < -720) diff += 1440;
  if (diff > 720) diff -= 1440;
  return diff;
};
export const countdownText = (time: string) => {
  const d = minutesUntil(time);
  if (d == null) return '';
  if (d > 60) return `יוצאת בעוד ${Math.floor(d / 60)} ש׳ ${d % 60} דק׳`;
  if (d > 1) return `יוצאת בעוד ${d} דק׳`;
  if (d >= 0) return 'יוצאת עכשיו!';
  if (d > -180) return `בנסיעה · ${-d} דק׳`;
  return '';
};

export const NEEDS: { v: Need; label: string; icon: IconName }[] = [
  { v: '', label: 'אין', icon: 'close-circle-outline' },
  { v: 'wheelchair', label: 'כיסא גלגלים', icon: 'accessibility' },
  { v: 'stroller', label: 'עגלה', icon: 'cart-outline' },
  { v: 'bike', label: 'אופניים', icon: 'bicycle' },
];
export const carLoad = (people: Member[]) => {
  const r = people.filter(p => p.load > 0);
  return r.length ? Math.round(r.reduce((a, p) => a + p.load, 0) / r.length) : 0;
};
export const kindColor = (k: FeedItem['kind'], C: Colors) => (k === 'join' ? C.green : k === 'leave' ? C.mut : k === 'msg' ? C.coral : C.teal);
export const kindIcon = (k: FeedItem['kind']): IconName => (k === 'join' ? 'enter-outline' : k === 'leave' ? 'exit-outline' : k === 'msg' ? 'chatbubble' : 'swap-horizontal');

export function Field({ icon, label, hint, children, onPress }: { icon: IconName; label: string; hint?: string; children: React.ReactNode; onPress?: () => void }) {
  const { st, C } = useT();
  const Box = onPress ? Pressable : View;
  return (
    <View>
      <Text style={st.label}>{label}</Text>
      <Box onPress={onPress} style={st.input}>
        <Ionicons name={icon} size={20} color={C.teal} />
        <View style={{ flex: 1 }}>{children}</View>
        {onPress && <Ionicons name="chevron-down" size={18} color={C.mut} />}
      </Box>
      {hint && <Text style={[st.hint, { marginTop: 6 }]}>{hint}</Text>}
    </View>
  );
}

export function Chip({ label, icon, on, onPress, color }: { label: string; icon?: IconName; on?: boolean; onPress: () => void; color?: string }) {
  const { st, C } = useT();
  return (
    <Pressable onPress={() => { tap(); onPress(); }} style={({ pressed }) => [st.chip, on && st.chipOn, on && color ? { backgroundColor: color, borderColor: color } : null, pressed && { opacity: .8 }]}>
      {icon && <Ionicons name={icon} size={16} color={on ? '#fff' : color ?? C.teal} />}
      <Text style={[st.chipText, on && { color: '#fff' }]}>{label}</Text>
    </Pressable>
  );
}

/** בחירת נסיעה: תחנות (עם חיפוש), שעה עם קיצורים, מסלולים קבועים ואורך הרכבת */
export function TripFields({ trip, onChange, favorites = [], cars, onCars }: {
  trip: Trip; onChange: (t: Trip) => void; favorites?: Trip[]; cars?: number; onCars?: (n: number) => void;
}) {
  const { st, C } = useT();
  const [pick, setPick] = useState<'from' | 'to' | null>(null);
  const [q, setQ] = useState('');
  const list = searchStations(q, n => STATION_TR[n] ?? []);
  return (
    <View>
      {favorites.length > 0 && <>
        <Text style={st.label}>המסלולים הקבועים שלי</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[st.row, { gap: 8 }]}>
          {favorites.map(f => (
            <Chip key={`${f.from}|${f.to}`} icon="star" label={`${short(f.from)} ← ${short(f.to)}`} on={f.from === trip.from && f.to === trip.to}
              onPress={() => onChange({ ...trip, from: f.from, to: f.to, train: undefined, arr: undefined, then: undefined })} />
          ))}
        </ScrollView>
      </>}
      <Field icon="radio-button-on" label="מתחנה" onPress={() => setPick('from')}><Text style={st.inputText}>{trip.from}</Text></Field>
      <Pressable onPress={() => { tap(); onChange({ ...trip, from: trip.to, to: trip.from, train: undefined, arr: undefined, then: undefined }); }} style={{ alignSelf: 'center', marginTop: 10, marginBottom: -6 }} accessibilityLabel="החלפת כיוון">
        <View style={[st.chip, { minHeight: 32 }]}><Ionicons name="swap-vertical" size={16} color={C.teal} /><Text style={st.chipText}>החלפת כיוון</Text></View>
      </Pressable>
      <Field icon="location" label="לתחנה" onPress={() => setPick('to')}><Text style={st.inputText}>{trip.to}</Text></Field>
      <TrainPicker trip={trip} onChange={onChange} />
      {onCars && <>
        <Text style={st.label}>כמה קרונות ברכבת?</Text>
        <View style={[st.row, { gap: 8, flexWrap: 'wrap' }]}>
          {CAR_OPTIONS.map(n => <Chip key={n} label={n ? String(n) : 'לא יודע/ת'} on={cars === n} onPress={() => onCars(n)} />)}
        </View>
        <Text style={[st.hint, { marginTop: 6 }]}>רוב האנשים לא יודעים – וזה בסדר. האפליקציה תלמד את האורך מהחברים ומספירת הקרונות.</Text>
      </>}

      <Modal visible={!!pick} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setPick(null)}>
        <View style={st.sheet}>
          <View style={[st.between, { paddingHorizontal: 20 }]}>
            <Text style={st.h1}>{pick === 'from' ? 'מאיזו תחנה?' : 'לאיזו תחנה?'}</Text>
            <Pressable onPress={() => setPick(null)} hitSlop={12}><Ionicons name="close" size={26} color={C.ink} /></Pressable>
          </View>
          <View style={[st.input, { margin: 16 }]}>
            <Ionicons name="search" size={18} color={C.mut} />
            <TextInput style={[st.inputText, { flex: 1 }]} value={q} onChangeText={setQ} placeholder="חיפוש תחנה" placeholderTextColor={C.mut} textAlign={TA} autoFocus />
          </View>
          <FlatList data={list} keyExtractor={s => s} keyboardShouldPersistTaps="handled"
            ListEmptyComponent={<Text style={[st.hint, { padding: 20 }]}>לא נמצאה תחנה בשם הזה</Text>}
            renderItem={({ item }) => (
              <Pressable style={({ pressed }) => [st.station, pressed && { backgroundColor: C.tealSoft }]} onPress={() => { tap(); onChange({ ...trip, [pick!]: item, train: undefined, arr: undefined, then: undefined }); setPick(null); setQ(''); }}>
                <Ionicons name="train-outline" size={18} color={C.teal} />
                <View style={{ flex: 1 }}>
                  <Text style={st.inputText}>{item}</Text>
                  {isClosed(item) && <Text style={[st.hint, { fontSize: 12 }]}>הקו סגור כרגע – אין רכבות לתחנה הזו</Text>}
                </View>
                {pick && trip[pick] === item && <Ionicons name="checkmark-circle" size={22} color={C.teal} />}
              </Pressable>
            )} />
        </View>
      </Modal>
    </View>
  );
}

export function Avatar({ m, size, me, ring, badges }: { m: Pick<Member, 'name' | 'color'> & Partial<Member>; size: number; me?: boolean; ring?: boolean; badges?: boolean }) {
  const { C, st } = useT();
  const need = badges && m.need ? NEEDS.find(n => n.v === m.need) : null;
  return (
    <View>
      <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: m.color, alignItems: 'center', justifyContent: 'center', borderWidth: ring ? 2.5 : 0, borderColor: me ? C.coral : C.card }}>
        {m.emoji
          ? <Text style={{ fontSize: size * 0.5 }}>{m.emoji}</Text>
          : <Text style={{ color: '#fff', fontFamily: F.b, fontSize: me ? size * 0.3 : size * 0.42 }}>{me ? 'אני' : [...t(m.name)][0]}</Text>}
      </View>
      {badges && m.seat ? (
        <View style={[st.miniBadge, { backgroundColor: C.green, top: -3, bottom: undefined, left: undefined, right: -3 }]}>
          <Ionicons name="add" size={11} color="#fff" />
        </View>
      ) : null}
      {badges && m.floor ? (
        <View style={[st.miniBadge, { backgroundColor: C.deep, left: undefined, right: -3 }]}>
          <Ionicons name={m.floor === 2 ? 'arrow-up' : 'arrow-down'} size={10} color="#fff" />
        </View>
      ) : null}
      {need && <View style={[st.miniBadge, { backgroundColor: '#1d7cc4' }]}><Ionicons name={need.icon} size={10} color="#fff" /></View>}
    </View>
  );
}

export function Pulse({ on }: { on: boolean }) {
  const { st, C } = useT();
  const a = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!on) return;
    const loop = Animated.loop(Animated.timing(a, { toValue: 1, duration: 1400, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [on]);
  return (
    <View style={{ width: 10, height: 10, alignItems: 'center', justifyContent: 'center' }}>
      {on && <Animated.View style={[st.dot, { position: 'absolute', backgroundColor: C.green, opacity: a.interpolate({ inputRange: [0, 1], outputRange: [.6, 0] }), transform: [{ scale: a.interpolate({ inputRange: [0, 1], outputRange: [1, 2.6] }) }] }]} />}
      <View style={[st.dot, { backgroundColor: on ? C.green : C.mut }]} />
    </View>
  );
}

export function PopIn({ children }: { children: React.ReactNode }) {
  const s = useRef(new Animated.Value(0.3)).current;
  useEffect(() => { Animated.spring(s, { toValue: 1, friction: 5, useNativeDriver: true }).start(); }, []);
  return <Animated.View style={{ transform: [{ scale: s }] }}>{children}</Animated.View>;
}

export function Toast({ item }: { item?: FeedItem }) {
  const { st, C } = useT();
  const y = useRef(new Animated.Value(-160)).current;
  useEffect(() => {
    if (!item) return;
    Animated.sequence([
      Animated.spring(y, { toValue: 0, useNativeDriver: true, friction: 7 }),
      Animated.delay(2600),
      Animated.timing(y, { toValue: -160, duration: 250, useNativeDriver: true }),
    ]).start();
  }, [item?.id]);
  if (!item) return null;
  return (
    <Animated.View pointerEvents="none" style={[st.toast, { transform: [{ translateY: y }] }]}>
      <View style={[st.feedIcon, { backgroundColor: kindColor(item.kind, C), width: 36, height: 36, borderRadius: 18 }]}>
        <Ionicons name={kindIcon(item.kind)} size={18} color="#fff" />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={[st.body, { fontFamily: F.b }]} numberOfLines={2}>{item.text}</Text>
        <Text style={st.hint}>עכשיו</Text>
      </View>
    </Animated.View>
  );
}

export function DemoBadge() {
  const { st, C } = useT();
  return (
    <View style={st.demo}>
      <Ionicons name="flask-outline" size={14} color={C.ink} />
      <Text style={st.demoText}>מצב הדגמה: החברים מדומים עד שמחברים שרת</Text>
    </View>
  );
}

export function Btn({ label, onPress, icon, ghost }: { label: string; onPress: () => void; icon?: IconName; ghost?: boolean }) {
  const { st, C } = useT();
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [st.btn, ghost && { backgroundColor: 'transparent', borderWidth: 1.5, borderColor: C.line }, pressed && { opacity: .9, transform: [{ scale: .98 }] }]}>
      <Text style={[st.btnText, ghost && { color: C.ink }]}>{label}</Text>
      {icon && <Ionicons name={icon} size={20} color={ghost ? C.ink : '#fff'} />}
    </Pressable>
  );
}

/** בחירת רכבת מלוח הזמנים הרשמי (היום / מחר), או הזנת שעה ידנית */
function TrainPicker({ trip, onChange }: { trip: Trip; onChange: (t: Trip) => void }) {
  const { st, C } = useT();
  const [day, setDay] = useState(0);
  const [manual, setManual] = useState<boolean>(false);
  const [all, setAll] = useState(false);
  const date = new Date(Date.now() + day * 86400000);
  const trains = findTrains(trip.from, trip.to, date);
  const now = new Date().getHours() * 60 + new Date().getMinutes();
  const upcoming = day === 0 ? trains.filter(t => t.dep >= now - 15) : trains;
  const shown = all ? upcoming : upcoming.slice(0, 6);
  const closed = isClosed(trip.from) || isClosed(trip.to);
  const xfer = useMemo(() => (trains.length || closed ? null : findTransfer(trip.from, trip.to, date, day === 0 ? now - 5 : 0)), [trip.from, trip.to, day, trains.length, closed, Math.floor(now / 10)]);
  const pickTrain = (t: Train) => { tap(); onChange({ ...trip, time: fmt(t.dep), arr: fmt(t.arr), train: t.id, then: t.id === trip.train ? trip.then : undefined }); };
  // בחירה אוטומטית של הרכבת הקרובה כשמחליפים תחנות
  const firstNext = upcoming.find(t => day > 0 || t.dep >= now) ?? upcoming[0];
  useEffect(() => {
    if (!manual && !trip.train && firstNext) onChange({ ...trip, time: fmt(firstNext.dep), arr: fmt(firstNext.arr), train: firstNext.id });
  }, [trip.from, trip.to, trip.train, day, manual]);

  return (
    <View>
      <View style={[st.between, { marginTop: 16, marginBottom: 6 }]}>
        <Text style={[st.label, { marginTop: 0, marginBottom: 0 }]}>באיזו רכבת?</Text>
        <View style={[st.row, { gap: 6 }]}>
          {['היום', 'מחר'].map((l, i) => <Chip key={l} label={l} on={day === i && !manual} onPress={() => { setManual(false); setDay(i); setAll(false); }} />)}
          <Chip label="ידני" icon="create-outline" on={manual} onPress={() => setManual(true)} />
        </View>
      </View>

      {manual ? (
        <View>
          <View style={st.input}>
            <Ionicons name="time-outline" size={20} color={C.teal} />
            <TextInput style={[st.inputText, { flex: 1 }]} value={trip.time} onChangeText={time => onChange({ ...trip, time, train: undefined, arr: undefined, then: undefined })} keyboardType="numbers-and-punctuation" placeholder="08:15" placeholderTextColor={C.mut} textAlign={TA} />
          </View>
          <View style={[st.row, { gap: 8, marginTop: 10, flexWrap: 'wrap' }]}>
            {[0, 10, 20, 30, 60].map(m => (
              <Chip key={m} label={m === 0 ? 'עכשיו' : `+${m} דק׳`} onPress={() => onChange({ ...trip, time: nowHM(m), train: undefined, arr: undefined, then: undefined })} />
            ))}
          </View>
          <Text style={[st.hint, { marginTop: 6 }]}>בהזנה ידנית תראו רק חברים שבחרו בדיוק אותה שעה ואותן תחנות.</Text>
        </View>
      ) : upcoming.length === 0 && xfer ? (
        <View style={[st.input, { flexDirection: 'column', alignItems: 'stretch', gap: 6, paddingVertical: 12, borderColor: C.tealLine }]}>
          <Text style={[st.body, st.bold]}>🔁 אין רכבת ישירה – מחליפים ב{short(xfer.via)}</Text>
          <Text style={st.body}>1. {fmt(xfer.first.dep)} {trip.from} ← {fmt(xfer.first.arr)} {xfer.via}</Text>
          <Text style={st.body}>2. {fmt(xfer.second.dep)} {xfer.via} ← {fmt(xfer.second.arr)} {trip.to}</Text>
          <Text style={st.hint}>{`זמן החלפה: ${xfer.second.dep - xfer.first.arr} דק׳`}</Text>
          <Pressable onPress={() => { tap(); onChange({ ...trip, to: xfer.via, time: fmt(xfer.first.dep), arr: fmt(xfer.first.arr), train: xfer.first.id, then: { to: trip.to, time: fmt(xfer.second.dep), arr: fmt(xfer.second.arr), train: xfer.second.id } }); }}
            style={({ pressed }) => [st.rowC, { gap: 6, justifyContent: 'center', marginTop: 6, paddingVertical: 11, borderRadius: 12, backgroundColor: C.teal }, pressed && { opacity: .85 }]}>
            <Text style={[st.body, st.bold, { color: '#fff' }]}>{`לבחור את הרכבת הראשונה (עד ${short(xfer.via)})`}</Text>
          </Pressable>
        </View>
      ) : upcoming.length === 0 ? (
        <View style={st.empty}>
          <Ionicons name="moon-outline" size={20} color={C.mut} />
          <Text style={[st.body, { flex: 1, color: C.mut }]}>{closed ? 'הקו לתחנה הזו סגור כרגע, ואין אליה רכבות.' : trains.length ? 'אין עוד רכבות היום במסלול הזה. נסו "מחר".' : 'אין רכבות בין התחנות האלה ביום הזה (אולי שבת או חג). נסו "מחר".'}</Text>
        </View>
      ) : (
        <View style={{ gap: 8 }}>
          {shown.map((t, i) => {
            const on = trip.train === t.id;
            const soon = day === 0 && t.dep >= now && i === upcoming.findIndex(x => x.dep >= now);
            return (
              <Pressable key={t.id} onPress={() => pickTrain(t)} style={({ pressed }) => [st.input, { minHeight: 60, gap: 12 }, on && { borderColor: C.teal, backgroundColor: C.tealSoft }, pressed && { opacity: .85 }]}>
                <Ionicons name={on ? 'checkmark-circle' : 'train-outline'} size={22} color={on ? C.teal : C.mut} />
                <View style={{ flex: 1 }}>
                  <Text style={[st.inputText, { paddingVertical: 0, fontFamily: F.b, fontSize: 17 }]}>{fmt(t.dep)} ← {fmt(t.arr)}</Text>
                  <Text style={[st.hint, { marginTop: 2 }]}>רכבת {t.no} · {t.arr - t.dep} דק׳ · {t.stops ? `${t.stops} עצירות` : 'ישירה'}</Text>
                </View>
                {soon && <View style={[st.hereTag, { backgroundColor: C.green }]}><Text style={st.hereText}>הבאה</Text></View>}
                {day === 0 && t.dep < now && <Text style={[st.hint, { fontSize: 12 }]}>יצאה</Text>}
              </Pressable>
            );
          })}
          {upcoming.length > shown.length && (
            <Pressable onPress={() => setAll(true)} style={{ padding: 10, alignItems: 'center' }}>
              <Text style={[st.body, { color: C.teal, fontFamily: F.m }]}>עוד {upcoming.length - shown.length} רכבות</Text>
            </Pressable>
          )}
        </View>
      )}
      {ymd(date) > timetableInfo.validTo
        ? <Text style={[st.err, { fontSize: 13 }]}>לוח הזמנים באפליקציה פג תוקף ({String(timetableInfo.validTo).replace(/(\d{4})(\d\d)(\d\d)/, '$3/$2/$1')}). צריך לבנות אותו מחדש – ראו README.</Text>
        : <Text style={[st.hint, { marginTop: 8, fontSize: 11 }]}>לוח הזמנים: מידע פתוח של משרד התחבורה · עודכן {timetableInfo.generated.split('-').reverse().join('/')}</Text>}
    </View>
  );
}

/** הדרכה קצרה להוספה למסך הבית באייפון (רק בספארי, כשהאפליקציה עוד לא מותקנת) */
export function InstallHint() {
  const { st, C } = useT();
  const w: any = Platform.OS === 'web' && typeof window !== 'undefined' ? window : null;
  const ios = !!w && /iPhone|iPad|iPod/.test(w.navigator.userAgent);
  const standalone = !!w && (w.navigator.standalone || w.matchMedia?.('(display-mode: standalone)').matches);
  const inFrame = !!w && w.self !== w.top;
  const [hide, setHide] = useState(() => { try { return !!w?.localStorage.getItem('karon-install'); } catch { return true; } });
  if (!ios || standalone || inFrame || hide) return null;
  const close = () => { tap(); try { w.localStorage.setItem('karon-install', '1'); } catch {} setHide(true); };
  return (
    <View style={[st.card, { borderWidth: 2, borderColor: C.tealLine }]}>
      <View style={[st.rowC, { gap: 10 }]}>
        <Text style={{ fontSize: 26 }}>📲</Text>
        <View style={{ flex: 1 }}>
          <Text style={[st.body, st.bold]}>להוסיף את בקרון למסך הבית</Text>
          <Text style={st.hint}>נפתח במסך מלא, כמו אפליקציה רגילה</Text>
        </View>
        <Pressable onPress={close} hitSlop={10} accessibilityLabel="סגירה"><Ionicons name="close" size={20} color={C.mut} /></Pressable>
      </View>
      <View style={{ marginTop: 10, gap: 6 }}>
        <View style={[st.rowC, { gap: 8 }]}><Text style={[st.body, st.bold, { color: C.teal }]}>1</Text><Text style={st.body}>לחצו על כפתור השיתוף</Text><Ionicons name="share-outline" size={18} color={C.teal} /></View>
        <View style={[st.rowC, { gap: 8 }]}><Text style={[st.body, st.bold, { color: C.teal }]}>2</Text><Text style={st.body}>בחרו "הוספה למסך הבית"</Text><Ionicons name="add-circle-outline" size={18} color={C.teal} /></View>
        <View style={[st.rowC, { gap: 8 }]}><Text style={[st.body, st.bold, { color: C.teal }]}>3</Text><Text style={st.body}>לחצו "הוסף" – וזהו</Text></View>
      </View>
    </View>
  );
}
