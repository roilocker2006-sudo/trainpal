// מבט על קרון מבפנים: קומה עליונה / תחתונה, כל המושבים, ואיפה כל חבר יושב.
// מספרי מושבים: U = עליונה, L = תחתונה, S = רכבת בקומה אחת · שורה · A/B/C/D (A,D ליד החלון)
import { useState } from 'react';
import { Modal, Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import { Text } from '../T';
import { Ionicons } from '../Icon';
import { Member, Floor } from '../useGroup';
import { F, useT } from '../theme';
import { Avatar, tap } from '../ui';

export type Deck = 'U' | 'L' | 'S';
const ROWS: Record<Deck, number> = { U: 12, L: 10, S: 16 };
const COLS = ['A', 'B', 'C', 'D'] as const;
export const SEAT_RE = /^[ULS]-\d{1,2}-[A-D]$/;
export const deckOf = (seat?: string): Deck | null => (seat && SEAT_RE.test(seat) ? (seat[0] as Deck) : null);
export const floorOfSeat = (seat?: string): Floor => ({ U: 2, L: 1, S: 0 } as const)[deckOf(seat) ?? 'S'];
export function seatName(seat?: string) {
  if (!seat || !SEAT_RE.test(seat)) return '';
  const [d, r, c] = seat.split('-');
  return `${d === 'U' ? 'למעלה · ' : d === 'L' ? 'למטה · ' : ''}שורה ${r} · ${c === 'A' || c === 'D' ? 'חלון' : 'מעבר'}`;
}
const partner = (c: string) => ({ A: 'B', B: 'A', C: 'D', D: 'C' } as Record<string, string>)[c];

type Props = {
  n: number; where: string; people: Member[]; meId: string; mySeat: string; myCar: number; double: boolean;
  onPick: (seat: string) => void; onHere: () => void; onDouble: (d: boolean) => void; onClose: () => void;
};

export default function CarView({ n, where, people, meId, mySeat, myCar, double, onPick, onHere, onDouble, onClose }: Props) {
  const { st, C } = useT();
  const { width } = useWindowDimensions();
  const myDeck = myCar === n ? deckOf(mySeat) : null;
  const [deck, setDeck] = useState<Deck>(double ? (myDeck && myDeck !== 'S' ? myDeck : 'U') : 'S');
  const d: Deck = double ? (deck === 'S' ? 'U' : deck) : 'S';
  const bySeat = new Map(people.filter(p => p.seatId && deckOf(p.seatId) === d).map(p => [p.seatId!, p]));
  const freeNext = new Set(people.filter(p => p.seat && p.id !== meId && deckOf(p.seatId) === d).map(p => { const [a, r, c] = p.seatId!.split('-'); return `${a}-${r}-${partner(c)}`; }));
  const noSeat = people.filter(p => !p.seatId || (double ? deckOf(p.seatId) === 'S' : deckOf(p.seatId) !== 'S'));
  const count = (x: Deck) => people.filter(p => deckOf(p.seatId) === x).length;
  const seat = Math.min(46, Math.floor((Math.min(width, 480) - 32 - 40 - 30) / 4.6));

  const Seat = ({ id, back }: { id: string; back: 'top' | 'bottom' }) => {
    const p = bySeat.get(id);
    const mine = myCar === n && mySeat === id;
    const free = !p && freeNext.has(id);
    return (
      <Pressable onPress={() => { tap(); onPick(id); }} accessibilityLabel={`${seatName(id)}${p ? `, ${p.name}` : free ? ', פנוי ליד חבר' : ''}`}
        style={{ width: seat, height: seat, padding: 2 }}>
        <View style={{ flex: 1, borderRadius: 9, backgroundColor: mine ? C.coral : p ? C.tealSoft : free ? '#d9f6e6' : C.tile, borderWidth: 1.5, borderColor: mine ? C.coral : p ? p.color : free ? C.green : C.line, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
          <View style={{ position: 'absolute', left: 3, right: 3, height: 5, borderRadius: 3, backgroundColor: mine ? 'rgba(255,255,255,.6)' : C.off, [back]: 2 }} />
          {p ? <Avatar m={p} size={seat - 14} me={p.id === meId} /> : free ? <Ionicons name="add" size={18} color={C.green} /> : mine ? <Text style={{ color: '#fff', fontFamily: F.b, fontSize: 12 }}>אני</Text> : null}
        </View>
      </Pressable>
    );
  };

  const rows = ROWS[d];
  const bays: number[][] = [];
  for (let r = 1; r <= rows; r += 2) bays.push(r + 1 <= rows ? [r, r + 1] : [r]);

  const Ends = ({ label }: { label: string }) => (
    <View style={[st.rowC, { justifyContent: 'space-between', paddingVertical: 10, paddingHorizontal: 6, backgroundColor: C.off, borderRadius: 12, marginVertical: 6 }]}>
      <View style={{ width: 6, height: 26, borderRadius: 3, backgroundColor: C.teal }} />
      <View style={[st.rowC, { gap: 6 }]}>
        <Ionicons name={label.includes('מדרגות') ? 'git-commit-outline' : 'exit-outline'} size={14} color={C.mut} />
        <Text style={[st.hint, { fontSize: 12 }]}>{label}</Text>
      </View>
      <View style={{ width: 6, height: 26, borderRadius: 3, backgroundColor: C.teal }} />
    </View>
  );

  return (
    <Modal visible animationType="slide" onRequestClose={onClose}>
      <ScrollView style={{ backgroundColor: C.bg }} contentContainerStyle={{ padding: 16, paddingTop: 52, paddingBottom: 40 }}>
        <View style={st.between}>
          <View>
            <Text style={st.h1}>קרון {n}</Text>
            <Text style={st.hint}>{where} · {people.length ? `${people.length} חברים` : 'אין פה חברים עדיין'}</Text>
          </View>
          <Pressable onPress={onClose} hitSlop={12} accessibilityLabel="סגירה"><Ionicons name="close" size={28} color={C.ink} /></Pressable>
        </View>

        {/* סוג הרכבת */}
        <View style={[st.row, { gap: 8, marginTop: 14 }]}>
          {([[true, 'דו־קומתית'], [false, 'קומה אחת']] as [boolean, string][]).map(([v, l]) => (
            <Pressable key={l} onPress={() => { tap(); onDouble(v); setDeck(v ? 'U' : 'S'); }} style={[st.chip, double === v && { backgroundColor: C.deep, borderColor: C.deep }]}>
              <Text style={[st.chipText, double === v && { color: '#fff' }]}>{l}</Text>
            </Pressable>
          ))}
        </View>

        {/* חתך צד של הקרון – לוחצים על קומה */}
        {double && (
          <View style={{ marginTop: 16, alignItems: 'center' }}>
            <View style={{ width: '100%', maxWidth: 420, height: 112, borderRadius: 22, backgroundColor: C.card, borderWidth: 2, borderColor: C.line, padding: 8, justifyContent: 'space-between' }}>
              {(['U', 'L'] as Deck[]).map(x => {
                const on = d === x;
                return (
                  <Pressable key={x} onPress={() => { tap(); setDeck(x); }} style={[st.rowC, { height: 44, borderRadius: 12, paddingHorizontal: 10, gap: 6, backgroundColor: on ? C.teal : C.tile, marginHorizontal: x === 'L' ? 34 : 0 }]}>
                    {Array.from({ length: x === 'U' ? 7 : 5 }, (_, i) => <View key={i} style={{ flex: 1, height: 16, borderRadius: 5, backgroundColor: on ? 'rgba(255,255,255,.35)' : C.tealLine }} />)}
                    <Text style={{ fontFamily: F.b, fontSize: 13, color: on ? '#fff' : C.ink, marginStart: 6 }}>{x === 'U' ? 'עליונה' : 'תחתונה'}{count(x) ? ` · ${count(x)}` : ''}</Text>
                  </Pressable>
                );
              })}
              <View style={{ position: 'absolute', bottom: -9, left: 40, width: 18, height: 18, borderRadius: 9, backgroundColor: C.ink }} />
              <View style={{ position: 'absolute', bottom: -9, left: 64, width: 18, height: 18, borderRadius: 9, backgroundColor: C.ink }} />
              <View style={{ position: 'absolute', bottom: -9, right: 40, width: 18, height: 18, borderRadius: 9, backgroundColor: C.ink }} />
              <View style={{ position: 'absolute', bottom: -9, right: 64, width: 18, height: 18, borderRadius: 9, backgroundColor: C.ink }} />
            </View>
            <Text style={[st.hint, { marginTop: 16 }]}>לחצו על קומה כדי לראות את המושבים בה</Text>
          </View>
        )}

        {/* תוכנית המושבים */}
        <View style={[st.card, { paddingHorizontal: 14, alignItems: 'center' }]}>
          <View style={[st.rowC, { gap: 6, marginBottom: 4 }]}>
            <Ionicons name="arrow-up" size={14} color={C.teal} />
            <Text style={[st.hint, { color: C.teal, fontFamily: F.m }]}>קדימה – כיוון הנסיעה</Text>
          </View>
          <View style={{ alignSelf: 'stretch' }}>
            <Ends label={d === 'S' ? 'דלתות' : d === 'U' ? 'מדרגות לקומה התחתונה' : 'מדרגות · דלתות'} />
          </View>
          <View style={[st.row, { gap: 0, alignItems: 'flex-start' }]}>
            <Text style={[st.hint, { width: 22, fontSize: 10, textAlign: 'center', marginTop: 4 }]}>חלון</Text>
            <View>
              {bays.map((bay, bi) => (
                <View key={bi} style={{ marginBottom: 8 }}>
                  {bay.map((r, k) => (
                    <View key={r}>
                      <View style={[st.row, { alignItems: 'center' }]}>
                        <Seat id={`${d}-${r}-A`} back={k === 0 ? 'top' : 'bottom'} />
                        <Seat id={`${d}-${r}-B`} back={k === 0 ? 'top' : 'bottom'} />
                        <View style={{ width: seat * 0.6, alignItems: 'center' }}><Text style={[st.hint, { fontSize: 10 }]}>{r}</Text></View>
                        <Seat id={`${d}-${r}-C`} back={k === 0 ? 'top' : 'bottom'} />
                        <Seat id={`${d}-${r}-D`} back={k === 0 ? 'top' : 'bottom'} />
                      </View>
                      {k === 0 && bay.length === 2 && (
                        <View style={[st.row, { alignItems: 'center' }]}>
                          <View style={{ width: seat * 2 - 10, height: 7, borderRadius: 3, backgroundColor: C.off, marginHorizontal: 5 }} />
                          <View style={{ width: seat * 0.6 }} />
                          <View style={{ width: seat * 2 - 10, height: 7, borderRadius: 3, backgroundColor: C.off, marginHorizontal: 5 }} />
                        </View>
                      )}
                    </View>
                  ))}
                  {d === 'S' && bi === Math.floor(bays.length / 2) - 1 && <Ends label="דלתות" />}
                </View>
              ))}
            </View>
            <Text style={[st.hint, { width: 22, fontSize: 10, textAlign: 'center', marginTop: 4 }]}>חלון</Text>
          </View>
          <View style={{ alignSelf: 'stretch' }}>
            <Ends label={d === 'U' ? 'מדרגות לקומה התחתונה' : 'דלתות'} />
          </View>
          <View style={[st.row, { gap: 14, flexWrap: 'wrap', justifyContent: 'center', marginTop: 6 }]}>
            {[[C.coral, 'אני'], [C.tealSoft, 'חבר'], ['#d9f6e6', 'פנוי ליד חבר']].map(([c, l]) => (
              <View key={l} style={[st.rowC, { gap: 5 }]}><View style={{ width: 14, height: 14, borderRadius: 4, backgroundColor: c, borderWidth: 1, borderColor: C.line }} /><Text style={st.hint}>{l}</Text></View>
            ))}
          </View>
        </View>

        {noSeat.length > 0 && (
          <View style={st.card}>
            <Text style={st.h3}>בקרון, בלי מושב מסומן</Text>
            <View style={[st.row, { flexWrap: 'wrap', gap: 10, marginTop: 10 }]}>
              {noSeat.map(p => (
                <View key={p.id} style={[st.rowC, { gap: 6 }]}><Avatar m={p} size={28} me={p.id === meId} /><Text style={st.body}>{p.id === meId ? 'אני' : p.name}</Text></View>
              ))}
            </View>
          </View>
        )}

        <Text style={[st.hint, { textAlign: 'center', marginTop: 14 }]}>לחצו על המושב שלכם כדי שהחברים יראו בדיוק איפה אתם. הסידור להמחשה – בכל רכבת הוא קצת שונה.</Text>
        {myCar !== n && (
          <Pressable onPress={() => { tap(); onHere(); }} style={({ pressed }) => [st.btn, { marginTop: 14 }, pressed && { opacity: .9 }]}>
            <Text style={st.btnText}>אני בקרון הזה (בלי מושב)</Text>
          </Pressable>
        )}
      </ScrollView>
    </Modal>
  );
}
