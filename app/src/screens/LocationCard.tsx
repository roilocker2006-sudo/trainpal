// כרטיס הסבר + הרשאת מיקום. המיקום משמש רק לזיהוי עלייה לרכבת ולהצעת קרון.
import { useState } from 'react';
import { Platform, Switch, View } from 'react-native';
import { Text } from '../T';
import { Ionicons } from '../Icon';
import { askLocation } from '../gps';
import { useT } from '../theme';

// בתוך Claude הדף רץ במסגרת שחוסמת מיקום – יעבוד רק באתר משלנו / באפליקציה
const framed = Platform.OS === 'web' && typeof window !== 'undefined' && window.self !== window.top;

export default function LocationCard({ on, onChange, card = true }: { on: boolean; onChange: (v: boolean) => void; card?: boolean }) {
  const { st, C } = useT();
  const [denied, setDenied] = useState(false);
  const toggle = async (v: boolean) => {
    if (!v) { onChange(false); return; }
    const ok = await askLocation();
    setDenied(!ok);
    onChange(ok);
  };
  return (
    <View style={card ? st.card : { marginTop: 18 }}>
      <View style={[st.rowC, { gap: 12 }]}>
        <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: C.tealSoft, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="navigate" size={20} color={C.teal} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={st.h3}>זיהוי עלייה אוטומטי</Text>
          <Text style={[st.hint, { marginTop: 2 }]}>מזהה שעליתם לרכבת ומציע באיזה קרון אתם</Text>
        </View>
        <Switch disabled={framed} value={on && !framed} onValueChange={toggle} trackColor={{ true: C.teal, false: C.off }} thumbColor="#fff" />
      </View>
      <View style={{ gap: 6, marginTop: 12 }}>
        {[
          ['lock-closed-outline', 'המיקום לא נשלח לחברים, והם לא רואים אתכם על מפה'],
          ['time-outline', 'פועל רק סביב שעת הרכבת שלכם, וכשהאפליקציה פתוחה'],
          ['analytics-outline', 'נשמר רק "כמה מטרים מהתחנה עליתם", בלי שם – כדי שההצעות ישתפרו לכולם'],
        ].map(([i, t]) => (
          <View key={t} style={[st.row, { gap: 8 }]}>
            <Ionicons name={i as 'time-outline'} size={15} color={C.mut} style={{ marginTop: 2 }} />
            <Text style={[st.hint, { flex: 1 }]}>{t}</Text>
          </View>
        ))}
      </View>
      {framed && <Text style={[st.hint, { marginTop: 10, color: C.teal }]}>בגרסה הזו המיקום חסום. הוא יעבוד כשהאפליקציה תעלה לאתר משלה או לחנות.</Text>}
      {denied && <Text style={[st.err, { marginTop: 10 }]}>המיקום לא אושר. באייפון: הגדרות ← פרטיות ← שירותי מיקום ← ספארי, ואז לנסות שוב.</Text>}
    </View>
  );
}
