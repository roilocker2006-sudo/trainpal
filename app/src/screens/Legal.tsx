// מסך מדיניות פרטיות ותנאי שימוש
import { Linking, Modal, Pressable, ScrollView, View } from 'react-native';
import { Text } from '../T';
import { Ionicons } from '../Icon';
import { CONTACT_URL, LEGAL_UPDATED, PRIVACY, TERMS } from '../legal';
import { useT } from '../theme';

export default function Legal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { st, C } = useT();
  const part = (title: string, items: [string, string][]) => (
    <View style={[st.card, { marginTop: 12 }]}>
      <Text style={st.h3}>{title}</Text>
      {items.map(([h, b]) => (
        <View key={h} style={{ marginTop: 12 }}>
          <Text style={[st.body, st.bold]}>{h}</Text>
          <Text style={[st.body, { color: C.mut, marginTop: 2 }]}>{b.replace('${CONTACT_URL}', CONTACT_URL)}</Text>
        </View>
      ))}
    </View>
  );
  return (
    <Modal visible={open} animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: C.bg }}>
        <View style={[st.between, { padding: 16, paddingTop: 50 }]}>
          <Text style={[st.h1, { flex: 1 }]}>פרטיות ותנאי שימוש</Text>
          <Pressable onPress={onClose} hitSlop={12} accessibilityLabel="סגירה"><Ionicons name="close" size={26} color={C.ink} /></Pressable>
        </View>
        <ScrollView contentContainerStyle={{ padding: 16, paddingTop: 0, paddingBottom: 40 }}>
          <Text style={st.hint}>עודכן: {LEGAL_UPDATED}</Text>
          {part('מדיניות פרטיות', PRIVACY)}
          {part('תנאי שימוש', TERMS)}
          <Pressable onPress={() => Linking.openURL(CONTACT_URL)} style={{ marginTop: 16 }}><Text style={[st.hint, { color: C.teal, textAlign: 'center' }]}>יצירת קשר</Text></Pressable>
        </ScrollView>
      </View>
    </Modal>
  );
}
