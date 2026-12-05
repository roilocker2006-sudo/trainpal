// אייקונים: חצים וחיצי "המשך" מצוירים לכיוון עברית. באנגלית/רוסית הופכים אותם.
import { Ionicons as I } from '@expo/vector-icons';
import { ComponentProps } from 'react';
import { RTL } from './i18n';

const FLIP: Record<string, string> = {
  'chevron-back': 'chevron-forward', 'chevron-forward': 'chevron-back',
  'arrow-back': 'arrow-forward', 'arrow-forward': 'arrow-back',
};
type P = ComponentProps<typeof I>;
export function Ionicons(p: P) {
  const name = (!RTL && FLIP[p.name as string] ? FLIP[p.name as string] : p.name) as P['name'];
  return <I {...p} name={name} />;
}
Ionicons.glyphMap = I.glyphMap;
