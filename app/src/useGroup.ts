import { TAG_IDS } from './tags';
import { useEffect, useRef, useState, useCallback } from 'react';
import { createClient, RealtimeChannel } from '@supabase/supabase-js';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config';
import { DEMO_CODE, getRoom, hasSupabase, testHost } from './live';

export type Trip = { from: string; to: string; time: string; train?: string; arr?: string; then?: Leg }; // then = הרכבת אחרי ההחלפה (רק במכשיר)
export type Leg = { to: string; time: string; arr: string; train: string }; // train = מספר רכבת@תאריך מלוח הזמנים הרשמי
export type Floor = 0 | 1 | 2; // 0 = רכבת רגילה / לא צוין, 1 = קומה תחתונה, 2 = קומה עליונה
export type Need = '' | 'wheelchair' | 'stroller' | 'bike';
export type Member = Trip & {
  id: string; name: string; color: string; car: number; note: string;
  load: number; // 0 = לא דווח, 1 פנוי, 2 בינוני, 3 עמוס
  floor: Floor; need: Need; cars: number;
  emoji: string; // אימוג'י במקום אות (ריק = האות הראשונה של השם)
  seat: boolean; // יש לי מקום פנוי לידי
  approx?: boolean; // לא בטוח/ה במספר הקרון
  last?: boolean; // בקרון האחרון (גם כשלא יודעים כמה קרונות יש)
  seatId?: string; // המושב המדויק, למשל U-3-A
  meet?: number; meetTs?: number; // קרון מפגש שהציע/ה לקבוצה
  dl?: number; dlTs?: number; // איחור הרכבת בדקות, לפי ה-GPS של מי שעליה, ומתי נמדד
  tags?: string[]; // תגיות לקרון שלי: שקט, קר, שקע...
  lt?: number; // מתי דיווחתי (או אישרתי שוב) את העומס
};
export type Poke = { id: string; from: string; to: string; name: string; color: string; emoji: string; kind: PokeKind; ts: number };
export type PokeKind = 'wave' | 'come' | 'save' | 'where';
export const POKES: Record<PokeKind, { icon: string; text: (car: number) => string; label: string }> = {
  wave: { icon: '👋', label: 'נפנוף', text: () => 'מנפנף/ת לך' },
  come: { icon: '🚃', label: 'בוא/י לקרון שלי', text: car => car ? `קורא/ת לך לקרון ${car}` : 'קורא/ת לך' },
  save: { icon: '💺', label: 'תשמור/י לי מקום', text: () => 'מבקש/ת שתשמור/י מקום' },
  where: { icon: '🔎', label: 'איפה את/ה?', text: () => 'שואל/ת איפה את/ה' },
};
export type FeedItem = { id: string; text: string; ts: number; kind: 'join' | 'leave' | 'move' | 'msg' };
export type Message = { id: string; from: string; name: string; color: string; text: string; ts: number };

export const supabase = !hasSupabase
  ? null
  : createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: false } });

// חברים באותה רכבת אמיתית נחשבים יחד גם אם עלו או ירדו בתחנות שונות
export const tripKey = (t: Trip) => (t.train ? `T:${t.train}` : `${t.from}|${t.to}|${t.time}`);
const rid = () => Math.random().toString(36).slice(2) + Date.now().toString(36);

/**
 * מצטרף לקבוצת חברים לפי קוד:
 * - Presence: כל המכשירים רואים מי מחובר עכשיו ובאיזה קרון, ומתי מישהו מתחבר / עובר / מתנתק.
 * - Broadcast: הודעות צ'אט ותגובות מהירות בתוך הקבוצה.
 * - דיווחי עומס נשמרים בטבלה load_reports (אם קיימת) – הבסיס ללוח בקרה של עומס.
 */
