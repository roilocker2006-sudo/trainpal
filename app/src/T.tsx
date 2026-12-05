// Text ו-TextInput שמתרגמים לשפה שנבחרה. משמשים במקום אלה של react-native בכל האפליקציה.
import { Children, forwardRef, isValidElement, ReactNode } from 'react';
import { Text as RNText, TextInput as RNTextInput, TextInputProps, TextProps } from 'react-native';
import { LANG, RTL, tr } from './i18n';

function trChildren(children: ReactNode): ReactNode {
  if (LANG === 'he') return children;
  const arr = Children.toArray(children);
  // כל הילדים טקסט/מספר – מחברים למשפט אחד ומתרגמים אותו שלם (שומר על סדר מילים)
  if (arr.every(c => typeof c === 'string' || typeof c === 'number')) {
    const s = arr.join('');
    return tr(s);
  }
  return arr.map(c => (typeof c === 'string' ? tr(c) : isValidElement(c) ? c : c));
}

export const Text = forwardRef<any, TextProps & { children?: ReactNode }>(function Text({ children, accessibilityLabel, ...rest }, ref) {
  return <RNText ref={ref} {...rest} accessibilityLabel={accessibilityLabel ? tr(accessibilityLabel) : undefined}>{trChildren(children)}</RNText>;
});

export const TextInput = forwardRef<any, TextInputProps>(function TextInput({ placeholder, textAlign, ...rest }, ref) {
  return <RNTextInput ref={ref} {...rest} placeholder={placeholder ? tr(placeholder) : undefined} textAlign={textAlign ?? (RTL ? 'right' : 'left')} />;
});
