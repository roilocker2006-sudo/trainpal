// תגיות לקרון – דברים שנוסעים קבועים באמת רוצים לדעת
export const TAGS = [
  { v: 'quiet', e: '🤫', label: 'שקט' },
  { v: 'loud', e: '🔊', label: 'רועש' },
  { v: 'cold', e: '🥶', label: 'מזגן חזק' },
  { v: 'hot', e: '🥵', label: 'חם' },
  { v: 'plug', e: '🔌', label: 'שקעים עובדים' },
] as const;
export type Tag = (typeof TAGS)[number]['v'];
export const TAG_IDS = TAGS.map(t => t.v) as string[];
export const tagInfo = (v: string) => TAGS.find(t => t.v === v);