export function useGroup(groupCode: string | null, me: Member | null) {
  const [members, setMembers] = useState<Record<string, Member>>({});
  const [feed, setFeed] = useState<FeedItem[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [connected, setConnected] = useState(false);
  const prev = useRef<Record<string, Member>>({});
  const chan = useRef<RealtimeChannel | null>(null);
  const meRef = useRef(me);
  meRef.current = me;
  const demoReply = useRef<(m: Message) => void>(() => {});
  const demoPoke = useRef<(p: Poke) => void>(() => {});
  const mode = useRef<'demo' | 'supabase' | 'room' | 'none'>('none');
  const roomPub = useRef<null | (() => void)>(null);
  const outbox = useRef<{ msgs: Message[]; pokes: Poke[] }>({ msgs: [], pokes: [] });

  const push = useCallback((kind: FeedItem['kind'], text: string) => {
    setFeed(f => [{ id: rid(), kind, text, ts: Date.now() }, ...f].slice(0, 40));
  }, []);

  const [poke, setPoke] = useState<Poke | null>(null);

  const gotPoke = useCallback((p: Poke) => {
    if (p.to !== meRef.current?.id) return;
    setPoke(p);
    const who = prev.current[p.from];
    push('msg', `${POKES[p.kind].icon} ${p.name} ${POKES[p.kind].text(who?.car ?? 0)}`);
  }, [push]);

  const addMessage = useCallback((m: Message) => {
    setMessages(list => (list.some(x => x.id === m.id) ? list : [...list, m].slice(-200)));
    if (m.from !== meRef.current?.id) push('msg', `${m.name}: ${m.text}`);
  }, [push]);

  // משווה בין המצב הקודם לחדש ויוצר אירועים
  const apply = useCallback((next: Record<string, Member>) => {
    const myId = meRef.current?.id;
    if (myId && meRef.current) next = { ...next, [myId]: meRef.current };
    const old = prev.current;
    for (const [id, m] of Object.entries(next)) {
      if (id === myId) continue;
      const o = old[id];
      if (!o) push('join', `${m.name} התחבר/ה · ${m.last ? 'הקרון האחרון' : m.car ? `קרון ${m.car}` : 'עוד לא ברכבת'}`);
      else if (o.car !== m.car || !!o.last !== !!m.last || tripKey(o) !== tripKey(m)) { if (m.last || m.car) push('move', `${m.name} ${o.car || o.last ? 'עבר/ה' : 'עלה/תה'} ${m.last ? 'לקרון האחרון' : `לקרון ${m.car}`}`); }
      else if (m.meet && m.meetTs !== o.meetTs) push('move', `📍 ${m.name} מזמין/ה את כולם ${m.meet === 99 ? 'לקרון האחרון' : `לקרון ${m.meet}`}`)
      else if (o.load !== m.load && m.load === 3) push('move', `${m.name}: קרון ${m.car} עמוס`);
    }
    for (const [id, o] of Object.entries(old)) {
      if (id !== myId && !next[id]) push('leave', `${o.name} התנתק/ה`);
    }
    prev.current = next;
    setMembers(next);
  }, [push]);

  useEffect(() => {
    if (!groupCode || !meRef.current) return;
    setFeed([]); setMessages([]);
    prev.current = {};
    if (groupCode.toUpperCase() === DEMO_CODE || (!hasSupabase && typeof window === 'undefined')) {
      mode.current = 'demo';
      return startDemo(meRef.current, apply, setConnected, addMessage, demoReply, gotPoke, demoPoke);
    }
    if (!hasSupabase) {
      // גרסת הדפדפן: חדר חי משותף, ואם אין – הדגמה
      let stop: (() => void) | null = null, dead = false;
      getRoom().then(room => {
        if (dead) return;
        if (!room) { mode.current = 'demo'; stop = startDemo(meRef.current!, apply, setConnected, addMessage, demoReply, gotPoke, demoPoke); return; }
        mode.current = 'room';
        stop = startRoom(room, groupCode, meRef, outbox, apply, setConnected, addMessage, gotPoke, roomPub);
      });
      return () => { dead = true; stop?.(); mode.current = 'none'; roomPub.current = null; outbox.current = { msgs: [], pokes: [] }; };
    }
    mode.current = 'supabase';

    const ch = supabase!.channel(`group:${groupCode.toLowerCase()}`, {
      config: { presence: { key: meRef.current.id }, broadcast: { self: false } },
    });
    ch.on('presence', { event: 'sync' }, () => {
      const state = ch.presenceState<Member>();
      const next: Record<string, Member> = {};
      for (const [key, list] of Object.entries(state)) {
        const last = list[list.length - 1];
        if (last) next[key] = { ...(last as unknown as Member), id: key };
      }
      apply(next);
    })
      .on('broadcast', { event: 'msg' }, ({ payload }) => addMessage(payload as Message))
      .on('broadcast', { event: 'poke' }, ({ payload }) => gotPoke(payload as Poke))
      .subscribe(async status => {
        setConnected(status === 'SUBSCRIBED');
        if (status === 'SUBSCRIBED' && meRef.current) await ch.track(meRef.current);
      });
    chan.current = ch;
    return () => { ch.untrack(); supabase!.removeChannel(ch); chan.current = null; setConnected(false); };
  }, [groupCode, apply, addMessage, gotPoke]);

  // כל שינוי שלי נשלח לכולם
  const lastLoad = useRef('');
  const tokFor = useRef({ k: '', t: '' });
  useEffect(() => {
    if (!me) return;
    if (mode.current === 'demo') { apply({ ...prev.current }); return; }
    if (mode.current === 'room') { apply({ ...prev.current }); roomPub.current?.(); return; }
    if (mode.current !== 'supabase') return;
    chan.current?.track(me);
    // שמירת דיווח עומס (לא חוסם; אם הטבלה לא קיימת פשוט מתעלמים)
    const tags = me.tags ?? [];
    const k = `${tripKey(me)}|${me.car}|${me.load}|${tags.join(',')}|${me.lt ?? ''}`;
    if ((me.load > 0 || tags.length > 0) && me.car > 0 && k !== lastLoad.current) {
      lastLoad.current = k;
      const row: Record<string, unknown> = { from_station: me.from, to_station: me.to, dep_time: me.time, car: me.car, load: me.load };
      // עם מספר הרכבת (לעומס מכל הנוסעים); אם העמודה עוד לא נוספה בשרת – בלי
      // מזהה אקראי לנסיעה הזו בלבד – כדי שכל נוסע ייספר פעם אחת בכל קרון (מתחלף בכל נסיעה, לא קשור אליך)
      const tk = tripKey(me);
      if (tokFor.current.k !== tk) tokFor.current = { k: tk, t: Math.random().toString(36).slice(2, 12) };
      const full = me.train ? { ...row, train: me.train, ...(tags.length ? { tags } : {}), tok: tokFor.current.t } : row;
      const tries = me.train ? [full, { ...row, train: me.train, ...(tags.length ? { tags } : {}) }, row] : [row];
      const go = (i: number) => { supabase!.from('load_reports').insert(tries[i]).then(({ error }) => { if (error && i + 1 < tries.length) go(i + 1); }, () => {}); };
      (testHost ? undefined : go(0));
    }
  }, [me, apply]);

  const send = useCallback((text: string) => {
    const m = meRef.current;
    if (!m || !text.trim()) return;
    const msg: Message = { id: rid(), from: m.id, name: m.name, color: m.color, text: text.trim().slice(0, 300), ts: Date.now() };
    addMessage(msg);
    if (mode.current === 'demo') demoReply.current(msg);
    else if (mode.current === 'room') { outbox.current.msgs = [...outbox.current.msgs, { ...msg, text: msg.text.slice(0, 200) }].slice(-4); roomPub.current?.(); }
    else chan.current?.send({ type: 'broadcast', event: 'msg', payload: msg });
  }, [addMessage]);

  const sendPoke = useCallback((to: string, kind: PokeKind) => {
    const m = meRef.current;
    if (!m) return;
    const p: Poke = { id: rid(), from: m.id, to, name: m.name, color: m.color, emoji: m.emoji, kind, ts: Date.now() };
    if (mode.current === 'demo') demoPoke.current(p);
    else if (mode.current === 'room') { outbox.current.pokes = [...outbox.current.pokes, p].slice(-3); roomPub.current?.(); }
    else chan.current?.send({ type: 'broadcast', event: 'poke', payload: p });
  }, []);

  return { members, feed, messages, connected, send, poke, sendPoke, clearPoke: () => setPoke(null) };
}

// ---------- חדר חי (גרסת הדפדפן) ----------
const str = (v: unknown, n: number) => (typeof v === 'string' ? v.slice(0, n) : '');
const num = (v: unknown, lo: number, hi: number, d: number) => (typeof v === 'number' && isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v))) : d);
const COLOR = /^#[0-9a-fA-F]{6}$/;
// מה שמגיע ממכשירים אחרים לא בטוח – בונים מחדש רק שדות מוכרים
function cleanMember(x: any): Member | null {
  if (!x || typeof x !== 'object' || typeof x.id !== 'string' || !x.id) return null;
  const need = ['', 'wheelchair', 'stroller', 'bike'].includes(x.need) ? x.need : '';
  return {
    id: str(x.id, 40), name: str(x.name, 20) || 'חבר/ה', color: COLOR.test(x.color) ? x.color : '#2a9d8f',
    car: num(x.car, 0, 16, 0), note: str(x.note, 60), load: num(x.load, 0, 3, 0), floor: num(x.floor, 0, 2, 0) as Floor,
    need, cars: num(x.cars, 0, 16, 0), last: x.last === true, emoji: str(x.emoji, 8), seat: x.seat === true, approx: x.approx === true, seatId: typeof x.seatId === 'string' && /^[ULS]-\d{1,2}-[A-D]$/.test(x.seatId) ? x.seatId : undefined, meet: x.meet === 99 ? 99 : num(x.meet, 0, 16, 0), meetTs: num(x.meetTs, 0, 9e15, 0), dl: num(x.dl, -10, 180, 0), dlTs: num(x.dlTs, 0, 9e15, 0), tags: Array.isArray(x.tags) ? x.tags.filter((t: unknown) => typeof t === 'string' && TAG_IDS.includes(t)).slice(0, 6) : [],
    from: str(x.from, 40), to: str(x.to, 40), time: str(x.time, 5), train: x.train ? str(x.train, 30) : undefined, arr: x.arr ? str(x.arr, 5) : undefined,
  };
}

