// קרון כפי שנראה מלמעלה (מלוויין): גג אפור בהיר, יחידות מיזוג על הגג, צל על הקרקע,
// פס צבע בצד לפי העומס, וקרון ראשון עם "אף" מעוגל לכיוון הנסיעה.
import { View } from 'react-native';
import { Text } from '../T';
import { F } from '../theme';

type Props = {
  x: number; y: number; len: number; h: number; ang: number; // מרכז, אורך ורוחב בפיקסלים, זווית במעלות
  n: number; head?: boolean; // head = הקרון הראשון (האף בכיוון הנסיעה)
  load?: string | null; // צבע העומס (פס בצד)
  mine?: boolean; hot?: boolean; // הקרון שלי (מסגרת כחולה) / מודגש (כתום-אדום)
  ghost?: boolean; // רק סימון איפה הקרון יעצור
  dir?: 1 | -1; // 1: האף בצד ה"שמאלי" של הקרון (לפני הסיבוב)
  hot2?: string; // צבע ההדגשה
};

export default function CarTop({ x, y, len, h, ang, n, head, load, mine, hot, ghost, dir = 1, hot2 = '#ff5a4e' }: Props) {
  const L = Math.max(4, len - 2);
  const nose = head ? Math.min(h * 0.9, L * 0.25) : 0;
  const label = L >= 16;
  if (ghost) {
    return (
      <View pointerEvents="none" style={{ position: 'absolute', left: x - L / 2, top: y - h / 2, width: L, height: h, borderRadius: 3, borderWidth: 1.5, borderStyle: 'dashed', borderColor: hot || mine ? hot2 : 'rgba(255,255,255,.85)', backgroundColor: 'rgba(255,255,255,.10)', alignItems: 'center', justifyContent: 'center', transform: [{ rotate: `${ang}deg` }] }}>
        {label && <Text style={{ fontFamily: F.b, fontSize: 9, lineHeight: 11, color: '#fff', transform: [{ rotate: `${-ang}deg` }] }}>{String(n)}</Text>}
      </View>
    );
  }
  const r = h / 2;
  const radius = head ? (dir === 1 ? { borderTopLeftRadius: r, borderBottomLeftRadius: r, borderTopRightRadius: 2, borderBottomRightRadius: 2 } : { borderTopRightRadius: r, borderBottomRightRadius: r, borderTopLeftRadius: 2, borderBottomLeftRadius: 2 }) : { borderRadius: 2 };
  const units = Math.max(1, Math.min(3, Math.floor(L / 22))); // יחידות מיזוג על הגג
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: x - L / 2, top: y - h / 2, width: L, height: h, transform: [{ rotate: `${ang}deg` }] }}>
      {/* צל על הקרקע */}
      <View style={{ position: 'absolute', left: 1.5, top: 2.5, width: L, height: h, backgroundColor: 'rgba(0,0,0,.35)', ...radius }} />
      {/* הגג */}
      <View style={{ position: 'absolute', left: 0, top: 0, width: L, height: h, backgroundColor: '#dfe3e6', borderWidth: mine ? 2 : hot ? 2 : 0.8, borderColor: mine ? '#2584ff' : hot ? hot2 : '#5c6670', overflow: 'hidden', ...radius }}>
        {/* פס כהה באמצע הגג + יחידות מיזוג */}
        <View style={{ position: 'absolute', left: nose + 2, right: 2, top: h / 2 - 0.5, height: 1, backgroundColor: 'rgba(80,90,100,.35)' }} />
        {Array.from({ length: units }, (_, i) => (
          <View key={i} style={{ position: 'absolute', left: nose + ((L - nose) * (i + 1)) / (units + 1) - Math.min(5, L / 10), top: h * 0.25, width: Math.min(10, L / 5), height: h * 0.5, borderRadius: 1.5, backgroundColor: '#b9c0c6', borderWidth: 0.5, borderColor: '#8b949c' }} />
        ))}
        {/* חלון הנהג בקרון הראשון */}
        {head && <View style={{ position: 'absolute', [dir === 1 ? 'left' : 'right']: 1.5, top: h * 0.18, width: Math.max(2, nose * 0.45), height: h * 0.64, borderRadius: 2, backgroundColor: '#24323c' }} />}
        {/* פס העומס בצד */}
        {!!load && <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: Math.max(2, h * 0.22), backgroundColor: load }} />}
      </View>
      {label && (
        <View style={{ position: 'absolute', left: 0, top: 0, width: L, height: h, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ fontFamily: F.b, fontSize: 9, lineHeight: 11, color: '#0c1f22', backgroundColor: 'rgba(255,255,255,.85)', borderRadius: 3, paddingHorizontal: 2, overflow: 'hidden', transform: [{ rotate: `${-ang}deg` }] }}>{String(n)}</Text>
        </View>
      )}
    </View>
  );
}
