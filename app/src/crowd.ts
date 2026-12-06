// עומס מכל הנוסעים: דיווחים אנונימיים מכל משתמשי האפליקציה באותה רכבת (עכשיו),
// ותחזית לפי ההיסטוריה של אותה רכבת בימים אחרים (בדרך כלל).
import { useEffect, useState } from 'react';
import { supabase } from './useGroup';
import { TAG_IDS } from './tags';
export { TAGS, TAG_IDS, tagInfo } from './tags';


export type CarCrowd = { now?: { load: number; n: number; ago: number }; usual?: { load: number; n: number }; tags?: Record<string, number> };
export type Crowd = Record<number, CarCrowd>;

type Row = { car: number; kind: 'now' | 'usual'; reports: number; avg_load: number; last_at: string };
type TagRow = { car: number; kind: 'now' | 'usual'; tag: string; n: number };

export function useCrowd(train: string | undefined, demo: boolean): Crowd {
  const [c, setC] = useState<Crowd>({});
  useEffect(() => {
    setC({});
    if (demo) { setC(DEMO); return; }
    if (!train || !supabase) return;
    let on = true;
    const load = async () => {
      try {
        // החישוב המדויק (3.3); אם עוד לא עודכן בשרת – החישוב הישן
        const d = +train.split('@')[1];
        const day = d ? new Date(Math.floor(d / 10000), Math.floor(d / 100) % 100 - 1, d % 100).getDay() : new Date().getDay();
        let res = await supabase!.rpc('car_loads2', { p_train: train, p_weekend: day === 5 || day === 6 });
        if (res.error) res = await supabase!.rpc('car_loads', { p_train: train });
        const { data, error } = res;
        if (error || !on) return;
        const out: Crowd = {};
        for (const r of (data as Row[]) ?? []) {
          const x = (out[r.car] ||= {});
          if (r.kind === 'now') x.now = { load: Math.round(+r.avg_load), n: +r.reports, ago: Math.max(0, Math.round((Date.now() - Date.parse(r.last_at)) / 60000)) };
          else if (+r.reports >= 2) x.usual = { load: Math.round(+r.avg_load), n: +r.reports };
        }
        // תגיות: מה שדווח היום, ואם אין – מה שחוזר בדרך כלל (לפחות פעמיים)
        const tr = await supabase!.rpc('car_tags', { p_train: train });
        if (!tr.error && on) {
          const rows = (tr.data as TagRow[]) ?? [];
          for (const r of rows) {
            if (!TAG_IDS.includes(r.tag)) continue;
            const hasNow = rows.some(x => x.car === r.car && x.kind === 'now');
            if (r.kind === 'usual' && (hasNow || +r.n < 2)) continue;
            const x = (out[r.car] ||= {});
            (x.tags ||= {})[r.tag] = +r.n;
          }
        }
        setC(out);
      } catch {}
    };
    load();
    const t = setInterval(load, 60000);
    return () => { on = false; clearInterval(t); };
  }, [train, demo]);
  return c;
}

/** העומס הכי טוב שידוע לקרון: חברים > נוסעים עכשיו > בדרך כלל */
export function bestLoad(friends: number, c?: CarCrowd): { v: number; src: 'friends' | 'now' | 'usual' } | null {
  if (friends) return { v: friends, src: 'friends' };
  if (c?.now) return { v: c.now.load, src: 'now' };
  if (c?.usual) return { v: c.usual.load, src: 'usual' };
  return null;
}

/** כמה אפשר לסמוך על העומס של קרון: חברים או 3+ נוסעים עכשיו = גבוהה; נוסע 1–2 עכשיו או הרבה היסטוריה = בינונית; מעט היסטוריה = נמוכה */
export type Conf = 'high' | 'mid' | 'low';
export function confOf(friends: number, c?: CarCrowd): Conf | null {
  if (friends || (c?.now && c.now.n >= 3)) return 'high';
  if (c?.now || (c?.usual && c.usual.n >= 6)) return 'mid';
  if (c?.usual) return 'low';
  return null;
}
export const CONF_TEXT: Record<Conf, string> = { high: 'ודאות גבוהה', mid: 'ודאות בינונית', low: 'ודאות נמוכה' };

export function crowdText(c?: CarCrowd): string {
  if (c?.now) return `${c.now.n} ${c.now.n === 1 ? 'נוסע דיווח' : 'נוסעים דיווחו'} ${c.now.ago < 2 ? 'עכשיו' : `לפני ${c.now.ago} דק'`}`;
  if (c?.usual) return `בדרך כלל ברכבת הזו (${c.usual.n} דיווחים)`;
  return '';
}

const DEMO: Crowd = {
  1: { now: { load: 3, n: 4, ago: 3 }, tags: { loud: 2 } },
  2: { usual: { load: 1, n: 9 }, tags: { quiet: 5, plug: 3 } },
  4: { now: { load: 2, n: 2, ago: 6 }, tags: { cold: 2 } },
};

/** תגיות לקרון: מהחברים שבו ומהנוסעים. מחזיר את הבולטות, הכי מדווחות קודם */
export function carTags(people: { tags?: string[] }[], c?: CarCrowd): string[] {
  const n: Record<string, number> = { ...(c?.tags ?? {}) };
  for (const p of people) for (const t of p.tags ?? []) n[t] = (n[t] ?? 0) + 1;
  // סותרים (שקט/רועש, קר/חם): מנצח מי שדווח יותר
  for (const [a, b] of [['quiet', 'loud'], ['cold', 'hot']]) if (n[a] && n[b]) { if (n[a] >= n[b]) delete n[b]; else delete n[a]; }
  return Object.keys(n).filter(k => n[k] > 0).sort((a, b) => n[b] - n[a]);
}