function startRoom(
  lobby: any, code: string, meRef: { current: Member | null }, outbox: { current: { msgs: Message[]; pokes: Poke[] } },
  apply: (n: Record<string, Member>) => void, setConnected: (b: boolean) => void,
  addMessage: (m: Message) => void, gotPoke: (p: Poke) => void, pubRef: { current: null | (() => void) },
) {
  let room: any = null, dead = false;
  const offs: (() => void)[] = [];
  const seen = new Set<string>();
  const started = Date.now();
  const pub = () => {
    if (!room || !meRef.current) return;
    const send = () => room.presence({ m: meRef.current, msgs: outbox.current.msgs, pokes: outbox.current.pokes });
    send().catch((e: any) => {
      if (e?.code === 'invalid_argument' && outbox.current.msgs.length) { outbox.current.msgs = outbox.current.msgs.slice(-1); send().catch(() => {}); }
    });
  };
  pubRef.current = pub;
  const name = 'g-' + code.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 40);
  lobby.join(name).then((r: any) => {
    if (dead) { r.leave(); return; }
    room = r;
    offs.push(r.onConnection((c: boolean) => setConnected(c), () => setConnected(false)));
    offs.push(r.onPeers(({ peers }: any) => {
      const next: Record<string, Member> = {};
      for (const p of peers) {
        if (p.isMe) continue;
        const pr = p.presence || {};
        const m = cleanMember(pr.m);
        if (!m) continue;
        next[m.id] = m;
        for (const x of Array.isArray(pr.msgs) ? pr.msgs.slice(-4) : []) {
          const id = str(x?.id, 40), text = str(x?.text, 200);
          if (!id || !text || seen.has(id)) continue;
          seen.add(id);
          addMessage({ id, from: m.id, name: m.name, color: m.color, text, ts: num(x.ts, 0, Date.now() + 60000, Date.now()) });
        }
        for (const x of Array.isArray(pr.pokes) ? pr.pokes.slice(-3) : []) {
          const id = str(x?.id, 40);
          if (!id || seen.has(id)) continue;
          seen.add(id);
          const kind = (['wave', 'come', 'save', 'where'] as PokeKind[]).includes(x.kind) ? x.kind : null;
          if (!kind || num(x.ts, 0, 9e15, 0) < started - 60000) continue; // לא מציגים נפנופים ישנים
          gotPoke({ id, from: m.id, to: str(x.to, 40), name: m.name, color: m.color, emoji: m.emoji, kind, ts: Date.now() });
        }
      }
      apply(next);
    }));
    pub();
  }, () => setConnected(false));
  apply({});
  return () => { dead = true; offs.forEach(f => f()); room?.leave(); pubRef.current = null; setConnected(false); };
}

