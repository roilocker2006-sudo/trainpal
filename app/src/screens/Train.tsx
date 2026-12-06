import { tr } from '../i18n';
import { useEffect, useRef, useState } from 'react';
import { Animated, Modal, Pressable, ScrollView, Share, View, useWindowDimensions } from 'react-native';
import { Text, TextInput } from '../T';
import { Ionicons } from '../Icon';
import { Saved } from '../store';
import { FeedItem, Floor, Member, tripKey, Trip } from '../useGroup';
import { useIsDemo } from '../live';
import CarView, { floorOfSeat, seatName } from './Car';
import CountCars from './Count';
import TrainMap from './TrainMap';
import LiveMap from './LiveMap';
import Journey, { Pick } from './Journey';
import { fmt, progress, toMin, trainStops, ymd } from '../timetable';
import NextTrip from './NextTrip';
import Board from './Board';
import SideTrain from './SideTrain';
import { CONF_TEXT, TAGS, bestLoad, carTags, confOf, tagInfo, useCrowd } from '../crowd';
import { askLocation, savePoint, useMyPos } from '../gps';
import { usePlatform } from '../platform';
import PlatformCard from './PlatformCard';
import { framed } from '../live';
import { F, TA, useT } from '../theme';
import { InstallHint } from '../ui';
import { Avatar, Btn, DemoBadge, NEEDS, PopIn, carLoad, kindColor, kindIcon, hhmm, loads, minutesUntil, short, tap } from '../ui';

type Props = { header: React.ReactNode; focus: number | null; setFocus: (n: number | null) => void; onFriend: (m: Member) => void; s: Saved; onChange: (s: Saved) => void; members: Record<string, Member>; feed: FeedItem[]; share: () => void; openChat: (text?: string) => void; onEditTrip: () => void };

