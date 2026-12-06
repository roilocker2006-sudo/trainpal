import { useEffect, useMemo, useRef, useState } from 'react';
import { setVoice, speak } from '../voice';
import { Animated, Easing, Modal, Pressable, ScrollView, Share, View } from 'react-native';
import { Text } from '../T';
import Scene, { SKY, skyNow } from './Scene';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '../Icon';
import { Saved } from '../store';
import { Member, POKES, Poke, PokeKind, tripKey, useGroup } from '../useGroup';
import { F, TA, useT } from '../theme';
import { Avatar, Btn, IconName, Pulse, Toast, TripFields, buzz, countdownText, minutesUntil, short, tap } from '../ui';
import { Departure, learnedPoints, savePoint, suggestCar, useDeparture } from '../gps';
import { notify } from '../notify';
import { inviteUrl } from '../invite';
import { RTL, tr } from '../i18n';
import { fmt, progress, trainStops, ymd } from '../timetable';
import TrainTab from './Train';
import { seatName } from './Car';
import ChatTab from './Chat';
import ProfileTab from './Profile';

type Tab = 'train' | 'chat' | 'me';

const pubTrip = ({ then: _t, ...t }: Saved['trip']) => t; // ההחלפה נשארת רק במכשיר

export default function MainScreen({ s, onChange, onReset }: { s: Saved; onChange: (s: Saved) => void; onReset: () => void }) {
  const { st, C } = useT();
  const me: Member = useMemo(() => ({
    id: s.id, name: s.name, color: s.color, car: s.car, note: s.note, load: s.load, floor: s.floor, need: s.need, cars: s.cars, emoji: s.emoji, seat: s.seat, approx: s.approx, meet: s.meet, meetTs: s.meetTs, seatId: s.seatId, last: s.last, dl: s.dl, dlTs: s.dlTs, tags: s.tags, lt: s.lt, ...pubTrip(s.trip),
  }), [s]);
  const { members, feed, messages, connected, send, poke, sendPoke, clearPoke } = useGroup(s.group, me);
  const [focus, setFocus] = useState<number | null>(null);
  const [friend, setFriend] = useState<Member | null>(null);
  const [summary, setSummary] = useState<{ minutes: number; friends: string[]; car: number } | null>(null);
  const [, tick] = useState(0);
  const stops = useMemo(() => (s.trip.train ? trainStops(s.trip.train, s.trip.from, s.trip.to) : []), [s.trip.train, s.trip.from, s.trip.to]);
  const delay = useMemo(() => {
    const d = Object.values(members).filter(m => tripKey(m) === tripKey(s.trip) && (m.car > 0 || m.last) && m.dlTs && Date.now() - m.dlTs < 600000).map(m => m.dl ?? 0).sort((a, b) => a - b);
    return d.length ? d[d.length >> 1] : 0;
  }, [members, s.trip]);
  const prog = s.trip.train && stops.length ? progress(stops, +s.trip.train.split('@')[1], delay) : null;
  useEffect(() => { setVoice(!!s.voice); }, [s.voice]);
  useEffect(() => { const t = setInterval(() => tick(x => x + 1), 30000); return () => clearInterval(t); }, []);
  useEffect(() => { if (poke) buzz(); }, [poke?.id]);

  // GPS: מזהה שהרכבת יצאה ומציע קרון לפי המקום שבו עמדתם על הרציף
  const tk = tripKey(s.trip);
  const nextStation = stops[1]?.name ?? s.trip.to;
  const until = minutesUntil(s.trip.time);
  const [depart, setDepart] = useState<(Departure & { suggest: ReturnType<typeof suggestCar> }) | null>(null);
  useDeparture({
    enabled: !!s.gps && s.boarded !== tk && until !== null && until <= 25 && until >= -20,
    from: s.trip.from, next: nextStation, key: tk,
    onDepart: async d => {
      const pts = await learnedPoints(s.trip.from, nextStation);
      const sug = suggestCar(pts, d.offset, d.acc);
      buzz();
      if (sug) {
        // זיהוי אוטומטי – בלי לשאול. אם זה לא נכון, לחיצה על הקרון הנכון מתקנת ומלמדת
        const car = sug.cars[0];
        if (sug.sure) savePoint(s.trip.from, nextStation, { offset: d.offset, car }, d.acc);
        try { localStorage.setItem('karon-dep', JSON.stringify({ tk, from: s.trip.from, next: nextStation, offset: d.offset, acc: d.acc, auto: !sug.sure, at: Date.now() })); } catch {}
        onChange({ ...s, car, last: false, boarded: tk, approx: !sug.sure, seatId: s.car === car ? s.seatId : '' });
        setAuto(car); setTab('train');
        notify('עליתם לרכבת 🚆', `זיהינו שאתם בקרון ${car}`);
        speak(`עליתם לרכבת. אתם בקרון ${car}`);
        return;
      }
      setDepart({ ...d, suggest: null });
      notify('עליתם לרכבת 🚆', 'פעם ראשונה בתחנה הזו – לחיצה אחת על הקרון מלמדת את האפליקציה');
      speak('עליתם לרכבת! באיזה קרון אתם?');
    },
  });
  const [auto, setAuto] = useState(0);
  useEffect(() => { if (!auto) return; const t = setTimeout(() => setAuto(0), 9000); return () => clearTimeout(t); }, [auto]);
  const confirmBoard = (car: number, last = false) => {
    if (depart && !last) savePoint(s.trip.from, nextStation, { offset: depart.offset, car }, depart.acc);
    // לזכור את נקודת היציאה: אם בבדיקה יתברר שזה קרון אחר – נלמד את הנכון
    if (depart && !last) { try { localStorage.setItem('karon-dep', JSON.stringify({ tk, from: s.trip.from, next: nextStation, offset: depart.offset, acc: depart.acc })); } catch {} }
    onChange({ ...s, car, last, boarded: tk, approx: false, seatId: s.car === car && !last ? s.seatId : '' });
    setDepart(null);
  };

  // סיום נסיעה: סיכום + עדכון סטטיסטיקות
  const arrive = () => {
    buzz();
    const minutes = Math.max(1, Math.min(600, Math.round((Date.now() - s.joinedAt) / 60000)));
    const friends = Object.values(members).filter(m => m.id !== s.id && tripKey(m) === tripKey(s.trip)).map(m => m.name);
    const st0 = s.stats;
    const cars = s.car > 0 ? { ...st0.cars, [s.car]: (st0.cars[s.car] ?? 0) + 1 } : st0.cars;
    onChange({
      ...s, load: 0, note: '', seat: false, approx: false, meet: 0, meetTs: 0, seatId: '', last: false, car: 0, boarded: '', asked: '', joinedAt: Date.now(),
      stats: { trips: st0.trips + 1, minutes: st0.minutes + minutes, friends: Array.from(new Set([...st0.friends, ...friends])).slice(-100), cars },
      history: [{ from: s.trip.from, to: s.trip.to, time: s.trip.time, date: s.trip.train ? +s.trip.train.split('@')[1] : ymd(new Date()), car: s.last ? -1 : s.car, min: minutes, friends: friends.length }, ...(s.history ?? [])].slice(0, 30),
    });
    setSummary({ minutes, friends, car: s.car });
  };
  // שעון מעורר: מתקרבים ליעד – רטט והתראה פעם אחת לכל נסיעה
  const getOff = !!prog && prog.state === 'riding' && prog.next.name === s.trip.to && prog.left <= 3 && (s.car > 0 || !!s.last);
  const alerted = useRef('');
  useEffect(() => {
    if (!getOff || alerted.current === tk) return;
    alerted.current = tk; buzz();
    notify(`יורדים בתחנה הבאה 🔔`, `${short(s.trip.to)} בעוד כ-${Math.max(1, prog!.left)} דק׳. לא לשכוח כלום!`);
    speak(s.trip.then ? `יורדים בתחנה הבאה – ${short(s.trip.to)}, ומחליפים לרכבת של ${s.trip.then.time}` : `יורדים בתחנה הבאה – ${short(s.trip.to)}!`);
  }, [getOff, tk]);
  // תזכורת: 10 דקות לפני שהרכבת יוצאת (פעם אחת לכל נסיעה, רק אם עוד לא עליתם)
  const reminded = useRef('');
  const soon = until !== null && until <= 10 && until >= 1 && s.car === 0 && !s.last && s.boarded !== tk;
  useEffect(() => {
    if (!soon || reminded.current === tk) return;
    reminded.current = tk; buzz();
    notify(`הרכבת שלך יוצאת בעוד ${until} דק׳ 🚆`, `${s.trip.time} מ${short(s.trip.from)} ל${short(s.trip.to)}`);
    speak(`הרכבת שלך יוצאת בעוד ${until} דקות`);
  }, [soon, tk]);
  const [tab, setTab] = useState<Tab>('train');
  const [seen, setSeen] = useState(0);
  const [draft, setDraft] = useState('');
  const [editTrip, setEditTrip] = useState(false);

  // התראות ורטט על אירועים חדשים
  useEffect(() => {
    const f = feed[0];
    if (!f) return;
    if (f.kind === 'join' || f.kind === 'msg') buzz();
    if (s.notify && (f.kind === 'join' || f.kind === 'msg')) notify(f.kind === 'join' ? 'חבר עלה לרכבת 🚆' : 'הודעה חדשה', f.text);
    if (f.kind === 'msg' || f.kind === 'join') speak(f.text);
  }, [feed[0]?.id]);

  const unread = tab === 'chat' ? 0 : messages.filter(m => m.from !== s.id).length - seen;
  useEffect(() => { if (tab === 'chat') setSeen(messages.filter(m => m.from !== s.id).length); }, [tab, messages.length]);

  const share = () => {
    const url = inviteUrl(s.group, s.name, s.trip);
    const msg = `🚆 ${tr('בואו נשב יחד ברכבת!')}\n${s.trip.time} · ${tr(s.trip.from)} ${RTL ? '←' : '→'} ${tr(s.trip.to)}\n${tr('לחצו להצטרפות:')} ${url}`;
    Share.share({ message: msg }).catch(() => {});
  };
  const openChat = (text?: string) => { if (text) setDraft(text); setTab('chat'); };

  const header = (
    <>
      {/* כותרת וכרטיס נסיעה */}
        <LinearGradient colors={SKY[skyNow()]} style={[st.header, tab !== 'train' && { paddingBottom: 16 }]}>
          <View style={st.between}>
            <View style={st.glass}>
              <Pulse on={connected} />
              <Text style={st.glassText}>{connected ? 'שידור חי' : 'מתחבר…'}</Text>
            </View>
            <Pressable onPress={share} style={st.glass} accessibilityLabel="שליחת קוד הקבוצה לחברים">
              <Text style={st.codeText}>{s.group}</Text>
              <Ionicons name="share-outline" size={18} color="#fff" />
            </Pressable>
          </View>
          <Scene />
  
          {tab === 'train' ? (
            <View style={st.ticket}>
              {!!s.trip.train && (
                <View style={[st.rowC, { gap: 6, marginBottom: 8 }]}>
                  <View style={[st.timeChip, { marginHorizontal: 0 }]}><Ionicons name="train" size={13} color={C.teal} /><Text style={[st.timeText, { fontSize: 13 }]}>רכבת {s.trip.train.split('@')[0]}</Text></View>
                  <Text style={[st.hint, { fontSize: 12 }]}>לפי לוח הזמנים הרשמי</Text>
                </View>
              )}
              {/* כמו כרטיס עלייה למטוס: שעות גדולות, התחנות מתחת */}
              <View style={[st.rowC, { gap: 10 }]}>
                <View style={{ flex: 1 }}>
                  <Text style={[st.tTime, { textAlign: TA }]}>{s.trip.time}</Text>
                  <Text style={[st.tStation, { textAlign: TA }]} numberOfLines={2}>{short(s.trip.from)}</Text>
                </View>
                <View style={{ alignItems: 'center', paddingBottom: 18 }}>
                  <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: C.tile, alignItems: 'center', justifyContent: 'center' }}>
                    <Ionicons name="train" size={16} color={C.ink} />
                  </View>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[st.tTime, { textAlign: TA === 'right' ? 'left' : 'right', color: s.trip.arr ? C.ink : C.off }]}>{s.trip.arr || '--:--'}</Text>
                  <Text style={[st.tStation, { textAlign: TA === 'right' ? 'left' : 'right' }]} numberOfLines={2}>{short(s.trip.to)}</Text>
                </View>
              </View>
              {prog ? (
                <View style={{ marginTop: 14 }}>
                  <View style={{ height: 6, borderRadius: 3, backgroundColor: C.tealLine, justifyContent: 'center' }}>
                    <View style={{ position: 'absolute', [TA]: 0, top: 0, bottom: 0, width: `${Math.round((prog.state === 'riding' ? prog.pct : prog.state === 'arrived' ? 1 : 0) * 100)}%`, backgroundColor: C.teal, borderRadius: 3 }} />
                    <View style={{ position: 'absolute', [TA]: `${Math.round((prog.state === 'riding' ? prog.pct : prog.state === 'arrived' ? 1 : 0) * 92)}%`, width: 26, height: 26, borderRadius: 13, backgroundColor: C.teal, alignItems: 'center', justifyContent: 'center', borderWidth: 3, borderColor: C.card }}>
                      <Ionicons name="train" size={12} color="#fff" />
                    </View>
                  </View>
                  <Text style={[st.hint, { alignSelf: 'center', textAlign: 'center', marginTop: 12, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 14, overflow: 'hidden', backgroundColor: prog.state === 'arrived' || getOff ? C.mineBg : C.tealSoft, color: prog.state === 'arrived' || getOff ? C.coral : C.teal, fontFamily: F.b }]}>
                    {prog.state === 'before' ? (prog.mins > 60 ? `יוצאת בעוד ${Math.floor(prog.mins / 60)} ש׳ ${prog.mins % 60} דק׳` : prog.mins > 0 ? `יוצאת בעוד ${prog.mins} דק׳` : 'יוצאת עכשיו!')
                      : getOff ? `🔔 יורדים בתחנה הבאה – ${short(s.trip.to)}!`
                      : prog.state === 'riding' ? `התחנה הבאה: ${short(prog.next.name)} · ${fmt(prog.next.min + delay)} · עוד ${prog.left} דק׳ ליעד`
                      : 'הגעתם ליעד? לחצו "הגעתי" 🏁'}
                    {delay >= 2 && prog.state !== 'arrived' ? ` · ⏱️ מאחרת ${delay} דק׳ (לפי נוסעים)` : ''}
                  </Text>
                </View>
              ) : (
                <>
                  <View style={[st.rowC, { marginTop: 12 }]}>
                    <View style={st.routeDot} />
                    <View style={st.routeLine} />
                    <View style={st.timeChip}><Ionicons name="time-outline" size={14} color={C.teal} /><Text style={st.timeText}>{s.trip.time}</Text></View>
                    <View style={st.routeLine} />
                    <View style={[st.routeDot, { backgroundColor: C.teal }]} />
                  </View>
                  {!!countdownText(s.trip.time) && <Text style={[st.hint, { textAlign: 'center', marginTop: 8, color: C.teal, fontFamily: F.m }]}>{countdownText(s.trip.time)}</Text>}
                </>
              )}
              <View>
                <View style={st.perf} />
                <View style={[st.notch, { left: -29, top: 3, backgroundColor: SKY[skyNow()][1] }]} />
                <View style={[st.notch, { right: -29, top: 3, backgroundColor: SKY[skyNow()][1] }]} />
              </View>
              <View style={st.between}>
                <Text style={st.meta}>הקרון שלך: <Text style={{ fontFamily: F.x, color: C.coral, fontSize: 16 }}>{s.last ? 'האחרון' : s.car || 'עוד לא עלית'}</Text>{s.floor ? (s.floor === 2 ? ' · עליונה' : ' · תחתונה') : ''}</Text>
                <View style={[st.rowC, { gap: 14 }]}>
                  <Pressable onPress={arrive} hitSlop={10} style={[st.rowC, { gap: 4 }]}>
                    <Ionicons name="flag" size={16} color={C.coral} />
                    <Text style={[st.meta, { color: C.coral, fontFamily: F.m }]}>הגעתי</Text>
                  </Pressable>
                  <Pressable onPress={() => setEditTrip(true)} hitSlop={10} style={[st.rowC, { gap: 4 }]}>
                    <Ionicons name="swap-horizontal" size={16} color={C.teal} />
                    <Text style={[st.meta, { color: C.teal, fontFamily: F.m }]}>החלפה</Text>
                  </Pressable>
                </View>
              </View>
            </View>
          ) : (
            <Text style={[st.heroTitle, { fontSize: 26, lineHeight: 30, marginTop: 14 }]}>{tab === 'chat' ? 'צ׳אט הקבוצה' : 'הפרופיל שלי'}</Text>
          )}
        </LinearGradient>
  
      </>
  );

  return (
    <View style={{ flex: 1 }}>
      <Toast item={tab === 'chat' && feed[0]?.kind === 'msg' ? undefined : feed[0]} />

      {tab !== 'train' && header}
      <FadeIn key={tab}>
        {tab === 'train' && <TrainTab header={header} focus={focus} setFocus={setFocus} onFriend={setFriend} s={s} onChange={onChange} members={members} feed={feed} share={share} openChat={openChat} onEditTrip={() => setEditTrip(true)} />}
        {tab === 'chat' && <ChatTab messages={messages} meId={s.id} send={send} draft={draft} clearDraft={() => setDraft('')} />}
        {tab === 'me' && <ProfileTab s={s} onChange={onChange} share={share} leave={() => onChange({ ...s, group: '' })} reset={onReset} />}
      </FadeIn>

      {/* לשוניות */}
      <View style={st.tabs}>
        {([['train', 'הרכבת', 'train'], ['chat', 'צ׳אט', 'chatbubbles'], ['me', 'פרופיל', 'person-circle']] as [Tab, string, IconName][]).map(([k, label, icon]) => {
          const on = tab === k;
          return (
            <Pressable key={k} onPress={() => { tap(); setTab(k); }} style={[st.tab, on && { backgroundColor: C.coral }]} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={tr(label)}>
              <View>
                <Ionicons name={(on ? icon : `${icon}-outline`) as IconName} size={21} color={on ? '#fff' : 'rgba(255,255,255,.7)'} />
                {k === 'chat' && unread > 0 && <View style={[st.badge, { top: -6, right: -10, borderWidth: 2, borderColor: on ? C.coral : C.deep }]}><Text style={st.badgeText}>{unread}</Text></View>}
              </View>
              {on && <Text style={[st.tabText, { color: '#fff', fontFamily: F.b }]}>{label}</Text>}
            </Pressable>
          );
        })}
      </View>

      <PokeOverlay poke={poke} onDone={clearPoke} />
      {!!auto && (
        <View pointerEvents="none" style={{ position: 'absolute', bottom: 108, left: 16, right: 16, flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#0c1f22', borderRadius: 18, paddingHorizontal: 16, paddingVertical: 12, shadowColor: '#000', shadowOpacity: .25, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 8 }}>
          <Text style={{ fontSize: 20 }}>📍</Text>
          <View style={{ flex: 1 }}>
            <Text style={{ fontFamily: F.b, fontSize: 15, color: '#fff' }}>{`זיהינו: אתם בקרון ${auto}`}</Text>
            <Text style={{ fontFamily: F.r, fontSize: 12, color: 'rgba(255,255,255,.75)' }}>לא נכון? לחצו על הקרון שלכם בציור</Text>
          </View>
        </View>
      )}

      <Modal visible={!!depart} transparent animationType="slide" onRequestClose={() => setDepart(null)}>
        {depart && <DepartSheet train={s.trip.train?.split('@')[0]} suggest={depart.suggest} friends={Object.values(members).filter(m => m.id !== s.id && tripKey(m) === tk)}
          maxCar={Math.max(8, s.cars || 0, ...Object.values(members).map(m => m.car))} onPick={confirmBoard} onLater={() => { onChange({ ...s, boarded: tk }); setDepart(null); }} />}
      </Modal>

      <Modal visible={!!friend} transparent animationType="fade" onRequestClose={() => setFriend(null)}>
        {friend && <FriendSheet m={friend} myTrip={s.trip} sameTrain={tripKey(friend) === tripKey(s.trip)} onClose={() => setFriend(null)}
          onPoke={k => { sendPoke(friend.id, k); setFriend(null); }}
          onShow={() => { setFocus(friend.car); setTab('train'); setFriend(null); }} />}
      </Modal>

      <Modal visible={!!summary} transparent animationType="fade" onRequestClose={() => setSummary(null)}>
        {summary && <Summary {...summary} stats={s.stats} onNew={() => { setSummary(null); setEditTrip(true); }} onClose={() => setSummary(null)} />}
      </Modal>

      <Modal visible={editTrip} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setEditTrip(false)}>
        <EditTrip s={s} onSave={n => { onChange(n); setEditTrip(false); }} onCancel={() => setEditTrip(false)} />
      </Modal>
    </View>
  );
}