// ---------- מצב הדגמה: חברים מדומים שמתחברים, עוברים קרון, כותבים ומתנתקים ----------
function startDemo(
  me: Member, apply: (n: Record<string, Member>) => void, setConnected: (b: boolean) => void,
  addMessage: (m: Message) => void, demoReply: { current: (m: Message) => void },
  gotPoke: (p: Poke) => void, demoPoke: { current: (p: Poke) => void },
) {
  const trip = { from: me.from, to: me.to, time: me.time, train: me.train, arr: me.arr };
  const base = { floor: 0 as Floor, need: '' as Need, cars: me.cars, emoji: '', seat: false };
  const people: Member[] = [
    { ...base, id: 'd1', name: 'נועה', color: '#2a9d8f', car: 3, note: 'קומה עליונה', load: 2, floor: 2, emoji: '🦊', seat: true, seatId: 'U-4-A', dl: 4, dlTs: Date.now(), ...trip },
    { ...base, id: 'd2', name: 'איתי', color: '#f4a261', car: 6, note: '', load: 3, emoji: '🎧', last: true, ...trip },
    { ...base, id: 'd3', name: 'מאיה', color: '#6a4c93', car: 3, note: 'ליד הדלת', load: 2, floor: 1, need: 'stroller', seatId: 'L-1-D', ...trip },
    { ...base, id: 'd4', name: 'עומר', color: '#1d7cc4', car: 2, note: '', load: 1, from: 'באר שבע מרכז', to: 'תל אביב השלום', time: '07:40' },
  ];
  const say = (p: Member, text: string) => addMessage({ id: Math.random().toString(36).slice(2), from: p.id, name: p.name, color: p.color, text, ts: Date.now() });
  let state: Record<string, Member> = { [me.id]: me };
  const steps: [number, () => void][] = [
    [1500, () => { state = { ...state, d1: people[0] }; }],
    [3000, () => say(people[0], 'עליתי! קרון 3 למעלה 🙌')],
    [4500, () => { state = { ...state, d2: people[1] }; }],
    [7000, () => { state = { ...state, d4: people[3] }; }],
    [10000, () => { state = { ...state, d3: people[2] }; }],
    [12500, () => say(people[1], 'קרון 6 מפוצץ, עובר קדימה')],
    [15000, () => { state = { ...state, d2: { ...people[1], car: 4, load: 1, last: false } }; }],
    [18000, () => gotPoke({ id: 'p1', from: 'd1', to: me.id, name: 'נועה', color: '#2a9d8f', emoji: '🦊', kind: 'wave', ts: Date.now() })],
    [22000, () => { const { d4, ...rest } = state; state = rest; }],
    [8500, () => { state = { ...state, d1: { ...state.d1, meet: 3, meetTs: Date.now() } }; }],
  ];
  setConnected(true);
  apply(state);
  const timers = steps.map(([ms, fn]) => setTimeout(() => { fn(); apply(state); }, ms));
  demoReply.current = () => {
    const p = Object.values(state).find(x => x.id.startsWith('d'));
    if (p) timers.push(setTimeout(() => say(p, ['סבבה 👍', 'מגיעה!', 'שמרתי לך מקום', 'אני בקרון ' + p.car][Math.floor(Math.random() * 4)]), 1800));
  };
  demoPoke.current = p => {
    const f = state[p.to];
    if (!f) return;
    const reply = { wave: '👋👋', come: 'מגיע/ה!', save: 'שמרתי לך 💺', where: `קרון ${f.car}` }[p.kind];
    timers.push(setTimeout(() => say(f, reply), 1500));
  };
  return () => { timers.forEach(clearTimeout); setConnected(false); demoReply.current = () => {}; demoPoke.current = () => {}; };
}