export default function TrainTab({ header, focus, setFocus, onFriend, s, onChange, members, feed, share, openChat, onEditTrip }: Props) {
  const { st, C } = useT();
  const isDemo = useIsDemo(s.group);
  const L = loads(C);
  const [note, setNote] = useState(s.note);
  const [help, setHelp] = useState(false);
  const [openCar, setOpenCar] = useState<number | null>(null);
  const [counting, setCounting] = useState(false);
  const [boardAt, setBoardAt] = useState<string | null>(null);
  const { width } = useWindowDimensions();

  useEffect(() => { if (focus == null) return; const t = setTimeout(() => setFocus(null), 2500); return () => clearTimeout(t); }, [focus]);

  const all = Object.values(members);
  const onMyTrain = all.filter(m => tripKey(m) === tripKey(s.trip));
  // אורך הרכבת: מה שמישהו בקבוצה יודע, אחרת לומדים מהקרון הכי רחוק שדווח
  const known = Math.max(0, ...onMyTrain.map(m => m.cars || 0));
  const maxCar = Math.max(1, ...onMyTrain.filter(m => !m.last).map(m => m.car));
  const inCar = !!s.last || s.car > 0; // עד שעולים לקרון – לא מופיעים באף קרון
  const anyLast = onMyTrain.some(m => m.last);
  const unknown = !known;
  const cars = known ? Math.max(known, maxCar) : Math.max(4, maxCar + (anyLast ? 1 : 0));
  const carOf = (m: Member) => (m.last ? cars : m.car);
  const myCar = s.last ? cars : s.car;
  const others = all.filter(m => m.id !== s.id && tripKey(m) !== tripKey(s.trip));
  const friends = all.filter(m => m.id !== s.id);
  const notes = onMyTrain.filter(m => m.note && m.id !== s.id);
  const needs = onMyTrain.filter(m => m.need && m.id !== s.id);
  const byCar = (n: number) => onMyTrain.filter(m => carOf(m) === n);
  // עוד לא ברכבת? לפני שנכנסים לקרון – לוודא שבאמת עלו (ולא רק מסתכלים על המושבים)
  const [more, setMore] = useState(false);
  const [allFeed, setAllFeed] = useState(false);
  const [confirm, setConfirm] = useState<{ n: number; last: boolean; go: () => void } | null>(null);
  const guard = (n: number, last: boolean, go: () => void) => (inCar ? go() : setConfirm({ n, last, go }));
  const pickCar = (n: number, approx = false) => guard(n, false, () => pickCar0(n, approx));
  const pickLast = () => guard(cars, true, pickLast0);
  const pickCar0 = (n: number, approx = false) => { tap(); onChange({ ...s, car: n, last: false, approx, load: myCar === n ? s.load : 0, seatId: myCar === n ? s.seatId : '', tags: myCar === n ? s.tags : [] }); };
  const pickLast0 = () => { tap(); onChange({ ...s, last: true, car: cars, approx: false, load: myCar === cars ? s.load : 0, seatId: myCar === cars ? s.seatId : '', tags: myCar === cars ? s.tags : [] }); };
  const newTrip = (t: Trip) => onChange({ ...s, trip: t, car: 0, last: false, seatId: '', boarded: '', asked: '', load: 0, tags: [], meet: 0, meetTs: Date.now(), joinedAt: Date.now() });
  const double = s.double !== false;
  const tk = tripKey(s.trip);
  const board = (car: number | null, last = false) => onChange({ ...s, boarded: tk, ...(car ? { car, last, cars: last ? car : s.cars, approx: false, seatId: '' } : {}) });
  const untilDep = minutesUntil(s.trip.time);
  const askBoard = !counting && !s.gps && !inCar && s.boarded !== tk && s.asked !== tk && untilDep !== null && untilDep <= 2 && untilDep >= -3;
  // קרון המפגש – ההצעה האחרונה בקבוצה
  const meetBy = onMyTrain.filter(m => m.meet).sort((a, b) => (b.meetTs ?? 0) - (a.meetTs ?? 0))[0];
  const meet = meetBy?.meet === 99 ? cars : meetBy?.meet ?? 0;
  const meetLast = meetBy?.meet === 99;
  // מישהו כבר ברכבת: עלינו (או שהרכבת כבר יצאה), או שחבר כבר הזמין לקרון שלו
  const onBoard = inCar;
  const showMeet = !!meet || (onBoard && onMyTrain.some(m => m.id !== s.id));
  const walk = (n: number) => { if (!inCar) return `${where(n, cars)} של הרכבת`; const d = n - myCar; return d === 0 ? 'אתם כבר שם 🎉' : `${d > 0 ? 'לכו אחורה' : 'לכו קדימה'} ${Math.abs(d) === 1 ? 'קרון אחד' : `${Math.abs(d)} קרונות`}`; };

  // לפני העלייה: לאיזה קרון לכוון – קרון המפגש, אחרת הקרון שבו הכי הרבה חברים
  const nextSt = (s.trip.train ? trainStops(s.trip.train, s.trip.from, s.trip.to)[1]?.name : undefined) ?? s.trip.to;
  const friendCars = Array.from({ length: cars }, (_, i) => i + 1).map(n => ({ n, k: byCar(n).filter(m => m.id !== s.id).length })).filter(x => x.k > 0).sort((a, b) => b.k - a.k);

  // המלצה: הקרון הכי פנוי לפי דיווחים
  // (חברים, ואם אין – דיווחים מכל הנוסעים, ואם אין – מה שקורה בדרך כלל ברכבת הזו)
  const crowd = useCrowd(s.trip.train, isDemo);
  const reported = Array.from({ length: cars }, (_, i) => i + 1).map(n => ({ n, b: bestLoad(carLoad(byCar(n)), crowd[n]) })).filter(x => x.b).map(x => ({ n: x.n, l: x.b!.v, src: x.b!.src }));
  const calm = reported.length >= 2 && reported.some(x => x.l >= 2) ? reported.reduce((a, b) => (b.l < a.l ? b : a)) : null;
  // מי מחכה על הרציף (מחצי שעה לפני היציאה ועד שהרכבת יוצאת)
  const waiting = !inCar && untilDep !== null && untilDep <= 30 && untilDep >= -2 && !!s.trip.train;
  const myPos = useMyPos(!!s.gps && waiting);
  const plat = usePlatform({ on: waiting, train: s.trip.train, from: s.trip.from, next: nextSt, me: myPos, demo: isDemo, cars });
  // הבחירה לקרון לפני העלייה: חבר מזמין > איפה החברים > הכי פנוי לפי נוסעים > בדרך כלל פנוי
  const pick: Pick = (() => {
    if (meet && meetBy && meetBy.id !== s.id) return { car: meet, why: `${meetBy.name} מזמין/ה אתכם לשם`, sure: true };
    if (friendCars[0]) { const who = byCar(friendCars[0].n).filter(m => m.id !== s.id).map(m => m.name).slice(0, 3); return { car: friendCars[0].n, why: `${who.join(', ')} ${who.length > 1 ? 'כבר שם' : 'כבר שם'}`, sure: true }; }
    // הכי פנוי; בשוויון – מה שיותר בטוח בו
    const rank: Record<string, number> = { high: 0, mid: 1, low: 2 };
    const opts = Object.entries(crowd).map(([k, c]) => ({ n: +k, c, conf: confOf(0, c), score: c.now ? c.now.load : c.usual ? c.usual.load + 0.3 : 9 }))
      .filter(x => x.score < 9 && x.conf).sort((a, b) => a.score - b.score || rank[a.conf!] - rank[b.conf!]);
    const b = opts[0];
    // אין דיווחים – אבל יודעים מול איזה קרון עומדים הממתינים: הקרון עם הכי מעט ממתינים
    if (!b && plat.perCar && plat.total >= 3) {
      const c = Object.entries(plat.perCar).map(([k, n]) => ({ c: +k, n })).sort((x, y) => x.n - y.n)[0];
      return { car: c.c, why: `הכי מעט ממתינים מולו על הרציף · ${plat.total} נוסעים מחכים`, sure: false };
    }
    if (!b) return isDemo || !s.trip.train ? null : { car: cars, why: 'אין עדיין דיווחים על הרכבת הזו · טיפ: לרוב הקרונות בקצוות פחות עמוסים, כי רוב הנוסעים עולים ליד המדרגות', sure: false };
    if (b.c.now) return { car: b.n, why: `הכי פנוי עכשיו · ${b.c.now.n} ${b.c.now.n === 1 ? 'נוסע דיווח' : 'נוסעים דיווחו'} · ${CONF_TEXT[b.conf!]}`, sure: b.conf === 'high' };
    return { car: b.n, why: `בדרך כלל הכי פנוי ברכבת הזו · ${CONF_TEXT[b.conf!]}`, sure: false };
  })();
  const pickBest = pick ? bestLoad(carLoad(byCar(pick.car)), crowd[pick.car]) : null;
  const pickLoad = pickBest ? `${pickBest.src === 'usual' ? 'בד"כ ' : ''}${L.find(l => l.v === pickBest.v)?.label}` : undefined;
  const delay = (() => { const d = onMyTrain.filter(m => (m.car > 0 || m.last) && m.dlTs && Date.now() - m.dlTs < 600000).map(m => m.dl ?? 0).sort((a, b) => a - b); return d.length ? d[d.length >> 1] : 0; })();
  const leftMin = untilDep === null ? null : untilDep + delay;
  // דקה אחרי העלייה – אם עוד לא דיווחו – שואלים איך בקרון
  const [nudgeOn, setNudgeOn] = useState(false);
  const needNudge = inCar && !s.load && !(s.tags?.length) && s.nudged !== tk;
  useEffect(() => { setNudgeOn(false); if (!needNudge) return; const t = setTimeout(() => setNudgeOn(true), isDemo ? 8000 : 60000); return () => clearTimeout(t); }, [needNudge, s.car]);
  const nudge = needNudge && nudgeOn;
  // עומס משתנה לאורך הדרך: 15 דק' אחרי הדיווח – לשאול שוב (לחיצה אחת שולחת דיווח טרי)
  const [loadAt, setLoadAt] = useState(() => s.lt ?? Date.now());
  useEffect(() => { setLoadAt(s.lt ?? Date.now()); }, [s.load, s.lt, s.car]);
  const [, setTick] = useState(0);
  useEffect(() => { const t = setInterval(() => setTick(x => x + 1), 30000); return () => clearInterval(t); }, []);
  const askAgain = inCar && s.load > 0 && !nudge && Date.now() - Math.max(loadAt, s.refreshed ?? 0) > (isDemo ? 20000 : 15 * 60000);
  // בדיקה שאני באמת בקרון שסימנתי: כמה קרונות לפניי (פעם אחת בנסיעה, אחרי הדיווח)
  const askVerify = inCar && !s.last && cars >= 2 && s.verified !== tk && !nudge && !askAgain && (s.load > 0 || s.nudged === tk);
  // הנסיעה נגמרה: רכבת של יום קודם, או 20 דקות אחרי ההגעה (בלי לעלות לקרון)
  const tripOver = (() => {
    if (!s.trip.train) return false;
    const d = +s.trip.train.split('@')[1];
    const st0 = trainStops(s.trip.train, s.trip.from, s.trip.to);
    if (!st0.length) return d < ymd(new Date());
    const pr = progress(st0, d, delay);
    return !!pr && pr.state === 'arrived' && pr.mins > 20;
  })();
  const whenText = `${s.trip.time} מ${short(s.trip.from)}` + (leftMin === null ? '' : leftMin > 60 ? ` · בעוד ${Math.floor(leftMin / 60)} ש׳ ${leftMin % 60} דק׳` : leftMin > 0 ? ` · בעוד ${leftMin} דק׳` : leftMin > -3 ? ' · יוצאת עכשיו!' : '');
  const saver = pick ? byCar(pick.car).find(m => m.id !== s.id && m.seat) : undefined;
  const seatText = saver ? `${saver.name} שומר/ת לך מקום${saver.seatId ? ` · ${seatName(saver.seatId)}` : ''} 💺`
    : pickBest?.v === 1 ? 'יש הרבה מקומות פנויים – בחרו ותסמנו אותו'
    : pickBest?.v === 2 ? 'יש מקומות, אבל אולי לא צמודים'
    : pickBest?.v === 3 ? 'צפוי עומס – אולי תעמדו קצת'
    : 'תסמנו את המושב שלכם – החברים יראו בדיוק איפה אתם';

  return (
    <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 32 }}>
      <View style={{ marginHorizontal: -16 }}>{header}</View>
      <InstallHint />
      {isDemo && <View style={{ marginTop: 12 }}><DemoBadge /></View>}

      {/* דקה אחרי שעלו: דיווח בלחיצה אחת – זה מה שעוזר לכל הנוסעים */}
      {nudge && (
        <PopIn>
          <View style={[st.card, { borderWidth: 2, borderColor: C.coral }]}>
            <View style={st.between}>
              <Text style={[st.h3, { flex: 1 }]}>איך {s.last ? 'בקרון האחרון' : `בקרון ${s.car}`}? 👀</Text>
              <Pressable hitSlop={10} onPress={() => { tap(); onChange({ ...s, nudged: tk }); }} accessibilityLabel="לא עכשיו"><Ionicons name="close" size={20} color={C.mut} /></Pressable>
            </View>
            <Text style={[st.hint, { marginTop: 2 }]}>לחיצה אחת – וכל מי שבדרך לרכבת הזו יודע לאן לעלות</Text>
            <View style={[st.row, { gap: 8, marginTop: 12 }]}>
              {L.map(l => (
                <Pressable key={l.v} onPress={() => { tap(); onChange({ ...s, load: l.v, nudged: tk, lt: Date.now() }); }} style={({ pressed }) => [st.seg, { borderColor: l.color }, pressed && { opacity: .8 }]}>
                  <Ionicons name={l.icon} size={18} color={l.color} />
                  <Text style={st.segText}>{l.label}</Text>
                </Pressable>
              ))}
            </View>
          </View>
        </PopIn>
      )}

      {/* עדיין אותו עומס? */}
      {askAgain && !tripOver && (
        <PopIn>
          <View style={[st.card, { borderWidth: 2, borderColor: C.teal }]}>
            <View style={st.between}>
              <Text style={[st.h3, { flex: 1 }]}>{s.last ? 'עדיין ככה בקרון האחרון?' : `עדיין ככה בקרון ${s.car}?`}</Text>
              <Pressable hitSlop={10} onPress={() => { tap(); onChange({ ...s, refreshed: Date.now() }); }} accessibilityLabel="לא עכשיו"><Ionicons name="close" size={20} color={C.mut} /></Pressable>
            </View>
            <Text style={[st.hint, { marginTop: 2 }]}>הרכבת מתמלאת ומתרוקנת בדרך. דיווח טרי עוזר לכל מי שעולה בתחנות הבאות</Text>
            <View style={[st.row, { gap: 8, marginTop: 12 }]}>
              {L.map(l => (
                <Pressable key={l.v} onPress={() => { tap(); onChange({ ...s, load: l.v, lt: Date.now() }); }} style={({ pressed }) => [st.seg, { borderColor: l.color }, s.load === l.v && { backgroundColor: C.tile, borderWidth: 2.5 }, pressed && { opacity: .8 }]}>
                  <Ionicons name={l.icon} size={18} color={l.color} />
                  <Text style={st.segText}>{l.label}</Text>
                </Pressable>
              ))}
            </View>
          </View>
        </PopIn>
      )}

      {/* לוודא שאני בקרון הנכון */}
      {askVerify && !tripOver && (
        <PopIn>
          <View style={[st.card, { borderWidth: 2, borderColor: C.teal }]}>
            <View style={st.between}>
              <Text style={[st.h3, { flex: 1 }]}>{`לוודא שאתם בקרון ${s.car}`}</Text>
              <Pressable hitSlop={10} onPress={() => { tap(); onChange({ ...s, verified: tk }); }} accessibilityLabel="לא עכשיו"><Ionicons name="close" size={20} color={C.mut} /></Pressable>
            </View>
            <Text style={[st.hint, { marginTop: 2 }]}>כמה קרונות נוסעים יש לפניכם, עד ראש הרכבת בכיוון הנסיעה? (בלי הקטר)</Text>
            <View style={[st.row, { gap: 8, marginTop: 12, flexWrap: 'wrap' }]}>
              {Array.from({ length: Math.min(Math.max(cars, s.car) + 1, 10) }, (_, k) => k).map(k => (
                <Pressable key={k} onPress={() => {
                  tap();
                  const n = k + 1;
                  if (n === s.car) onChange({ ...s, verified: tk, approx: false });
                  else {
                    try { const d = JSON.parse(localStorage.getItem('karon-dep') || 'null'); if (d && d.tk === tk) savePoint(d.from, d.next, { offset: d.offset, car: n }, d.acc); } catch {}
                    onChange({ ...s, verified: tk, car: n, approx: false, load: 0, seatId: '', tags: [], nudged: '' });
                  }
                }} style={({ pressed }) => [st.chip, { minWidth: 46, justifyContent: 'center' }, k === s.car - 1 && st.chipOn, pressed && { opacity: .8 }]}>
                  <Text style={[st.chipText, k === s.car - 1 && { color: '#fff' }]}>{k === 0 ? '0 – אני בראש' : String(k)}</Text>
                </Pressable>
              ))}
              <Pressable onPress={() => { tap(); onChange({ ...s, verified: tk }); }} style={({ pressed }) => [st.chip, pressed && { opacity: .8 }]}>
                <Text style={st.chipText}>לא יודע/ת</Text>
              </Pressable>
            </View>
            <Text style={[st.hint, { marginTop: 10, fontSize: 12 }]}>התשובה מתקנת את מספר הקרון שלכם, וכשהמיקום פועל – גם מלמדת את האפליקציה איפה כל קרון עוצר</Text>
          </View>
        </PopIn>
      )}

      {/* הנסיעה נגמרה – לחיצה אחת לנסיעה הבאה */}
      {tripOver && (
        <NextTrip trip={s.trip} favorites={s.favorites} onOther={onEditTrip} onBoard={() => setBoardAt(s.trip.to)}
          onPick={newTrip} />
      )}

      {/* לשלוח למשפחה מתי מגיעים */}
      {inCar && !tripOver && (() => {
        const dest = s.trip.then?.to ?? s.trip.to;
        const arr = s.trip.then?.arr ?? s.trip.arr;
        if (!arr) return null;
        const eta = fmt(toMin(arr) + (s.trip.then ? 0 : delay));
        const sendEta = () => {
          tap();
          const msg = `🚆 ${tr(`אני ברכבת ל${dest}`)}\n${tr(`הגעה משוערת: ${eta}`)}${delay >= 2 && !s.trip.then ? `\n${tr(`הרכבת מאחרת ${delay} דק׳`)}` : ''}`;
          Share.share({ message: msg }).catch(() => {});
        };
        return (
          <Pressable onPress={sendEta} style={({ pressed }) => [st.card, st.rowC, { gap: 12, paddingVertical: 14 }, pressed && { opacity: .85 }]}>
            <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: C.tealSoft, alignItems: 'center', justifyContent: 'center' }}>
              <Ionicons name="paper-plane-outline" size={20} color={C.teal} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[st.body, st.bold]}>לשלוח לבית מתי אני מגיע</Text>
              <Text style={st.hint}>{`${short(dest)} · הגעה משוערת ${eta}`}</Text>
            </View>
            <Ionicons name="chevron-back" size={18} color={C.mut} />
          </Pressable>
        );
      })()}

      {/* נסיעה עם החלפה – תזכורת להמשך */}
      {!!s.trip.then && !tripOver && (
        <View style={[st.card, st.rowC, { gap: 12, paddingVertical: 14 }]}>
          <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: C.tealSoft, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="git-merge" size={20} color={C.teal} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[st.body, st.bold]}>{`מחליפים ב${short(s.trip.to)}`}</Text>
            <Text style={st.hint}>{`רכבת ${s.trip.then.time} ל${short(s.trip.then.to)} · מגיעים ${s.trip.then.arr}`}</Text>
          </View>
        </View>
      )}

      {/* מפה חיה – איפה הרכבת, החברים ואני */}
      <LiveMap trip={s.trip} gps={!!s.gps} people={onMyTrain} meId={s.id} riding={inCar}
        onDelay={d => { if (d !== s.dl || Date.now() - (s.dlTs ?? 0) > 120000) onChange({ ...s, dl: d, dlTs: Date.now() }); }}
        onGps={framed ? undefined : async () => { tap(); if (await askLocation()) onChange({ ...s, gps: true }); }} />

      {/* לוח הרכבות בתחנה */}
      {!inCar && !tripOver && (
        <Pressable onPress={() => { tap(); setBoardAt(s.trip.from); }} style={({ pressed }) => [st.card, st.rowC, { gap: 12, paddingVertical: 13 }, pressed && { opacity: .85 }]}>
          <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: C.tealSoft, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="time-outline" size={20} color={C.teal} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[st.body, st.bold]}>{`לוח הרכבות ב${short(s.trip.from)}`}</Text>
            <Text style={st.hint}>כל הרכבות הבאות, לכל היעדים</Text>
          </View>
          <Ionicons name="chevron-back" size={18} color={C.mut} />
        </Pressable>
      )}
      <Board visible={!!boardAt} station={boardAt ?? s.trip.from} onClose={() => setBoardAt(null)} onPick={newTrip} key={boardAt ?? ''} />

      {/* מהדלת עד הכיסא – לפני שעולים */}
      {!inCar && !tripOver && (
        <Journey from={s.trip.from} next={nextSt} cars={cars} pick={pick} where={n => where(n, cars)} gps={!!s.gps}
          when={whenText} delay={delay} tags={pick ? carTags(byCar(pick.car), crowd[pick.car]) : []} seat={seatText} loadLabel={pickLoad}
          onBoard={n => pickCar0(n)} onGps={framed ? undefined : async () => { if (await askLocation()) onChange({ ...s, gps: true }); }} />
      )}

      {waiting && !tripOver && plat.total >= (isDemo ? 1 : 2) && (
        <PlatformCard p={plat} cars={cars} dir={s.trip.to} gps={!!s.gps} onGps={framed ? undefined : async () => { if (await askLocation()) onChange({ ...s, gps: true }); }} />
      )}

      {/* קרון מפגש – נפתח רק כשמישהו כבר ברכבת */}
      {showMeet && (
        <View style={[st.card, !!meet && meetBy?.id !== s.id && myCar !== meet && { borderWidth: 2, borderColor: meetBy?.color }]}>
          {!!meet && meetBy && meetBy.id !== s.id ? (
            <>
              <View style={[st.rowC, { gap: 12 }]}>
                <Avatar m={meetBy} size={44} />
                <View style={{ flex: 1 }}>
                  <Text style={[st.body, st.bold]}>{meetBy.name} מזמין/ה אתכם {meetLast ? 'לקרון האחרון' : `לקרון ${meet}`} 🚃</Text>
                  <Text style={[st.hint, { color: C.teal, fontFamily: F.m }]}>{walk(meet)}</Text>
                </View>
              </View>
              {myCar !== meet && <Btn label={`הגעתי ${meetLast ? 'לקרון האחרון' : `לקרון ${meet}`}`} icon="checkmark" onPress={() => (meetLast ? pickLast() : pickCar(meet))} />}
            </>
          ) : !!meet && meetBy?.id === s.id ? (
            <View style={[st.rowC, { gap: 12 }]}>
              <Text style={{ fontSize: 26 }}>📍</Text>
              <View style={{ flex: 1 }}>
                <Text style={[st.body, st.bold]}>הזמנת את כולם {meetLast ? 'לקרון האחרון' : `לקרון ${meet}`}</Text>
                <Text style={st.hint}>{byCar(meet).length - 1 > 0 ? `${byCar(meet).length - 1} חברים כבר הגיעו` : 'מחכים לחברים…'}</Text>
              </View>
              <Pressable onPress={() => { tap(); onChange({ ...s, meet: 0, meetTs: Date.now() }); }} hitSlop={10}><Text style={[st.hint, { color: C.coral, fontFamily: F.m }]}>ביטול</Text></Pressable>
            </View>
          ) : (
            <Pressable onPress={() => { tap(); onChange({ ...s, meet: s.last ? 99 : s.car, meetTs: Date.now() }); }} style={[st.rowC, { gap: 12 }]}>
              <Text style={{ fontSize: 26 }}>📍</Text>
              <View style={{ flex: 1 }}>
                <Text style={[st.body, st.bold]}>כבר בקרון? הזמינו את כולם אליכם</Text>
                <Text style={st.hint}>החברים יקבלו הודעה, ויראו לאיזה כיוון ללכת</Text>
              </View>
              <View style={[st.chip, { backgroundColor: C.teal, borderColor: C.teal }]}><Text style={[st.chipText, { color: '#fff' }]}>{s.last ? 'לקרון האחרון' : `לקרון ${s.car}`}</Text></View>
            </Pressable>
          )}
        </View>
      )}

      {/* מחוברים עכשיו – לבד? שורה קטנה להזמנת חברים */}
      {friends.length === 0 ? (
        <Pressable onPress={share} style={[st.card, st.rowC, { gap: 12, paddingVertical: 14 }]}>
          <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: C.tealSoft, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="people" size={20} color={C.teal} /></View>
          <View style={{ flex: 1 }}>
            <Text style={[st.body, st.bold]}>נוסעים עם חברים?</Text>
            <Text style={st.hint}>שלחו קישור בוואטסאפ ותראו אחד את השני ברכבת</Text>
          </View>
          <Ionicons name="paper-plane-outline" size={20} color={C.teal} />
        </Pressable>
      ) : (
      <View style={st.card}>
        <View style={st.between}>
          <Text style={st.h3}>מחוברים עכשיו</Text>
          <Text style={st.count}>{friends.length}</Text>
        </View>
        {friends.length === 0 ? (
          <Pressable onPress={share} style={st.empty}>
            <Ionicons name="paper-plane-outline" size={20} color={C.teal} />
            <Text style={[st.body, { flex: 1 }]}>עוד אף חבר לא התחבר. לחצו כאן כדי לשלוח להם את הקוד.</Text>
          </Pressable>
        ) : (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[st.row, { gap: 14, paddingTop: 14 }]}>
            {friends.map(m => {
              const same = tripKey(m) === tripKey(s.trip);
              return (
                <Pressable key={m.id} onPress={() => { tap(); onFriend(m); }} style={{ alignItems: 'center', width: 66 }} accessibilityLabel={`${m.name}, ${same ? (m.car ? `קרון ${m.car}` : 'עוד לא עלה') : 'ברכבת אחרת'}`}>
                  <PopIn>
                    <View>
                      <Avatar m={m} size={54} />
                      <View style={st.onlineDot} />
                    </View>
                  </PopIn>
                  <Text style={st.friendName} numberOfLines={1}>{m.name}</Text>
                  <Text style={st.friendCar}>{same ? `${m.last ? 'קרון אחרון' : (m.car ? `${m.approx ? '~' : ''}קרון ${m.car}` : 'בדרך')}${m.floor ? (m.floor === 2 ? ' ↑' : ' ↓') : ''}` : 'רכבת אחרת'}</Text>
                  {same && m.seat && <Text style={[st.friendCar, { color: C.green, fontFamily: F.m }]}>מקום פנוי</Text>}
                </Pressable>
              );
            })}
          </ScrollView>
        )}
      </View>
      )}

      {/* הקרונות */}
      <View style={st.card}>
        <View style={st.between}>
          <Text style={st.h3}>הקרונות</Text>
          <View style={st.locoTag}>
            <Ionicons name="train" size={13} color={C.teal} />
            <Text style={st.locoText}>{onMyTrain.length} ברכבת שלך · {unknown ? `לפחות ${cars} קרונות` : `${cars} קרונות`}</Text>
          </View>
        </View>

        <SideTrain cars={cars} double={double} myCar={myCar} meId={s.id} byCar={byCar} crowd={crowd} onOpen={n => setOpenCar(n)}
          moving={!tripOver && untilDep !== null && untilDep < 0} />

        <TrainMap cars={cars} unknown={unknown} myCar={myCar} meId={s.id} focus={focus} to={s.trip.to} byCar={byCar} crowd={crowd} where={n => where(n, cars)}
          onOpen={n => setOpenCar(n)} onCount={() => setCounting(true)} />
        <View style={{ height: 16 }} />

        {/* לא יודעים מה מספר הקרון? */}
        <View style={[st.empty, { marginTop: 0, marginBottom: 14, borderStyle: 'solid', borderColor: help ? C.teal : C.line, flexDirection: 'column', alignItems: 'stretch', gap: 0 }]}>
          <Pressable onPress={() => { tap(); setHelp(!help); }} style={[st.rowC, { gap: 10 }]} accessibilityRole="button">
            <Ionicons name="help-circle" size={22} color={C.teal} />
            <View style={{ flex: 1 }}>
              <Text style={[st.body, st.bold]}>לא יודעים באיזה קרון אתם?</Text>
              <Text style={st.hint}>{help ? 'בחרו מה שנכון, והמספר ייקבע לבד' : (inCar ? `עכשיו: ${s.last ? 'הקרון האחרון' : `קרון ${s.car} · ${where(s.car, cars)}`}` : 'עוד לא עליתם – כשתעלו, בחרו כאן או לחצו על הקרון')}</Text>
            </View>
            <Ionicons name={help ? 'chevron-up' : 'chevron-down'} size={18} color={C.mut} />
          </Pressable>
          {help && (
            <View style={{ marginTop: 14, gap: 14 }}>
              <Pressable onPress={() => { tap(); setCounting(true); }} style={[st.rowC, { gap: 12, padding: 14, borderRadius: 14, backgroundColor: C.teal }]}>
                <Text style={{ fontSize: 22 }}>🚆</Text>
                <View style={{ flex: 1 }}>
                  <Text style={[st.body, st.bold, { color: '#fff' }]}>לספור קרונות כשהרכבת נכנסת</Text>
                  <Text style={[st.hint, { color: 'rgba(255,255,255,.85)' }]}>הכי מדויק: לוחצים בכל רווח בין קרונות שעובר לידכם</Text>
                </View>
              </Pressable>
              <View>
                <Text style={[st.label, { marginTop: 0 }]}>מה אתם רואים מסביב?</Text>
                <View style={{ gap: 8 }}>
                  {([
                    [1, false, 'play-forward', 'הקרון הראשון', 'יש תא נהג בקצה, ואתם בצד שנוסע קדימה'],
                    [Math.ceil(cars / 2), true, 'swap-horizontal', 'יש קרונות משני הצדדים', 'לא בקצה – נסמן "בערך באמצע"'],
                    [-1, false, 'play-back', 'הקרון האחרון', 'יש תא נהג בקצה, ואתם בצד האחורי. לא צריך לדעת כמה קרונות יש'],
                  ] as [number, boolean, keyof typeof Ionicons.glyphMap, string, string][]).map(([n, ap, icon, label, sub]) => {
                    const on = n === -1 ? !!s.last : !s.last && s.car === n && !!s.approx === ap;
                    return (
                      <Pressable key={label} onPress={() => (n === -1 ? pickLast() : pickCar(n, ap))} style={[st.rowC, { gap: 12, padding: 12, borderRadius: 14, borderWidth: 1.5, borderColor: on ? C.deep : C.line, backgroundColor: on ? C.deep : C.card }]}>
                        <Ionicons name={icon} size={20} color={on ? '#fff' : C.teal} />
                        <View style={{ flex: 1 }}>
                          <Text style={[st.body, st.bold, on && { color: '#fff' }]}>{label}</Text>
                          <Text style={[st.hint, on && { color: 'rgba(255,255,255,.8)' }]}>{sub}</Text>
                        </View>
                      </Pressable>
                    );
                  })}
                </View>
                <Pressable onPress={() => { tap(); onChange({ ...s, approx: !s.approx }); }} style={[st.rowC, { gap: 10, marginTop: 10 }]}>
                  <Ionicons name={s.approx ? 'checkbox' : 'square-outline'} size={22} color={s.approx ? C.teal : C.mut} />
                  <Text style={[st.body, { flex: 1 }]}>לא בטוח/ה במספר – החברים יראו "בערך קרון {s.car}"</Text>
                </Pressable>
              </View>

              {onMyTrain.some(m => m.id !== s.id) && (
                <View>
                  <Text style={[st.label, { marginTop: 0 }]}>או: אני באותו קרון כמו…</Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[st.row, { gap: 8 }]}>
                    {onMyTrain.filter(m => m.id !== s.id).map(m => (
                      <Pressable key={m.id} onPress={() => (m.last ? pickLast() : pickCar(m.car))} style={[st.chip, st.rowC, { gap: 6 }, myCar === carOf(m) && { borderColor: C.teal, backgroundColor: C.tealSoft }]}>
                        <Avatar m={m} size={24} />
                        <Text style={st.chipText}>{m.name}</Text>
                      </Pressable>
                    ))}
                  </ScrollView>
                </View>
              )}

              <View>
                <Text style={[st.label, { marginTop: 0 }]}>הולכים בתוך הרכבת? לחצו בכל מעבר קרון</Text>
                <View style={[st.row, { gap: 8 }]}>
                  <Pressable disabled={myCar <= 1} onPress={() => pickCar(myCar - 1)} style={[st.seg, { minHeight: 48 }, myCar <= 1 && { opacity: .4 }]}>
                    <Ionicons name="arrow-forward" size={16} color={C.teal} />
                    <Text style={[st.segText, { fontSize: 14 }]}>עברתי קדימה</Text>
                  </Pressable>
                  <Pressable disabled={!unknown && myCar >= cars} onPress={() => pickCar(myCar + 1)} style={[st.seg, { minHeight: 48 }, !unknown && myCar >= cars && { opacity: .4 }]}>
                    <Ionicons name="arrow-back" size={16} color={C.teal} />
                    <Text style={[st.segText, { fontSize: 14 }]}>עברתי אחורה</Text>
                  </Pressable>
                </View>
              </View>

              <Text style={st.hint}>💡 איך יודעים מה קדימה? בתחנה: הצד שאליו הרכבת תיסע. בנסיעה: הנוף בחלון זז אחורה.</Text>
            </View>
          )}
        </View>

        {inCar && calm && calm.n !== myCar && (
          <Pressable onPress={() => (inCar ? pickCar(calm.n) : (tap(), setOpenCar(calm.n)))} style={[st.empty, { marginTop: 0, marginBottom: 14, borderStyle: 'solid', borderColor: C.green }]}>
            <Ionicons name="sparkles" size={18} color={C.green} />
            <Text style={[st.body, { flex: 1 }]}>{calm.src === 'usual' ? 'בדרך כלל ברכבת הזו' : 'לפי הדיווחים'}, <Text style={st.bold}>קרון {calm.n}</Text> הכי פנוי{calm.src === 'usual' ? '' : ' עכשיו'}</Text>
            <Text style={[st.hint, { color: C.green, fontFamily: F.b }]}>{inCar ? 'לעבור' : 'לראות'}</Text>
          </Pressable>
        )}

      </View>

      {/* הקרון שלי */}
      {!inCar ? (
        <View style={[st.card, st.rowC, { gap: 12 }]}>
          <Text style={{ fontSize: 28 }}>🚉</Text>
          <View style={{ flex: 1 }}>
            <Text style={[st.body, st.bold]}>עוד לא עליתם לרכבת</Text>
            <Text style={st.hint}>{s.gps ? 'כשהרכבת תצא מהתחנה נשאל באיזה קרון אתם. אפשר גם ללחוץ על הקרון למעלה.' : 'כשתעלו, לחצו על הקרון שלכם למעלה. עד אז החברים רואים שאתם בדרך.'}</Text>
          </View>
        </View>
      ) : (
      <View style={st.card}>
        <View style={st.between}>
          <Text style={[st.h3, { flex: 1 }]}>מה קורה {s.last ? 'בקרון האחרון' : `בקרון ${s.car}`}?</Text>
          <Pressable hitSlop={8} onPress={() => { tap(); onChange({ ...s, car: 0, last: false, seatId: '', load: 0, approx: false, boarded: '', tags: [] }); }}><Text style={[st.hint, { color: C.coral, fontFamily: F.m }]}>אני לא ברכבת</Text></Pressable>
        </View>
        <Pressable onPress={() => { tap(); setOpenCar(myCar); }} style={[st.empty, { borderStyle: 'solid', borderColor: s.seatId ? C.coral : C.line }]}>
          <Ionicons name="grid-outline" size={20} color={s.seatId ? C.coral : C.teal} />
          <View style={{ flex: 1 }}>
            <Text style={[st.body, st.bold]}>{s.seatId ? `המושב שלי: ${seatName(s.seatId)}` : 'בחירת מושב'}</Text>
            <Text style={st.hint}>{s.seatId ? 'לחצו כדי לשנות' : 'החברים יראו בדיוק איפה אתם יושבים'}</Text>
          </View>
          <Ionicons name="chevron-back" size={18} color={C.mut} />
        </Pressable>
        <View style={[st.row, { gap: 8, marginTop: 14 }]}>
          {L.map(l => {
            const on = s.load === l.v;
            return (
              <Pressable key={l.v} onPress={() => { tap(); onChange({ ...s, load: on ? 0 : l.v, lt: on ? s.lt : Date.now() }); }}
                style={({ pressed }) => [st.seg, on && { backgroundColor: l.color, borderColor: l.color }, pressed && { opacity: .8 }]}>
                <Ionicons name={l.icon} size={18} color={on ? '#fff' : l.color} />
                <Text style={[st.segText, on && { color: '#fff' }]}>{l.label}</Text>
              </Pressable>
            );
          })}
        </View>

        <View style={[st.row, { gap: 6, marginTop: 10, flexWrap: 'wrap' }]}>
          {TAGS.map(tg => {
            const mine = s.tags ?? [];
            const on = mine.includes(tg.v);
            const opp: Record<string, string> = { quiet: 'loud', loud: 'quiet', cold: 'hot', hot: 'cold' };
            return (
              <Pressable key={tg.v} onPress={() => { tap(); onChange({ ...s, tags: on ? mine.filter(x => x !== tg.v) : [...mine.filter(x => x !== opp[tg.v]), tg.v] }); }}
                style={[st.rowC, { gap: 4, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 16, borderWidth: 1.5, borderColor: on ? C.teal : C.line, backgroundColor: on ? C.tealSoft : 'transparent' }]}
                accessibilityRole="checkbox" accessibilityState={{ checked: on }}>
                <Text style={{ fontSize: 14 }}>{tg.e}</Text>
                <Text style={[st.hint, { color: on ? C.ink : C.mut, fontFamily: on ? F.m : undefined }]}>{tg.label}</Text>
              </Pressable>
            );
          })}
        </View>
        <Pressable onPress={() => { tap(); setMore(!more); }} style={[st.rowC, { gap: 6, marginTop: 14, alignSelf: 'flex-start' }]} hitSlop={8}>
          <Ionicons name={more ? 'chevron-up' : 'chevron-down'} size={16} color={C.teal} />
          <Text style={[st.hint, { color: C.teal, fontFamily: F.m }]}>{more ? 'פחות' : 'עוד: קומה, מקום פנוי, הערה'}{!more && (s.seat || s.note) ? ' •' : ''}</Text>
        </Pressable>
        {more && <>
        <Text style={st.label}>קומה</Text>
        <View style={[st.row, { gap: 8 }]}>
          {([[0, 'רכבת רגילה', 'remove'], [1, 'תחתונה', 'arrow-down'], [2, 'עליונה', 'arrow-up']] as [Floor, string, keyof typeof Ionicons.glyphMap][]).map(([v, label, icon]) => {
            const on = s.floor === v;
            return (
              <Pressable key={v} onPress={() => { tap(); onChange({ ...s, floor: v, seatId: floorOfSeat(s.seatId) === v ? s.seatId : '' }); }} style={[st.seg, { minHeight: 44 }, on && { backgroundColor: C.deep, borderColor: C.deep }]}>
                <Ionicons name={icon} size={16} color={on ? '#fff' : C.teal} />
                <Text style={[st.segText, { fontSize: 14 }, on && { color: '#fff' }]}>{label}</Text>
              </Pressable>
            );
          })}
        </View>

        <Pressable onPress={() => { tap(); onChange({ ...s, seat: !s.seat }); }} style={[st.empty, { borderStyle: 'solid', borderColor: s.seat ? C.green : C.line, backgroundColor: s.seat ? C.tealSoft : 'transparent' }]}>
          <Ionicons name={s.seat ? 'checkmark-circle' : 'ellipse-outline'} size={22} color={s.seat ? C.green : C.mut} />
          <View style={{ flex: 1 }}>
            <Text style={[st.body, st.bold]}>יש לי מקום פנוי לידי 💺</Text>
            <Text style={st.hint}>החברים יראו שאפשר לבוא לשבת איתך</Text>
          </View>
        </Pressable>

        <Text style={st.label}>הערה לחברים</Text>
        <View style={st.input}>
          <Ionicons name="chatbubble-ellipses-outline" size={20} color={C.teal} />
          <TextInput style={[st.inputText, { flex: 1 }]} value={note} onChangeText={setNote} maxLength={60} placeholder="ליד הדלת, מושב ליד החלון…" placeholderTextColor={C.mut} textAlign={TA}
            onEndEditing={() => note.trim() !== s.note && onChange({ ...s, note: note.trim() })} returnKeyType="done" />
        </View>
        <Pressable onPress={() => openChat(`בואו ${s.last ? 'לקרון האחרון' : `לקרון ${s.car} (${where(s.car, cars)})`}${s.floor ? (s.floor === 2 ? ', קומה עליונה' : ', קומה תחתונה') : ''} 🚃`)} style={[st.empty, { borderStyle: 'solid' }]}>
          <Ionicons name="megaphone-outline" size={18} color={C.teal} />
          <Text style={[st.body, { flex: 1 }]}>להזמין את כולם לקרון שלי</Text>
          <Ionicons name="chevron-back" size={18} color={C.mut} />
        </Pressable>
        </>}
        {notes.map(m => (
          <View key={m.id} style={st.noteRow}>
            <Avatar m={m} size={30} />
            <Text style={[st.body, { flex: 1 }]}><Text style={st.bold}>{m.name}</Text> · {m.last ? 'הקרון האחרון' : m.car ? `קרון ${m.car}` : 'בדרך'}: {m.note}</Text>
          </View>
        ))}
      </View>
      )}

      {needs.length > 0 && (
        <View style={st.card}>
          <Text style={st.h3}>צריכים עזרה בעלייה או בירידה</Text>
          {needs.map(m => {
            const n = NEEDS.find(x => x.v === m.need)!;
            return (
              <View key={m.id} style={st.noteRow}>
                <View style={[st.feedIcon, { backgroundColor: '#1d7cc4' }]}><Ionicons name={n.icon} size={14} color="#fff" /></View>
                <Text style={[st.body, { flex: 1 }]}><Text style={st.bold}>{m.name}</Text> {tr(`עם ${n.label}`)} · {tr(m.last ? 'הקרון האחרון' : m.car ? `קרון ${m.car}` : 'בדרך')}</Text>
              </View>
            );
          })}
        </View>
      )}

      {others.length > 0 && (
        <View style={st.card}>
          <Text style={st.h3}>חברים ברכבות אחרות</Text>
          {others.map(m => (
            <View key={m.id} style={st.noteRow}>
              <Avatar m={m} size={30} />
              <Text style={[st.body, { flex: 1 }]}><Text style={st.bold}>{m.name}</Text> · {short(m.from)} ← {short(m.to)}, {m.time}{m.car ? `, קרון ${m.car}` : ''}</Text>
            </View>
          ))}
        </View>
      )}

      {/* מה קורה */}
      <View style={st.card}>
        <Text style={[st.h3, { marginBottom: 12 }]}>מה קורה</Text>
        {feed.length === 0 ? <Text style={st.hint}>כאן יופיע כל חבר שמתחבר, עובר קרון או כותב.</Text> :
          feed.slice(0, allFeed ? 10 : 3).map((f, i, arr) => (
            <View key={f.id} style={[st.row, { gap: 12 }]}>
              <View style={{ alignItems: 'center' }}>
                <View style={[st.feedIcon, { backgroundColor: kindColor(f.kind, C) }]}>
                  <Ionicons name={kindIcon(f.kind)} size={14} color="#fff" />
                </View>
                {i < arr.length - 1 && <View style={st.feedLine} />}
              </View>
              <View style={{ flex: 1, paddingBottom: 16, paddingTop: 4 }}>
                <Text style={st.body} numberOfLines={2}>{f.text}</Text>
                <Text style={st.hint}>{hhmm(f.ts)}</Text>
              </View>
            </View>
          ))}
        {feed.length > 3 && (
          <Pressable onPress={() => { tap(); setAllFeed(!allFeed); }} hitSlop={8} style={{ alignSelf: 'flex-start' }}>
            <Text style={[st.hint, { color: C.teal, fontFamily: F.m }]}>{allFeed ? 'פחות' : `עוד ${Math.min(feed.length, 10) - 3}`}</Text>
          </Pressable>
        )}
      </View>
      {openCar != null && (
        <CarView n={openCar} where={where(openCar, cars)} people={byCar(openCar)} meId={s.id} mySeat={s.seatId ?? ''} myCar={myCar} double={double}
          onPick={seat => guard(openCar, false, () => { const same = myCar === openCar && s.seatId === seat; const lastPick = openCar === cars && (s.last || anyLast) && unknown; onChange({ ...s, car: openCar, last: lastPick, approx: false, seatId: same ? '' : seat, floor: same ? s.floor : floorOfSeat(seat), load: myCar === openCar ? s.load : 0 }); })}
          onHere={() => { if (openCar === cars && unknown && anyLast) pickLast(); else pickCar(openCar); setOpenCar(null); }}
          onDouble={v => onChange({ ...s, double: v, floor: v ? s.floor : 0, seatId: '' })}
          onClose={() => setOpenCar(null)} />
      )}
      <Modal visible={!!confirm} transparent animationType="fade" onRequestClose={() => setConfirm(null)}>
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,.5)', justifyContent: 'center', padding: 24 }}>
          <View style={[st.card, { gap: 12, alignItems: 'stretch' }]}>
            <Text style={[st.h1, { textAlign: 'center' }]}>עליתם לרכבת? 🚆</Text>
            <Text style={[st.body, { textAlign: 'center', color: C.mut }]}>החברים יראו שאתם {confirm?.last ? 'בקרון האחרון' : `בקרון ${confirm?.n}`}</Text>
            <Btn label={confirm?.last ? 'כן, אני בקרון האחרון' : `כן, אני בקרון ${confirm?.n}`} icon="checkmark" onPress={() => { const c = confirm; setConfirm(null); c?.go(); }} />
            <Pressable onPress={() => setConfirm(null)} style={{ padding: 10, alignItems: 'center' }}><Text style={[st.body, { color: C.mut }]}>לא, רק מסתכל/ת</Text></Pressable>
          </View>
        </View>
      </Modal>
      <CountCars visible={counting} onClose={() => setCounting(false)} onDone={(car, last) => { setCounting(false); board(car, last); }} />
      <Modal visible={askBoard} transparent animationType="fade" onRequestClose={() => onChange({ ...s, asked: tk })}>
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,.5)', justifyContent: 'flex-end' }}>
          <View style={[st.card, { borderBottomLeftRadius: 0, borderBottomRightRadius: 0, paddingBottom: 36, marginTop: 0, gap: 10 }]}>
            <Text style={[st.h1, { textAlign: 'center' }]}>הרכבת מגיעה! 🚆</Text>
            <Text style={[st.body, { textAlign: 'center', marginBottom: 4 }]}>איך תדעו לאיזה קרון עליתם?</Text>
            <Pressable onPress={() => { tap(); setCounting(true); }} style={[st.rowC, { gap: 12, padding: 14, borderRadius: 14, backgroundColor: C.teal }]}>
              <Text style={{ fontSize: 22 }}>👆</Text>
              <Text style={[st.body, st.bold, { color: '#fff', flex: 1 }]}>לספור קרונות כשהיא נכנסת</Text>
            </Pressable>
            {([[1, 'עמדתי בקצה הקדמי – קרון 1'], [-1, 'עמדתי בקצה האחורי – הקרון האחרון']] as [number, string][]).map(([n, l]) => (
              <Pressable key={l} onPress={() => { tap(); if (n === -1) { onChange({ ...s, boarded: tk, last: true, car: cars, approx: false, seatId: '' }); } else board(n); }} style={[st.empty, { borderStyle: 'solid', marginTop: 0 }]}>
                <Ionicons name="checkmark-circle-outline" size={20} color={C.teal} />
                <Text style={[st.body, { flex: 1 }]}>{l}</Text>
              </Pressable>
            ))}
            <Pressable onPress={() => onChange({ ...s, asked: tk })} style={{ padding: 10, alignItems: 'center' }}><Text style={[st.body, { color: C.mut }]}>{s.gps ? 'אחר כך – אזהה כשהרכבת יוצאת' : 'אחר כך'}</Text></Pressable>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

/** מיקום הקרון במילים – לפי כיוון הנסיעה */
export function where(n: number, cars: number) {
  if (n === 1) return 'ראשון מקדימה';
  if (n === cars) return 'אחרון';
  if (n <= cars / 3) return 'בחלק הקדמי';
  if (n > (cars * 2) / 3) return 'בחלק האחורי';
  return 'באמצע';
}