function EditTrip({ s, onSave, onCancel }: { s: Saved; onSave: (s: Saved) => void; onCancel: () => void }) {
  const { st, C } = useT();
  const [t, setT] = useState(s.trip);
  const [cars, setCars] = useState(s.cars);
  return (
    <ScrollView style={{ backgroundColor: C.card }} contentContainerStyle={{ padding: 20, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
      <View style={st.between}>
        <Text style={st.h1}>החלפת רכבת</Text>
        <Pressable onPress={onCancel} hitSlop={12}><Ionicons name="close" size={26} color={C.ink} /></Pressable>
      </View>
      <TripFields trip={t} onChange={setT} favorites={s.favorites} cars={cars} onCars={setCars} />
      <Btn label="שמירה" icon="checkmark" onPress={() => t.from !== t.to && onSave({ ...s, trip: t, cars, car: 0, last: false, seatId: '', boarded: '', asked: '', load: 0, joinedAt: Date.now() })} />
    </ScrollView>
  );
}

// "עליתם לרכבת!" – הצעה לקרון לפי GPS + החברים, ולחיצה אחת לאישור
function DepartSheet({ train, suggest, friends, maxCar, onPick, onLater }: { train?: string; suggest: { cars: number[]; sure: boolean } | null; friends: Member[]; maxCar: number; onPick: (car: number, last?: boolean) => void; onLater: () => void }) {
  const { st, C } = useT();
  const byCar = new Map<number, Member[]>();
  friends.filter(f => !f.last && f.car > 0).forEach(f => byCar.set(f.car, [...(byCar.get(f.car) ?? []), f]));
  return (
    <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,.5)', justifyContent: 'flex-end' }}>
      <View style={[st.card, { borderBottomLeftRadius: 0, borderBottomRightRadius: 0, paddingBottom: 36, marginTop: 0 }]}>
        <Text style={[st.h1, { textAlign: 'center' }]}>עליתם לרכבת{train ? ` ${train}` : ''}! 🚆</Text>
        <Text style={[st.body, { textAlign: 'center', marginTop: 4 }]}>באיזה קרון אתם?</Text>
        {!suggest && <Text style={[st.hint, { textAlign: 'center', marginTop: 4 }]}>פעם ראשונה שעולים כאן עם בקרון. לחיצה אחת מלמדת את האפליקציה, ומהפעם הבאה הקרון יזוהה לבד</Text>}

        {suggest && (
          <View style={{ marginTop: 16 }}>
            <Text style={[st.label, { marginTop: 0 }]}>📍 לפי המקום שבו עליתם{suggest.sure ? '' : ' (הערכה)'}</Text>
            <View style={[st.row, { gap: 10 }]}>
              {suggest.cars.map((n, i) => (
                <Pressable key={n} onPress={() => { tap(); onPick(n); }} style={({ pressed }) => [{ flex: 1, minHeight: 64, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: i === 0 ? C.teal : C.tealSoft }, pressed && { opacity: .85 }]}>
                  <Text style={{ fontFamily: F.x, fontSize: 22, color: i === 0 ? '#fff' : C.teal }}>קרון {n}</Text>
                </Pressable>
              ))}
            </View>
          </View>
        )}

        {byCar.size > 0 && (
          <View style={{ marginTop: 14 }}>
            <Text style={[st.label, { marginTop: 0 }]}>👥 עם החברים</Text>
            <View style={[st.row, { gap: 8, flexWrap: 'wrap' }]}>
              {[...byCar.entries()].map(([n, ms]) => (
                <Pressable key={n} onPress={() => { tap(); onPick(n); }} style={[st.chip, st.rowC, { gap: 6 }]}>
                  <Avatar m={ms[0]} size={22} />
                  <Text style={st.chipText}>קרון {n} · {ms.map(m => m.name).join(', ')}</Text>
                </Pressable>
              ))}
            </View>
          </View>
        )}

        <Text style={[st.label, { marginTop: 14 }]}>{suggest || byCar.size ? 'או בחרו' : 'בחרו קרון'}</Text>
        <View style={[st.row, { gap: 8, flexWrap: 'wrap' }]}>
          {Array.from({ length: maxCar }, (_, i) => i + 1).map(n => (
            <Pressable key={n} onPress={() => { tap(); onPick(n); }} style={[st.chip, { minWidth: 44, justifyContent: 'center' }]}><Text style={st.chipText}>{n}</Text></Pressable>
          ))}
          <Pressable onPress={() => { tap(); onPick(maxCar, true); }} style={st.chip}><Text style={st.chipText}>הקרון האחרון</Text></Pressable>
        </View>
        {!suggest && <Text style={[st.hint, { marginTop: 10 }]}>עוד אין מספיק נתונים מהתחנה הזו. כל אישור שלכם עוזר לאפליקציה להציע בפעם הבאה.</Text>}
        <Pressable onPress={onLater} style={{ padding: 12, alignItems: 'center', marginTop: 4 }}><Text style={[st.body, { color: C.mut }]}>לא עכשיו</Text></Pressable>
      </View>
    </View>
  );
}

// גיליון פעולות על חבר: נפנוף, קריאה לקרון, שמירת מקום
function FriendSheet({ m, myTrip, sameTrain, onClose, onPoke, onShow }: { m: Member; myTrip: Saved['trip']; sameTrain: boolean; onClose: () => void; onPoke: (k: PokeKind) => void; onShow: () => void }) {
  const { st, C } = useT();
  return (
    <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,.45)', justifyContent: 'flex-end' }} onPress={onClose}>
      <Pressable style={[st.card, { borderBottomLeftRadius: 0, borderBottomRightRadius: 0, paddingBottom: 40, marginTop: 0 }]} onPress={() => {}}>
        <View style={{ alignItems: 'center' }}>
          <View style={{ width: 40, height: 5, borderRadius: 3, backgroundColor: C.line, marginBottom: 16 }} />
          <Avatar m={m} size={72} badges />
          <Text style={[st.h1, { marginTop: 10, textAlign: 'center' }]}>{m.name}</Text>
          <Text style={[st.hint, { textAlign: 'center' }]}>
            {sameTrain && (m.from !== myTrip.from || m.to !== myTrip.to) ? `${short(m.from)} ← ${short(m.to)} · ` : ''}{sameTrain ? `${m.last ? 'הקרון האחרון' : (m.car ? `${m.approx ? 'בערך ' : ''}קרון ${m.car}` : 'עוד לא עלה/תה לרכבת')}${m.floor ? (m.floor === 2 ? ' · קומה עליונה' : ' · קומה תחתונה') : ''}${m.seatId ? ` · ${seatName(m.seatId)}` : ''}${m.seat ? ' · יש מקום פנוי לידו/ה' : ''}` : `${short(m.from)} ← ${short(m.to)}, ${m.time}`}
          </Text>
          {!!m.note && <Text style={[st.body, { textAlign: 'center', marginTop: 6 }]}>“{m.note}”</Text>}
        </View>
        <View style={[st.row, { flexWrap: 'wrap', gap: 10, marginTop: 20 }]}>
          {(Object.keys(POKES) as PokeKind[]).map(k => (
            <Pressable key={k} onPress={() => { tap(); onPoke(k); }} style={({ pressed }) => [st.seg, { flexBasis: '47%', flexGrow: 1, minHeight: 64, flexDirection: 'column', gap: 2 }, pressed && { backgroundColor: C.tealSoft }]}>
              <Text style={{ fontSize: 24 }}>{POKES[k].icon}</Text>
              <Text style={[st.segText, { fontSize: 14 }]}>{POKES[k].label}</Text>
            </Pressable>
          ))}
        </View>
        {sameTrain && (m.car > 0 || m.last) && <Btn label={`הראו לי את קרון ${m.car}`} icon="locate" onPress={onShow} />}
      </Pressable>
    </Pressable>
  );
}

