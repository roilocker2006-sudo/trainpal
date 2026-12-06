import { canSpeak, speak, stopSpeaking, unlockSpeech } from '../voice';
import { useState } from 'react';
import { Alert, Linking, Platform, Pressable, ScrollView, Switch, View } from 'react-native';
import { Text, TextInput } from '../T';
import { Ionicons } from '../Icon';
import { COLORS } from '../config';
import { Saved } from '../store';
import { testHost, useIsDemo } from '../live';
import { F, TA, useT } from '../theme';
import { Avatar, Chip, EMOJIS, NEEDS, short, tap } from '../ui';
import { askPermission } from '../notify';
import LocationCard from './LocationCard';
import Legal from './Legal';
import { LANG, LANGS, setLang, tr } from '../i18n';
import { CONTACT_URL } from '../legal';
import { supabase } from '../useGroup';
import { VERSION } from '../config';
import { nextTrip } from '../timetable';

export default function ProfileTab({ s, onChange, share, leave, reset }: { s: Saved; onChange: (s: Saved) => void; share: () => void; leave: () => void; reset: () => void }) {
  const [legal, setLegal] = useState(false);
  const [fb, setFb] = useState('');
  const [fbDone, setFbDone] = useState('');
  const sendFb = async () => {
    const text = fb.trim(); if (!text) return;
    tap();
    let ok = false;
    if (supabase && s.group !== 'DEMO' && !testHost) { try { const { error } = await supabase.from('feedback').insert({ text: text.slice(0, 1000), version: VERSION }); ok = !error; } catch {} }
    if (ok) { setFb(''); setFbDone('תודה! קיבלנו 🙏'); }
    else { Linking.openURL(CONTACT_URL); setFbDone('פתחנו את עמוד יצירת הקשר'); }
  };
  const wipe = () => {
    const go = () => { tap(); reset(); };
    const q = 'למחוק את כל הנתונים שלך מהמכשיר? (שם, קבוצה, מסלולים וסטטיסטיקות)';
    if (Platform.OS === 'web') { if (typeof window !== 'undefined' && window.confirm(tr(q))) go(); }
    else Alert.alert(tr('מחיקת הנתונים'), tr(q), [{ text: tr('ביטול'), style: 'cancel' }, { text: tr('למחוק'), style: 'destructive', onPress: go }]);
  };
  const [showAll, setShowAll] = useState(false);
  const { st, C } = useT();
  const isDemo = useIsDemo(s.group);
  const [name, setName] = useState(s.name);
  const isFav = s.favorites.some(f => f.from === s.trip.from && f.to === s.trip.to);

  const toggleFav = () => {
    tap();
    const favorites = isFav
      ? s.favorites.filter(f => !(f.from === s.trip.from && f.to === s.trip.to))
      : [{ ...s.trip, then: undefined }, ...s.favorites].slice(0, 6);
    onChange({ ...s, favorites });
  };

  return (
    <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 32 }}>
      {/* פרופיל */}
      <View style={[st.card, { alignItems: 'center' }]}>
        <Avatar m={{ name: name || '?', color: s.color, emoji: s.emoji }} size={84} />
        <TextInput style={[st.h1, { textAlign: 'center', marginTop: 10, minWidth: 160, paddingVertical: 4 }]} value={name} onChangeText={setName} maxLength={20}
          onEndEditing={() => name.trim() && name.trim() !== s.name && onChange({ ...s, name: name.trim() })} />
        <Text style={st.hint}>לחצו על השם כדי לשנות אותו</Text>
        <View style={[st.row, { gap: 10, marginTop: 16, flexWrap: 'wrap', justifyContent: 'center' }]}>
          {COLORS.map(c => (
            <Pressable key={c} onPress={() => { tap(); onChange({ ...s, color: c }); }} style={[st.swatch, { backgroundColor: c }]} accessibilityLabel="בחירת צבע">
              {s.color === c && <Ionicons name="checkmark" size={22} color="#fff" />}
            </Pressable>
          ))}
        </View>
        <Text style={[st.label, { alignSelf: 'stretch' }]}>אימוג׳י במקום אות</Text>
        <View style={[st.row, { gap: 8, flexWrap: 'wrap', justifyContent: 'center' }]}>
          {EMOJIS.map(e => (
            <Pressable key={e || 'none'} onPress={() => { tap(); onChange({ ...s, emoji: e }); }}
              style={[st.swatch, { backgroundColor: s.emoji === e ? C.tealSoft : 'transparent', borderWidth: 1.5, borderColor: s.emoji === e ? C.teal : C.line }]}>
              {e ? <Text style={{ fontSize: 20 }}>{e}</Text> : <Text style={[st.bold, { color: C.ink }]}>{(name || '?').slice(0, 1)}</Text>}
            </Pressable>
          ))}
        </View>
      </View>

      {/* סטטיסטיקות */}
      <View style={st.card}>
        <Text style={st.h3}>הנסיעות שלי</Text>
        <View style={[st.row, { gap: 10, marginTop: 14 }]}>
          {[
            [String(s.stats.trips), 'נסיעות'],
            s.stats.minutes < 60 ? [String(s.stats.minutes), 'דקות'] : [String(Math.round(s.stats.minutes / 6) / 10), 'שעות'],
            [String(s.stats.friends.length), 'חברים'],
            [Object.entries(s.stats.cars).sort((a, b) => b[1] - a[1])[0]?.[0] ?? '–', 'קרון אהוב'],
          ].map(([v, l]) => (
            <View key={l} style={{ flex: 1, alignItems: 'center', backgroundColor: C.tealSoft, borderRadius: 16, paddingVertical: 12 }}>
              <Text style={[st.carNo, { textAlign: 'center', fontSize: 24, lineHeight: 28, color: C.teal }]}>{v}</Text>
              <Text style={[st.hint, { fontSize: 12 }]}>{l}</Text>
            </View>
          ))}
        </View>
        <Text style={[st.hint, { marginTop: 10 }]}>{s.stats.trips ? 'לחצו "הגעתי" בסוף כל נסיעה כדי לעדכן.' : 'בסוף הנסיעה לחצו "הגעתי" בכרטיס הנסיעה, והנתונים יתחילו להצטבר.'}</Text>
        {!!s.history?.length && (
          <View style={{ marginTop: 12 }}>
            <Text style={[st.label, { marginTop: 4 }]}>נסיעות אחרונות</Text>
            {s.history.slice(0, showAll ? 30 : 4).map((h, i) => (
              <Pressable key={i} onPress={() => { tap(); const n = nextTrip(h.from, h.to); if (n) onChange({ ...s, trip: n, car: 0, last: false, seatId: '', boarded: '', asked: '', load: 0, tags: [], joinedAt: Date.now() }); }} style={[st.rowItem, i === Math.min(s.history!.length, showAll ? 30 : 4) - 1 && { borderBottomWidth: 0 }]}>
                <Ionicons name="train-outline" size={18} color={C.teal} />
                <View style={{ flex: 1 }}>
                  <Text style={[st.body, st.bold]} numberOfLines={1}>{`${short(h.from)} ← ${short(h.to)}`}</Text>
                  <Text style={st.hint}>{`${String(h.date % 100).padStart(2, '0')}/${String(Math.floor(h.date / 100) % 100).padStart(2, '0')} · ${h.time} · ${h.min} דק׳${h.car > 0 ? ` · קרון ${h.car}` : h.car < 0 ? ' · הקרון האחרון' : ''}${h.friends ? ` · עם ${h.friends} חברים` : ''}`}</Text>
                </View>
              </Pressable>
            ))}
            {s.history.length > 4 && <Pressable onPress={() => { tap(); setShowAll(!showAll); }} hitSlop={6}><Text style={[st.hint, { color: C.teal, fontFamily: F.m, marginTop: 6 }]}>{showAll ? 'פחות' : `כל ${s.history.length} הנסיעות`}</Text></Pressable>}
          </View>
        )}
      </View>

      {/* קבוצה */}
      <View style={st.card}>
        <Text style={st.h3}>הקבוצה שלי</Text>
        <Pressable onPress={share} style={st.rowItem}>
          <Ionicons name="people" size={22} color={C.teal} />
          <View style={{ flex: 1 }}>
            <Text style={[st.body, st.bold, { letterSpacing: 2 }]}>{s.group}</Text>
            <Text style={st.hint}>שלחו את הקוד לחברים כדי שיצטרפו</Text>
          </View>
          <Ionicons name="share-outline" size={20} color={C.mut} />
        </Pressable>
        <Pressable onPress={leave} style={[st.rowItem, { borderBottomWidth: 0 }]}>
          <Ionicons name="exit-outline" size={22} color={C.red} />
          <Text style={[st.body, { flex: 1, color: C.red }]}>יציאה מהקבוצה</Text>
        </Pressable>
      </View>

      {/* מסלולים קבועים */}
      <View style={st.card}>
        <Text style={st.h3}>מסלולים קבועים</Text>
        <Text style={[st.hint, { marginTop: 4 }]}>מופיעים כקיצור כשבוחרים נסיעה</Text>
        <Pressable onPress={toggleFav} style={st.rowItem}>
          <Ionicons name={isFav ? 'star' : 'star-outline'} size={22} color={C.amber} />
          <Text style={[st.body, { flex: 1 }]}>{isFav ? 'המסלול הנוכחי שמור' : 'לשמור את המסלול הנוכחי'}: {short(s.trip.from)} ← {short(s.trip.to)}</Text>
        </Pressable>
        {s.favorites.map(f => (
          <View key={`${f.from}|${f.to}`} style={st.rowItem}>
            <Ionicons name="train-outline" size={20} color={C.teal} />
            <Text style={[st.body, { flex: 1 }]}>{short(f.from)} ← {short(f.to)}</Text>
            <Pressable hitSlop={10} onPress={() => { tap(); onChange({ ...s, favorites: s.favorites.filter(x => !(x.from === f.from && x.to === f.to)) }); }} accessibilityLabel="מחיקת מסלול">
              <Ionicons name="trash-outline" size={20} color={C.mut} />
            </Pressable>
          </View>
        ))}
      </View>

      {/* שפה */}
      <View style={st.card}>
        <Text style={st.h3}>שפה · Language</Text>
        <View style={[st.row, { gap: 8, marginTop: 12, flexWrap: 'wrap' }]}>
          {LANGS.map(l => <Chip key={l.v} label={l.label} on={LANG === l.v} onPress={() => l.v !== LANG && setLang(l.v)} />)}
        </View>
      </View>

      {/* נגישות */}
      <View style={st.card}>
        <Text style={st.h3}>נגישות</Text>
        <Text style={[st.hint, { marginTop: 4 }]}>החברים יראו שאתם צריכים עזרה בעלייה או בירידה</Text>
        <View style={[st.row, { gap: 8, marginTop: 12, flexWrap: 'wrap' }]}>
          {NEEDS.map(n => <Chip key={n.v || 'none'} label={n.label} icon={n.icon} on={s.need === n.v} onPress={() => onChange({ ...s, need: n.v })} />)}
        </View>
      </View>

      {/* התראות */}
      <View style={st.card}>
        <View style={st.between}>
          <View style={{ flex: 1 }}>
            <Text style={st.h3}>התראות</Text>
            <Text style={[st.hint, { marginTop: 4 }]}>כשחבר מתחבר או כותב, גם כשהאפליקציה ברקע</Text>
          </View>
          <Switch value={s.notify} trackColor={{ true: C.teal, false: C.off }} thumbColor="#fff"
            onValueChange={async v => { if (v) await askPermission(); onChange({ ...s, notify: v }); }} />
        </View>
      </View>

      {/* קול */}
      {canSpeak && (
        <View style={st.card}>
          <View style={st.between}>
            <View style={{ flex: 1 }}>
              <Text style={st.h3}>🔊 הקראה קולית</Text>
              <Text style={[st.hint, { marginTop: 4 }]}>האפליקציה תגיד בקול מתי לרדת, מתי עליתם, והודעות מהחברים – בשפה שבחרתם</Text>
            </View>
            <Switch value={!!s.voice} trackColor={{ true: C.teal, false: C.off }} thumbColor="#fff"
              onValueChange={v => { if (v) { unlockSpeech(); speak('הקראה קולית פועלת', true); } else stopSpeaking(); onChange({ ...s, voice: v }); }} />
          </View>
        </View>
      )}

      <LocationCard on={!!s.gps} onChange={v => onChange({ ...s, gps: v })} />

      {/* אודות */}
      <View style={st.card}>
        <Text style={st.h3}>פרטיות</Text>
        <Text style={[st.body, { color: C.mut, marginTop: 6 }]}>
          רק מי שיש לו את קוד הקבוצה רואה את השם והקרון שלך, וזה נמחק כשיוצאים מהאפליקציה. דיווחי עומס נשמרים בלי שם ובלי מזהה, כדי לבנות תמונת עומס כללית.
        </Text>
        {isDemo && <Text style={[st.hint, { marginTop: 10 }]}>האפליקציה במצב הדגמה. אף מידע לא נשלח לשרת.</Text>}
        <Pressable onPress={() => { tap(); setLegal(true); }} style={st.rowItem}>
          <Ionicons name="document-text-outline" size={22} color={C.teal} />
          <Text style={[st.body, { flex: 1 }]}>מדיניות פרטיות ותנאי שימוש</Text>
          <Ionicons name="chevron-back" size={18} color={C.mut} />
        </Pressable>
        <Pressable onPress={wipe} style={[st.rowItem, { borderBottomWidth: 0 }]}>
          <Ionicons name="trash-outline" size={22} color={C.red} />
          <Text style={[st.body, { flex: 1, color: C.red }]}>מחיקת כל הנתונים שלי</Text>
        </Pressable>
      </View>

      {/* משוב */}
      <View style={st.card}>
        <Text style={st.h3}>משהו לא עובד? רעיון?</Text>
        <Text style={[st.hint, { marginTop: 4 }]}>כל הודעה נקראת. בלי פרטים אישיים, בבקשה.</Text>
        <View style={[st.input, { marginTop: 10, alignItems: 'flex-start' }]}>
          <TextInput style={[st.inputText, { flex: 1, minHeight: 70 }]} value={fb} onChangeText={t => { setFb(t); setFbDone(''); }} multiline maxLength={1000}
            placeholder="למשל: המפה לא נטענה בתחנת…" placeholderTextColor={C.mut} textAlign={TA} />
        </View>
        <Pressable onPress={sendFb} disabled={!fb.trim()} style={[st.rowC, { gap: 8, marginTop: 10, alignSelf: 'flex-start', paddingVertical: 10, paddingHorizontal: 16, borderRadius: 12, backgroundColor: fb.trim() ? C.teal : C.off }]}>
          <Ionicons name="send" size={16} color="#fff" />
          <Text style={[st.body, st.bold, { color: '#fff' }]}>שליחה</Text>
        </Pressable>
        {!!fbDone && <Text style={[st.hint, { marginTop: 8, color: C.green }]}>{fbDone}</Text>}
      </View>
      <Legal open={legal} onClose={() => setLegal(false)} />
      <Text style={[st.hint, { textAlign: 'center', marginTop: 16 }]}>בקרון · גרסה {VERSION}</Text>
    </ScrollView>
  );
}
