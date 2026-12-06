// שורת הקרונות של רכבת: צבע לפי עומס (מלא = דיווח טרי, חיוור = בדרך כלל), והקרון הכי פנוי.
import { View } from 'react-native';
import { Text } from '../T';
import { Ionicons } from '../Icon';
import { Crowd } from '../crowd';
import { F, useT } from '../theme';
import { short } from '../ui';

export const carVal = (crowd: Crowd, n: number) => crowd[n]?.now ? { v: crowd[n].now!.load, now: true } : crowd[n]?.usual ? { v: crowd[n].usual!.load, now: false } : null;
export const loadColor = (v: number, C: ReturnType<typeof useT>['C']) => (v < 1.67 ? C.green : v < 2.34 ? C.amber : C.coral);
export const bestCar = (crowd: Crowd, cars: number) => Array.from({ length: cars }, (_, i) => i + 1).map(n => ({ n, x: carVal(crowd, n) })).filter(o => o.x).sort((a, b) => a.x!.v - b.x!.v)[0];

export default function CarStrip({ cars, crowd, dest, myCar = 0, len }: { cars: number; crowd: Crowd; dest: string; myCar?: number; len?: number | null }) {
  const { st, C } = useT();
  const best = bestCar(crowd, cars);
  const anyNow = Object.keys(crowd).some(n => crowd[+n]?.now);
  return (
    <View>
      <View style={{ direction: 'ltr' } as any}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: 6 }}>
          <Ionicons name="arrow-back" size={12} color={C.mut} /><Text style={[st.hint, { fontSize: 11 }]}>{`לכיוון ${short(dest)}`}</Text>
        </View>
        <View style={{ flexDirection: 'row', gap: 4, alignItems: 'flex-end' }}>
          <View style={{ width: 22, height: 30, borderTopLeftRadius: 12, borderBottomLeftRadius: 4, borderTopRightRadius: 4, borderBottomRightRadius: 4, backgroundColor: C.deep }} />
          {Array.from({ length: cars }, (_, i) => i + 1).map(n => {
            const x = carVal(crowd, n);
            return (
              <View key={n} style={{ flex: 1, alignItems: 'center' }}>
                <View style={{ alignSelf: 'stretch', height: 30, borderRadius: 5, backgroundColor: x ? loadColor(x.v, C) : C.tile, opacity: x && !x.now ? .55 : 1, borderWidth: best?.n === n || myCar === n ? 2 : 0, borderColor: myCar === n ? '#2584ff' : C.deep, alignItems: 'center', justifyContent: 'center' }}>
                  <Text style={{ fontFamily: F.b, fontSize: 12, color: x ? '#fff' : C.mut }}>{String(n)}</Text>
                </View>
              </View>
            );
          })}
        </View>
      </View>
      <Text style={[st.body, st.bold, { marginTop: 8 }]}>{best ? `הכי פנוי: קרון ${best.n}${best.x!.now ? '' : ' (בדרך כלל)'}` : 'אין עדיין דיווחים על הקרונות ברכבת הזו'}</Text>
      <Text style={[st.hint, { fontSize: 12 }]}>{anyNow ? 'צבע מלא = דיווח מהשעה האחרונה · חיוור = בדרך כלל ברכבת הזו' : best ? 'לפי נסיעות קודמות ברכבת הזו' : 'בחרו נסיעה ועלו – הדיווח שלכם יעזור לבאים אחריכם'}{len ? ` · ${len} קרונות` : ''}</Text>
    </View>
  );
}
