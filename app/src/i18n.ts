// שפות: עברית (ברירת מחדל), English, العربية, Русский.
// כל הטקסטים באפליקציה כתובים בעברית. רכיב Text (src/T.tsx) מתרגם בזמן הצגה לפי מילון:
// מפתח מדויק, או תבנית עם {} במקום חלקים משתנים (מספר, שם תחנה, שם חבר).
// חלקים שנתפסו ב-{} מתורגמים גם הם (למשל שם תחנה בתוך משפט).
import { Platform } from 'react-native';
import { D, STATIONS } from './dict';

export type Lang = 'he' | 'en' | 'ar' | 'ru';
export const LANGS: { v: Lang; label: string; voice: string }[] = [
  { v: 'he', label: 'עברית', voice: 'he-IL' },
  { v: 'en', label: 'English', voice: 'en-US' },
  { v: 'ar', label: 'العربية', voice: 'ar-SA' },
  { v: 'ru', label: 'Русский', voice: 'ru-RU' },
];
const KEY = 'karon-lang';
const IDX: Record<Lang, number> = { he: -1, en: 0, ar: 1, ru: 2 };

function detect(): Lang {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return 'he';
  try {
    const saved = window.localStorage.getItem(KEY) as Lang | null;
    if (saved && saved in IDX) return saved;
    const nav = (navigator.language || 'he').slice(0, 2);
    return (['ar', 'ru'].includes(nav) ? nav : 'he') as Lang; // אנגלית רק בבחירה – הרבה ישראלים מחזיקים אייפון באנגלית
  } catch { return 'he'; }
}

/** השפה נקבעת פעם אחת בהפעלה (החלפה = טעינה מחדש), כדי שכל הכיוונים יהיו עקביים */
export const LANG: Lang = detect();
export const RTL = LANG === 'he' || LANG === 'ar';
export const VOICE_LANG = LANGS.find(l => l.v === LANG)!.voice;

export function setLang(l: Lang) {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return;
  try { window.localStorage.setItem(KEY, l); } catch {}
  window.location.reload();
}

// ---------- תרגום ----------
type Pat = { re: RegExp; out: string; lit: number };
let pats: Pat[] | null = null;
const esc = (s: string) => s.replace(/[.*+?^$()|[\]\\]/g, '\\$&');
function patterns(): Pat[] {
  if (pats) return pats;
  const i = IDX[LANG];
  pats = Object.entries(D).filter(([k]) => k.includes('{}')).map(([k, v]) => ({
    re: new RegExp('^' + k.split('{}').map(esc).join('([\\s\\S]+?)') + '$'),
    out: v[i], lit: k.replace(/\{\}/g, '').length,
  })).sort((a, b) => b.lit - a.lit); // הכי ספציפי קודם
  return pats;
}

const cache = new Map<string, string>();
const HE = /[֐-׿]/;

function station(s: string): string | null {
  const v = STATIONS[s] ?? STATIONS[s.replace('ת״א', 'תל אביב').replace('י־ם', 'ירושלים').replace('ת"א', 'תל אביב')];
  return v ? v[IDX[LANG]] : null;
}

/** חיפוש בלי רישום חסרים. null = לא נמצא */
function look(core: string, depth: number): string | null {
  const d = D[core]; if (d) return d[IDX[LANG]];
  const st = station(core); if (st != null) return st;
  if (depth >= 4) return null;
  // תבנית: מעדיפים את הראשונה שכל החלקים שלה תורגמו; אחרת – הראשונה שהתאימה
  let first: string | null = null;
  for (const p of patterns()) {
    const m = core.match(p.re);
    if (!m) continue;
    const raw = m.slice(1);
    const got = raw.map(x => look(x.trim(), depth + 1));
    const parts = raw.map((x, j) => (got[j] == null ? x : x.replace(x.trim(), got[j]!)));
    let k = 0;
    const out = p.out.replace(/\{(\d?)\}/g, (_, n) => (n !== '' ? parts[+n] : parts[k++]) ?? '');
    if (got.every((g, j) => g != null || !HE.test(raw[j]))) return out;
    if (p.lit > 3) first ??= out; // תבנית קצרה מדי (כמו "{} מ{}") – רק כשהכול תורגם
  }
  // רשימה: "נועה, איתי ומאיה"
  if (core.includes(', ')) {
    const items = core.split(', ').map(x => {
      const y = look(x, depth + 1); if (y != null) return y;
      if (x.startsWith('ו')) { const z = look(x.slice(1), depth + 1); if (z != null) return `${AND[LANG]} ${z}`; }
      return null;
    });
    if (items.every(x => x != null)) return items.join(LANG === 'ar' ? '، ' : ', ');
  }
  return depth === 0 ? first : null; // בתוך תבנית – רק תרגום מלא נחשב
}
const AND: Record<Lang, string> = { he: 'ו', en: 'and', ar: 'و', ru: 'и' };

/** מתרגם מחרוזת שמוצגת למשתמש. בעברית – מחזיר אותה כמו שהיא */
export function tr(s: string): string {
  if (LANG === 'he' || !s || !HE.test(s)) return s;
  const hit = cache.get(s);
  if (hit !== undefined) return hit;
  const lead = s.match(/^\s*/)![0], tail = s.match(/\s*$/)![0];
  const out = look(s.trim(), 0);
  const res = out == null ? s : lead + out + tail;
  if ((out == null || HE.test(out)) && typeof window !== 'undefined') ((window as any).__miss ||= new Set()).add(s.trim() + (out ? ' => ' + out : ''));
  cache.set(s, res);
  return res;
}

/** תרגום מראש לטקסטים שלא עוברים דרך Text (התראות, שיתוף, Alert) */
export const t = (s: string) => tr(s);
