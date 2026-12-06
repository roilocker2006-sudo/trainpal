// לוח רכבות בתחנה – כמו השלט ברציף: כל הרכבות הבאות, לכל היעדים. לחיצה על רכבת → בוחרים איפה יורדים.
import { useEffect, useMemo, useState } from 'react';
import { FlatList, Modal, Pressable, ScrollView, View } from 'react-native';
import { Text, TextInput } from '../T';
import { Ionicons } from '../Icon';
import { BoardTrain, departures, fmt, isClosed, searchStations } from '../timetable';
import { STATIONS as STATION_TR } from '../dict';
import { nearestStation } from '../guess';
import { Trip } from '../useGroup';
import { F, TA, useT } from '../theme';
import { Chip, short, tap } from '../ui';
import { useCrowd } from '../crowd';
import { trainLen } from '../gps';
import { useIsDemo } from '../live';
import CarStrip from './CarStrip';

/** הקרונות של רכבת מהלוח: כמה עמוס כל קרון (עכשיו, או בדרך כלל ברכבת הזו) והקרון הכי פנוי */
function Cars({ t, group }: { t: BoardTrain; group: string }) {
  const crowd = useCrowd(t.id, useIsDemo(group));
  const [len, setLen] = useState<number | null>(null);
  useEffect(() => { let on = true; trainLen(t.no).then(n => on && setLen(n)); return () => { on = false; }; }, [t.no]);
  const cars = Math.max(len ?? 0, ...Object.keys(crowd).map(Number), 4);
  return <View style={{ paddingHorizontal: 16, paddingTop: 10, paddingBottom: 4 }}><CarStrip cars={cars} crowd={crowd} dest={t.dest} len={len} /></View>;
}

type Props = { visible: boolean; station: string; onClose: () => void; onPick: (t: Trip) => void; group?: string };

