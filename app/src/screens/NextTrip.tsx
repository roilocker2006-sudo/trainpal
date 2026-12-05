// "לאן עכשיו?" – כשהנסיעה נגמרה: לחיצה אחת לנסיעה הבאה (חזרה, מסלול קבוע, או מהתחנה שאני בה)
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Text } from '../T';
import { Ionicons } from '../Icon';
import { Trip } from '../useGroup';
import { nextTrip } from '../timetable';
import { guessTrip, nearestStation } from '../guess';
import { F, useT } from '../theme';
import { short, tap } from '../ui';

type Props = { trip: Trip; favorites: Trip[]; onPick: (t: Trip) => void; onOther: () => void; onBoard?: () => void };

export default function NextTrip({ trip, favorites, onPick, onOther, onBoard }: Props) {
  const { st, C } = useT();
  const [msg, setMsg] = useState('');
  const seen = new Set<string>();
  const opts: { t: Trip; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [];
  const add = (from: string, to: string, label: string, icon: keyof typeof Ionicons.glyphMap) => {
    const k = `${from}>${to}`; if (seen.has(k) || from === to) return; seen.add(k);
    const n = nextTrip(from, to); if (n) opts.push({ t: n, label, icon });
  };
  const cont = trip.then;
  if (cont) { seen.add(`${trip.to}>${cont.to}`); opts.push({ t: { from: trip.to, to: cont.to, time: cont.time, arr: cont.arr, train: cont.train }, label: 'ההמשך שלך אחרי ההחלפה', icon: 'git-merge' }); }
  add(trip.to, trip.from, 'חזרה', 'swap-horizontal');
  favorites.forEach(f => add(f.from, f.to, 'מסלול קבוע', 'star'));
  add(trip.from, trip.to, 'שוב אותה נסיעה', 'refresh');

  const here = async () => {
    tap(); setMsg('מחפש/ת את התחנה הקרובה…');
    const r = await nearestStation();
    if (r === 'denied') return setMsg('צריך לאשר מיקום');
    if (!r) return setMsg('לא נמצאה תחנה קרובה');
    const g = guessTrip(r.name, favorites, trip);
    const n = g.to ? nextTrip(r.name, g.to) : null;
    if (n) { setMsg(''); onPick(n); } else { setMsg(`נמצאה: ${r.name} · בחרו יעד`); onOther(); }
  };

  return (
    <View style={[st.card, { borderWidth: 2, borderColor: C.tealLine }]}>
      <Text style={[st.hint, { fontFamily: F.m, color: C.teal }]}>{cont ? `הגעתם ל${short(trip.to)} – מחליפים רכבת` : 'הנסיעה הסתיימה'}</Text>
      <Text style={[st.h3, { fontSize: 22, marginTop: 2, marginBottom: 6 }]}>{cont ? `הרכבת הבאה: ${cont.time}` : 'לאן עכשיו?'}</Text>
      {opts.slice(0, 4).map(o => (
        <Pressable key={`${o.t.from}>${o.t.to}`} onPress={() => { tap(); onPick(o.t); }} style={({ pressed }) => [st.rowItem, pressed && { opacity: .7 }]}>
          <Ionicons name={o.icon} size={20} color={C.teal} />
          <View style={{ flex: 1 }}>
            <Text style={[st.body, st.bold]}>{short(o.t.from)} ← {short(o.t.to)}</Text>
            <Text style={st.hint}>{o.label} · הרכבת הבאה ב-{o.t.time}</Text>
          </View>
          <Ionicons name="chevron-back" size={18} color={C.mut} />
        </Pressable>
      ))}
      <Pressable onPress={here} style={st.rowItem}>
        <Ionicons name="locate" size={20} color={C.teal} />
        <Text style={[st.body, { flex: 1 }]}>{msg || 'אני בתחנה – למלא לבד'}</Text>
      </Pressable>
      {onBoard && (
        <Pressable onPress={() => { tap(); onBoard(); }} style={st.rowItem}>
          <Ionicons name="time-outline" size={20} color={C.teal} />
          <Text style={[st.body, { flex: 1 }]}>{`לוח הרכבות ב${short(trip.to)}`}</Text>
        </Pressable>
      )}
      <Pressable onPress={() => { tap(); onOther(); }} style={[st.rowItem, { borderBottomWidth: 0 }]}>
        <Ionicons name="search" size={20} color={C.teal} />
        <Text style={[st.body, { flex: 1 }]}>נסיעה אחרת</Text>
      </Pressable>
    </View>
  );
}
