import { useEffect, useRef, useState } from 'react';
import { Animated, Modal, Pressable, ScrollView, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Saved } from '../store';
import { FeedItem, Floor, Member, tripKey } from '../useGroup';
import { useIsDemo } from '../live';
import CarView, { floorOfSeat, seatName } from './Car';
import CountCars from './Count';
import { F, TA, useT } from '../theme';
import { Avatar, Btn, DemoBadge, NEEDS, PopIn, carLoad, kindColor, kindIcon, hhmm, loads, minutesUntil, short, tap } from '../ui';

type Props = { header: React.ReactNode; focus: number | null; setFocus: (n: number | null) => void; onFriend: (m: Member) => void; s: Saved; onChange: (s: Saved) => void; members: Record<string, Member>; feed: FeedItem[]; share: () => void; openChat: (text?: string) => void };

export default function TrainTab({ header, focus, setFocus, onFriend, s, onChange, members, feed, share, openChat }: Props) {
  const { st, C } = useT();
  const isDemo = useIsDemo(s.group);
  const L = loads(C);
  const [note, setNote] = useState(s.note);
  const [help, setHelp] = useState(false);
  const [openCar, setOpenCar] = useState<number | null>(null);
  const [counting, setCounting] = useState(false);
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
  const cols = width > 700 ? 4 : cars <= 4 ? 2 : 2;
  const inner = Math.min(width, 900) - 32 - 36;
  const size = (inner - (cols - 1) * 12) / cols;
  const others = all.filter(m => m.id !== s.id && tripKey(m) !== tripKey(s.trip));
  const friends = all.filter(m => m.id !== s.id);
  const notes = onMyTrain.filter(m => m.note && m.id !== s.id);
  const needs = onMyTrain.filter(m => m.need && m.id !== s.id);
  const byCar = (n: number) => onMyTrain.filter(m => carOf(m) === n);
  const pickCar = (n: number, approx = false) => { tap(); onChange({ ...s, car: n, last: false, approx, load: myCar === n ? s.load : 0, seatId: myCar === n ? s.seatId : '' }); };
  const pickLast = () => { tap(); onChange({ ...s, last: true, car: cars, approx: false, load: myCar === cars ? s.load : 0, seatId: myCar === cars ? s.seatId : '' }); };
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
  const showMeet = !!meet || onBoard;
  const walk = (n: number) => { if (!inCar) return `${where(n, cars)} של הרכבת`; const d = n - myCar; return d === 0 ? 'אתם כבר שם 🎉' : `${d > 0 ? 'לכו אחורה' : 'לכו קדימה'} ${Math.abs(d) === 1 ? 'קרון אחד' : `${Math.abs(d)} קרונות`}`; };

  // המלצה: הקרון הכי פנוי לפי דיווחים
  const reported = Array.from({ length: cars }, (_, i) => i + 1).map(n => ({ n, l: carLoad(byCar(n)) })).filter(x => x.l > 0);
  const calm = reported.length >= 2 ? reported.reduce((a, b) => (b.l < a.l ? b : a)) : null;

  return (
    <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 32 }}>
      <View style={{ marginHorizontal: -16 }}>{header}</View>
      {isDemo && <View style={{ marginTop: 12 }}><DemoBadge /></View>}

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

      {/* מחוברים עכשיו */}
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

      {/* הקרונות */}
      <View style={st.card}>
        <View style={st.between}>
          <Text style={st.h3}>הקרונות</Text>
          <View style={st.locoTag}>
            <Ionicons name="train" size={13} color={C.teal} />
            <Text style={st.locoText}>{onMyTrain.length} ברכבת שלך · {unknown ? `לפחות ${cars} קרונות` : `${cars} קרונות`}</Text>
          </View>
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ flexGrow: 1 }}>
          <View style={[st.rowC, st.stripWrap, { gap: 3, flex: 1, minWidth: cars * 34 }]}>
            <View style={st.stripLoco}><Ionicons name="train" size={14} color="#fff" /></View>
            {Array.from({ length: cars }, (_, i) => i + 1).map(n => {
              const ppl = byCar(n);
              const ld = L.find(l => l.v === carLoad(ppl));
              return (
                <View key={n} style={[st.rowC, { flex: 1, gap: 3 }]}>
                  <View style={st.coupler} />
                  <Pressable onPress={() => { tap(); setOpenCar(n); }} style={[st.stripCar, { backgroundColor: ld ? ld.color : ppl.length ? C.tealLine : C.off }, myCar === n && { borderWidth: 2, borderColor: C.coral }]}>
                    <Text style={[st.stripText, { color: ld ? '#fff' : C.ink }]}>{n}</Text>
                    {ppl.length > 0 && <View style={[st.stripBadge, { backgroundColor: ld ? '#fff' : C.teal }]} />}
                  </Pressable>
                </View>
              );
            })}
            {unknown && (
              <View style={[st.rowC, { gap: 3 }]}>
                <View style={st.coupler} />
                <Pressable onPress={() => { tap(); setCounting(true); }} accessibilityLabel="אורך הרכבת לא ידוע – לספור קרונות" style={[st.stripCar, { flex: 0, width: 30, backgroundColor: 'transparent', borderWidth: 1.5, borderStyle: 'dashed', borderColor: C.mut }]}>
                  <Text style={[st.stripText, { color: C.mut }]}>?</Text>
                </Pressable>
              </View>
            )}
          </View>
        </ScrollView>
        {unknown && <Text style={[st.hint, { marginTop: 6 }]}>לא יודעים כמה קרונות יש? לא צריך. מספרים סופרים מהקרון הראשון, והאורך מתעדכן לפי החברים. מי שבסוף לוחץ "הקרון האחרון".</Text>}
        <View style={[st.rowC, { gap: 6, marginBottom: 4 }]}>
          <Ionicons name="arrow-forward" size={14} color={C.teal} />
          <Text style={[st.hint, { fontFamily: F.m, color: C.teal }]}>קדימה = הכיוון שבו נוסעים, לכיוון {short(s.trip.to)}</Text>
        </View>
        <Text style={[st.hint, { marginBottom: 12 }]}>לחצו על קרון כדי לראות את המושבים בפנים · הצבע מראה עומס</Text>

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

        {calm && calm.n !== myCar && (
          <Pressable onPress={() => pickCar(calm.n)} style={[st.empty, { marginTop: 0, marginBottom: 14, borderStyle: 'solid', borderColor: C.green }]}>
            <Ionicons name="sparkles" size={18} color={C.green} />
            <Text style={[st.body, { flex: 1 }]}>לפי הדיווחים, <Text style={st.bold}>קרון {calm.n}</Text> הכי פנוי עכשיו</Text>
            <Text style={[st.hint, { color: C.green, fontFamily: F.b }]}>לעבור</Text>
          </Pressable>
        )}

        <View style={[st.row, { flexWrap: 'wrap', gap: 12 }]}>
          {Array.from({ length: cars }, (_, i) => i + 1).map(n => (
            <CarTile key={n} n={n} pos={where(n, cars)} size={size} people={byCar(n)} mine={myCar === n} focus={focus === n} meId={s.id} onPress={() => { tap(); setOpenCar(n); }} />
          ))}
        </View>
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
        <Text style={st.h3}>כמה עמוס {s.last ? 'בקרון האחרון' : `בקרון ${s.car}`}?</Text>
        <Text style={[st.hint, { marginTop: 4 }]}>הדיווח עוזר לחברים לבחור איפה לעלות</Text>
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
              <Pressable key={l.v} onPress={() => { tap(); onChange({ ...s, load: on ? 0 : l.v }); }}
                style={({ pressed }) => [st.seg, on && { backgroundColor: l.color, borderColor: l.color }, pressed && { opacity: .8 }]}>
                <Ionicons name={l.icon} size={18} color={on ? '#fff' : l.color} />
                <Text style={[st.segText, on && { color: '#fff' }]}>{l.label}</Text>
              </Pressable>
            );
          })}
        </View>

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
                <Text style={[st.body, { flex: 1 }]}><Text style={st.bold}>{m.name}</Text> עם {n.label} · {m.last ? 'הקרון האחרון' : m.car ? `קרון ${m.car}` : 'בדרך'}</Text>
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
          feed.slice(0, 10).map((f, i, arr) => (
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
      </View>
      {openCar != null && (
        <CarView n={openCar} where={where(openCar, cars)} people={byCar(openCar)} meId={s.id} mySeat={s.seatId ?? ''} myCar={myCar} double={double}
          onPick={seat => { const same = myCar === openCar && s.seatId === seat; const lastPick = openCar === cars && (s.last || anyLast) && unknown; onChange({ ...s, car: openCar, last: lastPick, approx: false, seatId: same ? '' : seat, floor: same ? s.floor : floorOfSeat(seat), load: myCar === openCar ? s.load : 0 }); }}
          onHere={() => { if (openCar === cars && unknown && anyLast) pickLast(); else pickCar(openCar); setOpenCar(null); }}
          onDouble={v => onChange({ ...s, double: v, floor: v ? s.floor : 0, seatId: '' })}
          onClose={() => setOpenCar(null)} />
      )}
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

function CarTile({ n, pos, size, people, mine, focus, meId, onPress }: { n: number; pos: string; size: number; people: Member[]; mine: boolean; focus: boolean; meId: string; onPress: () => void }) {
  const { st, C } = useT();
  const ld = loads(C).find(l => l.v === carLoad(people));
  const shown = people.slice(0, 4);
  const scale = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (!focus) return;
    Animated.sequence([
      Animated.timing(scale, { toValue: 1.06, duration: 160, useNativeDriver: true }),
      Animated.spring(scale, { toValue: 1, friction: 4, useNativeDriver: true }),
    ]).start();
  }, [focus]);
  return (
    <Animated.View style={{ transform: [{ scale }] }}>
      <Pressable onPress={onPress} accessibilityLabel={`קרון ${n}, ${pos}, ${people.map(m => m.name).join(', ') || 'אין חברים'}${ld ? `, ${ld.label}` : ''}`}
        style={({ pressed }) => [st.car, { width: size, height: size }, people.length > 0 && st.carFull, mine && st.carMine, focus && st.carFocus, pressed && { opacity: .9 }]}>
        <View style={[st.between, { alignItems: 'flex-start' }]}>
          <View>
            <Text style={st.carLabel}>קרון</Text>
            <Text style={[st.carNo, mine && { color: C.coral }]}>{n}</Text>
            <Text style={[st.hint, { fontSize: 11, marginTop: -2 }]}>{pos}</Text>
          </View>
          {mine && <View style={st.hereTag}><Text style={st.hereText}>את/ה כאן</Text></View>}
        </View>

        {people.length > 0 ? (
          <View style={st.rowC}>
            {shown.map((m, i) => (
              <View key={m.id} style={{ marginStart: i === 0 ? 0 : -8, zIndex: 10 - i }}>
                <PopIn><Avatar m={m} size={36} me={m.id === meId} ring badges /></PopIn>
              </View>
            ))}
            {people.length > 4 && <Text style={[st.hint, { marginStart: 6 }]}>+{people.length - 4}</Text>}
          </View>
        ) : <View />}

        {ld ? (
          <View>
            <View style={[st.row, { gap: 3 }]}>
              {[1, 2, 3].map(i => <View key={i} style={[st.meter, { backgroundColor: ld.v >= i ? ld.color : C.off }]} />)}
            </View>
            <Text style={[st.meterText, { color: ld.color }]}>{ld.label}</Text>
          </View>
        ) : (
          <Text style={[st.hint, { fontSize: 12 }, people.some(p => p.seat && p.id !== meId) && { color: C.green, fontFamily: F.m }]} numberOfLines={1}>{people.some(p => p.seat && p.id !== meId) ? '💺 יש מקום ליד חבר' : people.length ? people.map(m => (m.id === meId ? 'אני' : m.name)).join(', ') : 'פנוי לחברים'}</Text>
        )}
      </Pressable>
    </Animated.View>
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
