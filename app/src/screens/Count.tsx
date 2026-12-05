// ספירת קרונות: עומדים על הרציף ולוחצים בכל פעם שעובר רווח בין קרונות.
// כשהרכבת עוצרת – הקרון שמולכם הוא מספר הלחיצות + 1 (סופרים מהקרון הראשון בכיוון הנסיעה).
import { useEffect, useRef, useState } from 'react';
import { Animated, Modal, Pressable, View } from 'react-native';
import { Text } from '../T';
import { Ionicons } from '../Icon';
import { F, useT } from '../theme';
import { buzz, tap } from '../ui';

export default function CountCars({ visible, onClose, onDone }: { visible: boolean; onClose: () => void; onDone: (car: number, last: boolean) => void }) {
  const { st } = useT();
  const [n, setN] = useState(0);
  const pop = useRef(new Animated.Value(1)).current;
  useEffect(() => { if (visible) setN(0); }, [visible]);
  const hit = () => {
    buzz(); setN(x => Math.min(15, x + 1));
    pop.setValue(0.9); Animated.spring(pop, { toValue: 1, friction: 4, useNativeDriver: true }).start();
  };
  const car = n + 1;
  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: '#06363b', paddingTop: 56, paddingHorizontal: 22, paddingBottom: 36 }}>
        <View style={st.between}>
          <Text style={{ color: '#fff', fontFamily: F.x, fontSize: 24 }}>ספירת קרונות</Text>
          <Pressable onPress={onClose} hitSlop={12} accessibilityLabel="סגירה"><Ionicons name="close" size={28} color="#fff" /></Pressable>
        </View>
        <View style={{ gap: 6, marginTop: 14 }}>
          {['עמדו על הרציף, במקום שממנו תעלו.', 'כשהרכבת נכנסת, לחצו על העיגול בכל פעם שעובר לידכם רווח בין שני קרונות.', 'כשהרכבת עוצרת – זה הקרון שמולכם.'].map((t, i) => (
            <View key={i} style={[st.row, { gap: 10 }]}>
              <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: 'rgba(255,255,255,.15)', alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: '#fff', fontFamily: F.b, fontSize: 12 }}>{i + 1}</Text></View>
              <Text style={{ color: 'rgba(255,255,255,.88)', fontFamily: F.r, fontSize: 15, flex: 1, lineHeight: 21 }}>{t}</Text>
            </View>
          ))}
        </View>

        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <Animated.View style={{ transform: [{ scale: pop }] }}>
            <Pressable onPress={hit} accessibilityLabel="עבר רווח בין קרונות" style={({ pressed }) => [{ width: 230, height: 230, borderRadius: 115, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', borderWidth: 10, borderColor: 'rgba(255,255,255,.25)' }, pressed && { backgroundColor: '#e3f4f5' }]}>
              <Text style={{ color: '#06363b', fontFamily: F.x, fontSize: 84, lineHeight: 92 }}>{n}</Text>
              <Text style={{ color: '#0a7f86', fontFamily: F.b, fontSize: 16 }}>רווחים עברו</Text>
            </Pressable>
          </Animated.View>
          <Text style={{ color: '#fff', fontFamily: F.m, fontSize: 18, marginTop: 22 }}>הקרון שמולכם עכשיו: <Text style={{ fontFamily: F.x, fontSize: 26 }}>{car}</Text></Text>
          <View style={[st.row, { gap: 10, marginTop: 14 }]}>
            <Pressable disabled={!n} onPress={() => { tap(); setN(x => Math.max(0, x - 1)); }} style={{ paddingHorizontal: 18, paddingVertical: 10, borderRadius: 20, backgroundColor: 'rgba(255,255,255,.12)', opacity: n ? 1 : .4 }}>
              <Text style={{ color: '#fff', fontFamily: F.m }}>טעיתי, ‎−1</Text>
            </Pressable>
            <Pressable disabled={!n} onPress={() => { tap(); setN(0); }} style={{ paddingHorizontal: 18, paddingVertical: 10, borderRadius: 20, backgroundColor: 'rgba(255,255,255,.12)', opacity: n ? 1 : .4 }}>
              <Text style={{ color: '#fff', fontFamily: F.m }}>מההתחלה</Text>
            </Pressable>
          </View>
        </View>

        <Text style={{ color: 'rgba(255,255,255,.7)', fontFamily: F.r, fontSize: 13, textAlign: 'center', marginBottom: 12 }}>עומדים בקצה הרציף שבכיוון הנסיעה? אין מה לספור – זה קרון 1.</Text>
        <Pressable onPress={() => { buzz(); onDone(car, true); }} style={{ paddingVertical: 12, alignItems: 'center' }}>
          <Text style={{ color: '#fff', fontFamily: F.m, fontSize: 15, textDecorationLine: 'underline' }}>עמדתי בקצה האחורי – כל הרכבת עברה לידי ({car} קרונות)</Text>
        </Pressable>
        <Pressable onPress={() => { buzz(); onDone(car, false); }} style={({ pressed }) => [st.btn, { backgroundColor: '#ff4d5a', marginTop: 0 }, pressed && { opacity: .9 }]}>
          <Text style={[st.btnText, { color: '#fff', fontFamily: F.x }]}>הרכבת עצרה – אני מול קרון {car}</Text>
        </Pressable>
      </View>
    </Modal>
  );
}
