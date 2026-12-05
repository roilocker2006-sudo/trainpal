// עומס מכל הנוסעים: דיווחים אנונימיים מכל משתמשי האפליקציה באותה רכבת (עכשיו),
// ותחזית לפי ההיסטוריה של אותה רכבת בימים אחרים (בדרך כלל).
import { useEffect, useState } from 'react';
import { supabase } from './useGroup';

export type CarCrowd = { now?: { load: number; n: number; ago: number }; usual?: { load: number; n: number } };
export type Crowd = Record<number, CarCrowd>;

type Row = { car: number; kind: 'now' | 'usual'; reports: number; avg_load: number; last_at: string };

export function useCrowd(train: string | undefined, demo: boolean): Crowd {
  const [c, setC] = useState<Crowd>({});
  useEffect(() => {
    setC({});
    if (demo) { setC(DEMO); return; }
    if (!train || !supabase) return;
    let on = true;
    const load = async () => {
      try {
        const { data, error } = await supabase!.rpc('car_loads', { p_train: train });
        if (error || !on) return;
        const out: Crowd = {};
        for (const r of (data as Row[]) ?? []) {
          const x = (out[r.car] ||= {});
          if (r.kind === 'now') x.now = { load: Math.round(+r.avg_load), n: +r.reports, ago: Math.max(0, Math.round((Date.now() - Date.parse(r.last_at)) / 60000)) };
          else if (+r.reports >= 2) x.usual = { load: Math.round(+r.avg_load), n: +r.reports };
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

export function crowdText(c?: CarCrowd): string {
  if (c?.now) return `${c.now.n} ${c.now.n === 1 ? 'נוסע דיווח' : 'נוסעים דיווחו'} ${c.now.ago < 2 ? 'עכשיו' : `לפני ${c.now.ago} דק'`}`;
  if (c?.usual) return `בדרך כלל ברכבת הזו (${c.usual.n} דיווחים)`;
  return '';
}

const DEMO: Crowd = {
  1: { now: { load: 3, n: 4, ago: 3 } },
  2: { usual: { load: 1, n: 9 } },
  4: { now: { load: 2, n: 2, ago: 6 } },
};
