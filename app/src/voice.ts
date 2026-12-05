// קול: הקראה (speechSynthesis) והכתבה (SpeechRecognition) של הדפדפן, בשפה שנבחרה.
import { Platform } from 'react-native';
import { VOICE_LANG, tr } from './i18n';

const w: any = Platform.OS === 'web' && typeof window !== 'undefined' ? window : null;
let enabled = false;
export const canSpeak = !!w?.speechSynthesis;
export const canListen = !!(w?.SpeechRecognition || w?.webkitSpeechRecognition);

export function setVoice(on: boolean) { enabled = on && canSpeak; }

function pickVoice() {
  const vs: any[] = w.speechSynthesis.getVoices?.() || [];
  const base = VOICE_LANG.slice(0, 2);
  return vs.find(v => v.lang === VOICE_LANG) || vs.find(v => (v.lang || '').startsWith(base)) || null;
}

/** מקריא טקסט (עברית – מתורגם לשפה שנבחרה). force = גם כשההקראה כבויה (לחיצה על 🔊) */
export function speak(text: string, force = false) {
  if (!canSpeak || (!enabled && !force) || !text) return;
  try {
    const clean = tr(text).replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}·•←→]/gu, ' ').replace(/\/(תה|ת|ה|י)(?=[\s.,!?]|$)/g, '').replace(/\s+/g, ' ').trim(); // "שומר/ת" → "שומר"
    const u = new w.SpeechSynthesisUtterance(clean);
    u.lang = VOICE_LANG; const v = pickVoice(); if (v) u.voice = v;
    u.rate = 1;
    w.speechSynthesis.cancel();
    w.speechSynthesis.speak(u);
  } catch {}
}
export const stopSpeaking = () => { try { w?.speechSynthesis?.cancel(); } catch {} };

/** בדפדפני אייפון הקראה מותרת רק אחרי לחיצה – "פותחים" אותה בלחיצה הראשונה */
export function unlockSpeech() {
  if (!canSpeak) return;
  try { const u = new w.SpeechSynthesisUtterance(' '); u.volume = 0; w.speechSynthesis.speak(u); } catch {}
}

/** הכתבה: מחזיר פונקציית עצירה. onText מקבל את הטקסט עד כה */
export function listen(onText: (t: string, done: boolean) => void, onEnd: (err?: string) => void): () => void {
  const R = w?.SpeechRecognition || w?.webkitSpeechRecognition;
  if (!R) { onEnd('unsupported'); return () => {}; }
  const r = new R();
  r.lang = VOICE_LANG; r.interimResults = true; r.continuous = false; r.maxAlternatives = 1;
  r.onresult = (e: any) => {
    let s = ''; let fin = false;
    for (let i = 0; i < e.results.length; i++) { s += e.results[i][0].transcript; fin = e.results[i].isFinal; }
    onText(s, fin);
  };
  r.onerror = (e: any) => onEnd(e?.error || 'error');
  r.onend = () => onEnd();
  try { r.start(); } catch { onEnd('error'); }
  return () => { try { r.stop(); } catch {} };
}
