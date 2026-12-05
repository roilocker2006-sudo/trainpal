import { useEffect, useRef, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from 'react-native';
import { Text, TextInput } from '../T';
import { Ionicons } from '../Icon';
import { QUICK_REPLIES } from '../config';
import { Message } from '../useGroup';
import { F, TA, useT } from '../theme';
import { Avatar, Chip, hhmm, tap } from '../ui';
import { canListen, listen } from '../voice';
import { RTL, t } from '../i18n';

export default function ChatTab({ messages, meId, send, draft, clearDraft }: {
  messages: Message[]; meId: string; send: (t: string) => void; draft: string; clearDraft: () => void;
}) {
  const { st, C } = useT();
  const [text, setText] = useState('');
  const list = useRef<FlatList<Message>>(null);

  useEffect(() => { if (draft) { setText(draft); clearDraft(); } }, [draft]);
  useEffect(() => { setTimeout(() => list.current?.scrollToEnd({ animated: true }), 50); }, [messages.length]);

  const go = (x = text) => { if (!x.trim()) return; tap(); send(x); setText(''); };
  // הכתבה
  const [rec, setRec] = useState(false);
  const stop = useRef<(() => void) | null>(null);
  const mic = () => {
    tap();
    if (rec) { stop.current?.(); return; }
    const before = text ? text.trimEnd() + ' ' : '';
    setRec(true);
    stop.current = listen((s, done) => { setText((before + s).slice(0, 300)); if (done) stop.current?.(); },
      err => { setRec(false); stop.current = null; if (err === 'not-allowed') setText(x => x || t('צריך לאשר גישה למיקרופון בהגדרות')); });
  };
  useEffect(() => () => stop.current?.(), []);

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}>
      <FlatList
        ref={list}
        data={messages}
        keyExtractor={m => m.id}
        contentContainerStyle={{ padding: 16, flexGrow: 1 }}
        ListEmptyComponent={
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 60 }}>
            <View style={[st.swatch, { backgroundColor: C.tealSoft, width: 72, height: 72, borderRadius: 36 }]}><Ionicons name="chatbubbles-outline" size={34} color={C.teal} /></View>
            <Text style={[st.h3, { marginTop: 14, textAlign: 'center' }]}>הצ׳אט של הקבוצה</Text>
            <Text style={[st.hint, { textAlign: 'center', marginTop: 4 }]}>תגידו לחברים איפה אתם, או שלחו תגובה מהירה מלמטה.</Text>
          </View>
        }
        renderItem={({ item: m, index }) => {
          const mine = m.from === meId;
          const prev = messages[index - 1];
          const first = !prev || prev.from !== m.from || m.ts - prev.ts > 120000;
          return (
            <View style={{ marginTop: first ? 10 : 0 }}>
              {first && !mine && (
                <View style={[st.rowC, { gap: 6, alignSelf: st.bubbleThem.alignSelf }]}>
                  <Avatar m={m} size={20} />
                  <Text style={[st.hint, { fontFamily: F.m }]}>{m.name}</Text>
                </View>
              )}
              <View style={[st.bubble, mine ? st.bubbleMe : st.bubbleThem]}>
                <Text style={[st.body, { color: mine ? '#fff' : C.ink }]}>{m.text}</Text>
                <Text style={[st.hint, { fontSize: 11, color: mine ? '#cfeff0' : C.mut, marginTop: 2 }]}>{hhmm(m.ts)}</Text>
              </View>
            </View>
          );
        }}
      />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={[st.row, { gap: 8, paddingHorizontal: 12, paddingBottom: 8 }]} keyboardShouldPersistTaps="handled">
        {QUICK_REPLIES.map(q => <Chip key={q} label={q} onPress={() => go(t(q))} />)}
      </ScrollView>
      <View style={st.composer}>
        <TextInput style={[st.input, st.inputText, { flex: 1, minHeight: 46, paddingVertical: 8 }]} value={text} onChangeText={setText} placeholder={rec ? 'מקשיב… דברו עכשיו' : 'כתבו הודעה…'} placeholderTextColor={C.mut}
          textAlign={TA} onSubmitEditing={() => go()} returnKeyType="send" maxLength={300} />
        {canListen && (
          <Pressable onPress={mic} accessibilityLabel={rec ? 'עצירת הקלטה' : 'הכתבה קולית'}
            style={({ pressed }) => [st.sendBtn, { backgroundColor: rec ? C.coral : C.tealSoft }, pressed && { opacity: .8 }]}>
            <Ionicons name={rec ? 'stop' : 'mic'} size={20} color={rec ? '#fff' : C.teal} />
          </Pressable>
        )}
        <Pressable onPress={() => go()} style={({ pressed }) => [st.sendBtn, !text.trim() && { opacity: .4 }, pressed && { opacity: .8 }]} accessibilityLabel="שליחה">
          <Ionicons name="send" size={20} color="#fff" style={RTL ? { transform: [{ scaleX: -1 }] } : undefined} />
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}