// אימוג'י גדול שעף על המסך כשחבר מנפנף / קורא לך
function PokeOverlay({ poke, onDone }: { poke: Poke | null; onDone: () => void }) {
  const { st, C } = useT();
  const a = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!poke) return;
    a.setValue(0);
    Animated.timing(a, { toValue: 1, duration: 2600, easing: Easing.out(Easing.quad), useNativeDriver: true }).start(() => onDone());
  }, [poke?.id]);
  if (!poke) return null;
  const P = POKES[poke.kind];
  return (
    <View pointerEvents="none" style={{ position: 'absolute', inset: 0, alignItems: 'center', justifyContent: 'center', zIndex: 20 } as object}>
      <Animated.View style={{ alignItems: 'center', opacity: a.interpolate({ inputRange: [0, .1, .8, 1], outputRange: [0, 1, 1, 0] }), transform: [{ translateY: a.interpolate({ inputRange: [0, 1], outputRange: [60, -80] }) }, { scale: a.interpolate({ inputRange: [0, .15, 1], outputRange: [.4, 1.15, 1] }) }] }}>
        <Text style={{ fontSize: 96 }}>{P.icon}</Text>
        <View style={[st.toast, { position: 'relative', top: 0, left: 0, right: 0, marginTop: 8 }]}>
          <Avatar m={poke} size={32} />
          <Text style={[st.body, { fontFamily: F.b }]}>{poke.name} {P.text(0).replace('קרון 0', 'הקרון שלו/ה')}</Text>
        </View>
      </Animated.View>
    </View>
  );
}

