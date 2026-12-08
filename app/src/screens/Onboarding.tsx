import { useRef, useState } from 'react';
import { FlatList, Pressable, View, useWindowDimensions } from 'react-native';
import { Text } from '../T';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '../Icon';
import { F, useT } from '../theme';
import { IconName, tap } from '../ui';

const SLIDES: { icon: IconName; title: string; text: string; art: string[] }[] = [
  { icon: 'train', title: 'הקרון הנכון,\nבכל נסיעה', text: 'נוסעים מדווחים מה קורה בכל קרון – עמוס, שקט, מזגן קפוא – ואתם יודעים לאן לעלות עוד לפני שהרכבת מגיעה.', art: ['🟢', '🤫', '🔌'] },
  { icon: 'walk', title: 'מהדלת\nעד הכיסא', text: 'איפה לעמוד על הרציף, לאיזה קרון לעלות, ואיפה יש מושב פנוי. בלי לחפש, בלי לרוץ לאורך הרכבת.', art: ['🚉', '🚃', '💺'] },
  { icon: 'people', title: 'ונוסעים\nביחד', text: 'שולחים לחברים קישור בוואטסאפ ורואים מי עלה, באיזה קרון ואיפה שומרים לכם מקום.', art: ['🦊', '🎧', '😎'] },
];

export default function Onboarding({ onDone }: { onDone: () => void }) {
  const { st } = useT();
  const { width, height } = useWindowDimensions();
  const [i, setI] = useState(0);
  const list = useRef<FlatList>(null);
  const next = () => {
    tap();
    if (i < SLIDES.length - 1) { list.current?.scrollToIndex({ index: i + 1 }); setI(i + 1); } else onDone();
  };

  return (
    <LinearGradient colors={['#0b0d1f', '#1d2266', '#4f5bff']} style={{ flex: 1 }}>
      <Pressable onPress={onDone} style={{ position: 'absolute', top: 56, left: 20, zIndex: 2, padding: 8 }} hitSlop={10}>
        <Text style={[st.pillText, { fontSize: 15 }]}>דילוג</Text>
      </Pressable>
      <FlatList
        ref={list}
        data={SLIDES}
        horizontal pagingEnabled showsHorizontalScrollIndicator={false}
        keyExtractor={s => s.title}
        onMomentumScrollEnd={e => setI(Math.round(e.nativeEvent.contentOffset.x / width))}
        getItemLayout={(_, index) => ({ length: width, offset: width * index, index })}
        renderItem={({ item }) => (
          <View style={{ width, paddingTop: Math.max(110, height * 0.14), paddingHorizontal: 32 }}>
            <View style={{ alignSelf: 'center', width: 190, height: 190, borderRadius: 95, backgroundColor: 'rgba(255,255,255,.1)', alignItems: 'center', justifyContent: 'center', marginBottom: 36 }}>
              <View style={{ width: 110, height: 110, borderRadius: 30, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' }}>
                <Ionicons name={item.icon} size={56} color="#0b7a70" />
              </View>
              {item.art.map((a: string, k: number) => (
                <Text key={k} style={{ position: 'absolute', fontSize: 34, ...[{ top: 2, right: 10 }, { bottom: 8, right: -4 }, { bottom: 18, left: 0 }][k] }}>{a}</Text>
              ))}
            </View>
            <Text style={[st.heroTitle, { textAlign: 'center', marginTop: 0 }]}>{item.title}</Text>
            <Text style={[st.heroSub, { textAlign: 'center', fontSize: 17 }]}>{item.text}</Text>
          </View>
        )}
      />
      <View style={{ paddingHorizontal: 24, paddingBottom: 48 }}>
        <View style={[st.row, { justifyContent: 'center', gap: 8, marginBottom: 20 }]}>
          {SLIDES.map((_, k) => <View key={k} style={{ height: 8, width: k === i ? 24 : 8, borderRadius: 4, backgroundColor: k === i ? '#fff' : 'rgba(255,255,255,.35)' }} />)}
        </View>
        <Pressable onPress={next} style={({ pressed }) => [st.btn, { backgroundColor: '#fff' }, pressed && { opacity: .9 }]}>
          <Text style={[st.btnText, { color: '#0c1f22', fontFamily: F.x }]}>{i < SLIDES.length - 1 ? 'הבא' : 'יאללה, מתחילים'}</Text>
        </Pressable>
      </View>
    </LinearGradient>
  );
}