export default function Board({ visible, station: initial, onClose, onPick, group = '' }: Props) {
  const { st, C } = useT();
  const [station, setStation] = useState(initial);
  const [day, setDay] = useState(0);
  const [open, setOpen] = useState<string | null>(null);
  const [search, setSearch] = useState(false);
  const [q, setQ] = useState('');
  const [msg, setMsg] = useState('');
  const now = new Date();
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const list = useMemo(() => departures(station, new Date(Date.now() + day * 86400000), day ? 0 : nowMin - 2), [station, day, Math.floor(nowMin / 2), visible]);
  const dests = useMemo(() => Array.from(new Set(list.map(t => t.dest))), [list]);
  const [dest, setDest] = useState('');
  const shown = dest ? list.filter(t => t.dest === dest) : list;
  // הרכבת הבאה נפתחת לבד – רואים מיד את הקרונות שלה
  useEffect(() => { if (!day && shown[0] && open === null) setOpen(shown[0].id); }, [shown[0]?.id, day]);

  const here = async () => {
    tap(); setMsg('מחפש/ת את התחנה הקרובה…');
    const r = await nearestStation();
    if (r === 'denied') return setMsg('צריך לאשר מיקום');
    if (!r) return setMsg('לא נמצאה תחנה קרובה');
    setMsg(''); setStation(r.name); setDest(''); setOpen(null);
  };
  const pick = (t: BoardTrain, to: { name: string; min: number }) => {
    tap(); onPick({ from: station, to: to.name, time: fmt(t.dep), arr: fmt(to.min), train: t.id }); onClose();
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={[st.sheet, { flex: 1 }]}>
        <View style={[st.between, { paddingHorizontal: 20 }]}>
          <View style={{ flex: 1 }}>
            <Text style={[st.hint, { fontFamily: F.m, color: C.teal }]}>לוח רכבות</Text>
            <Pressable onPress={() => { tap(); setSearch(true); }} style={[st.rowC, { gap: 6 }]}>
              <Text style={st.h1}>{station}</Text>
              <Ionicons name="chevron-down" size={20} color={C.teal} />
            </Pressable>
          </View>
          <Pressable onPress={onClose} hitSlop={12} accessibilityLabel="סגירה"><Ionicons name="close" size={26} color={C.ink} /></Pressable>
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, flexShrink: 0, minHeight: 64 }} contentContainerStyle={[st.row, { gap: 8, paddingHorizontal: 16, paddingVertical: 12, alignItems: 'center' }]}>
          <Chip icon="locate" label={msg || 'התחנה הקרובה'} onPress={here} />
          {['היום', 'מחר'].map((l, i) => <Chip key={l} label={l} on={day === i} onPress={() => { setDay(i); setOpen(null); }} />)}
          {dests.length > 1 && <Chip label="כל היעדים" on={!dest} onPress={() => setDest('')} />}
          {dests.length > 1 && dests.map(d => <Chip key={d} label={`ל${short(d)}`} on={dest === d} onPress={() => setDest(dest === d ? '' : d)} />)}
        </ScrollView>
        <FlatList data={shown} keyExtractor={t => t.id} contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 40 }}
          ListEmptyComponent={<View style={[st.empty, { marginTop: 20 }]}><Ionicons name="moon-outline" size={20} color={C.mut} /><Text style={[st.body, { flex: 1, color: C.mut }]}>{isClosed(station) ? 'הקו לתחנה הזו סגור כרגע, ואין אליה רכבות.' : day ? 'אין רכבות מהתחנה הזו ביום הזה.' : 'אין עוד רכבות היום מהתחנה הזו. נסו "מחר".'}</Text></View>}
          renderItem={({ item: t }) => {
            const mins = day ? null : t.dep - nowMin;
            const on = open === t.id;
            return (
              <View style={[st.card, { marginTop: 10, padding: 0, overflow: 'hidden' }]}>
                <Pressable onPress={() => { tap(); setOpen(on ? null : t.id); }} style={({ pressed }) => [st.rowC, { gap: 12, padding: 14 }, pressed && { backgroundColor: C.tealSoft }]}>
                  <View style={{ width: 64, alignItems: 'center' }}>
                    <Text style={{ fontFamily: F.x, fontSize: 22, color: C.deep }}>{fmt(t.dep)}</Text>
                    {mins != null && <Text style={[st.hint, { fontSize: 12, color: mins <= 5 ? C.coral : C.mut, fontFamily: F.m }]}>{mins <= 0 ? 'עכשיו' : `בעוד ${mins} דק׳`}</Text>}
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[st.body, st.bold]} numberOfLines={1}>{`ל${t.dest}`}</Text>
                    <Text style={st.hint} numberOfLines={1}>{`רכבת ${t.no} · ${t.next.length} תחנות`}</Text>
                  </View>
                  <Ionicons name={on ? 'chevron-up' : 'chevron-down'} size={18} color={C.mut} />
                </Pressable>
                {on && (
                  <View style={{ borderTopWidth: 1, borderColor: C.line, paddingVertical: 6 }}>
                    <Cars t={t} group={group} />
                    <Text style={[st.hint, { paddingHorizontal: 16, paddingVertical: 6 }]}>איפה יורדים? לחיצה בוחרת את הנסיעה</Text>
                    {t.next.map((s, i) => (
                      <Pressable key={s.name} onPress={() => pick(t, s)} style={({ pressed }) => [st.rowC, { gap: 12, paddingVertical: 10, paddingHorizontal: 16 }, pressed && { backgroundColor: C.tealSoft }]}>
                        <View style={{ width: 10, height: 10, borderRadius: 5, borderWidth: 2, borderColor: C.teal, backgroundColor: i === t.next.length - 1 ? C.teal : C.card }} />
                        <Text style={[st.body, { flex: 1 }]}>{s.name}</Text>
                        <Text style={[st.hint, { fontFamily: F.m }]}>{fmt(s.min)}</Text>
                      </Pressable>
                    ))}
                  </View>
                )}
              </View>
            );
          }} />
      </View>

      <Modal visible={search} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setSearch(false)}>
        <View style={st.sheet}>
          <View style={[st.between, { paddingHorizontal: 20 }]}>
            <Text style={st.h1}>איזו תחנה?</Text>
            <Pressable onPress={() => setSearch(false)} hitSlop={12}><Ionicons name="close" size={26} color={C.ink} /></Pressable>
          </View>
          <View style={[st.input, { margin: 16 }]}>
            <Ionicons name="search" size={18} color={C.mut} />
            <TextInput style={[st.inputText, { flex: 1 }]} value={q} onChangeText={setQ} placeholder="חיפוש תחנה" placeholderTextColor={C.mut} textAlign={TA} autoFocus />
          </View>
          <FlatList data={searchStations(q, n => STATION_TR[n] ?? [])} keyExtractor={s => s} keyboardShouldPersistTaps="handled"
            renderItem={({ item }) => (
              <Pressable style={({ pressed }) => [st.station, pressed && { backgroundColor: C.tealSoft }]} onPress={() => { tap(); setStation(item); setDest(''); setOpen(null); setSearch(false); setQ(''); }}>
                <Ionicons name="train-outline" size={18} color={C.teal} />
                <Text style={[st.inputText, { flex: 1 }]}>{item}</Text>
              </Pressable>
            )} />
        </View>
      </Modal>
    </Modal>
  );
}