// סיכום נסיעה
function Summary({ minutes, friends, car, stats, onNew, onClose }: { minutes: number; friends: string[]; car: number; stats: Saved['stats']; onNew: () => void; onClose: () => void }) {
  const { st, C } = useT();
  const pop = useRef(new Animated.Value(0)).current;
  useEffect(() => { Animated.spring(pop, { toValue: 1, friction: 6, useNativeDriver: true }).start(); }, []);
  const conf = ['🎉', '✨', '🚆', '🎊', '⭐'];
  return (
    <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,.5)', justifyContent: 'center', padding: 20 }}>
      <Animated.View style={[st.card, { alignItems: 'center', paddingVertical: 28, transform: [{ scale: pop }] }]}>
        <View style={[st.row, { gap: 6 }]}>{conf.map((c, i) => <Text key={i} style={{ fontSize: 26, transform: [{ rotate: `${(i - 2) * 12}deg` }] }}>{c}</Text>)}</View>
        <Text style={[st.h1, { marginTop: 10, textAlign: 'center' }]}>הגעת! נסיעה טובה הייתה</Text>
        <View style={[st.row, { gap: 10, marginTop: 20, alignSelf: 'stretch' }]}>
          {[[`${minutes}`, 'דקות'], [car ? `${car}` : '–', 'קרון'], [`${friends.length}`, 'חברים איתך']].map(([v, l]) => (
            <View key={l} style={{ flex: 1, alignItems: 'center', backgroundColor: C.tealSoft, borderRadius: 16, paddingVertical: 12 }}>
              <Text style={[st.carNo, { textAlign: 'center', fontSize: 28, color: C.teal }]}>{v}</Text>
              <Text style={st.hint}>{l}</Text>
            </View>
          ))}
        </View>
        {friends.length > 0 && <Text style={[st.body, { marginTop: 14, textAlign: 'center' }]}>נסעת עם {friends.join(', ')}</Text>}
        <Text style={[st.hint, { marginTop: 10, textAlign: 'center' }]}>סה״כ {stats.trips} נסיעות · {stats.minutes < 60 ? `${stats.minutes} דק׳` : `${Math.round(stats.minutes / 6) / 10} שעות`} ברכבת</Text>
        <View style={{ alignSelf: 'stretch' }}>
          <Btn label="נסיעה חדשה" icon="train" onPress={onNew} />
          <Pressable onPress={onClose} style={{ padding: 14, alignItems: 'center' }}><Text style={[st.body, { color: C.mut }]}>סגירה</Text></Pressable>
        </View>
      </Animated.View>
    </View>
  );
}

/** מעבר חלק בין הלשוניות: המסך החדש מופיע בעדינות ועולה קצת */
function FadeIn({ children }: { children: React.ReactNode }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => { Animated.timing(v, { toValue: 1, duration: 220, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start(); }, []);
  return <Animated.View style={{ flex: 1, opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }] }}>{children}</Animated.View>;
}
