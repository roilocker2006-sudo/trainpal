import { I18nManager, Platform, StyleSheet } from 'react-native';
import { createContext, useContext } from 'react';
import { RTL } from './i18n';

// כיוון: עברית/ערבית מימין לשמאל, אנגלית/רוסית משמאל לימין.
// אם המכשיר כבר הופך לבד (I18nManager.isRTL) – מתחשבים בזה; אחרת הופכים ידנית.
const FLIP = !!I18nManager.isRTL;
export const ROW = RTL === FLIP ? 'row' : 'row-reverse';
export const TA = RTL !== FLIP ? 'right' : 'left';
export const START = RTL !== FLIP ? 'flex-end' : 'flex-start';
/** הצד ה"התחלתי" במיקום מוחלט (left/right) – ימין בעברית, שמאל באנגלית */
export const SIDE_START = RTL !== FLIP ? 'right' : 'left';

export const F = { r: 'Rubik_400Regular', m: 'Rubik_500Medium', b: 'Rubik_700Bold', x: 'Rubik_800ExtraBold' };

const base = { deep: '#06363b', teal: '#0a7f86', coral: '#ff4d5a', green: '#1fbf6a', amber: '#f5a524', red: '#e5484d', aqua: '#9fe3e6' };
export const light = { ...base, bg: '#eef2f3', card: '#ffffff', ink: '#0f1d22', mut: '#61707a', line: '#e1e7ea', tealSoft: '#e3f4f5', tealLine: '#bfe3e5', tile: '#f6f8f9', mineBg: '#fff5f6', field: '#fafcfc', off: '#d5dde0', demoBg: '#fff4d6' };
export const dark: typeof light = { ...base, bg: '#081113', card: '#111d20', ink: '#e8f0f1', mut: '#8ea0a6', line: '#22343a', tealSoft: '#0f3337', tealLine: '#1c5157', tile: '#16252a', mineBg: '#2a1518', field: '#0d181b', off: '#2c3d42', demoBg: '#3a3115' };
export type Colors = typeof light;

export function makeStyles(C: Colors) {
  const shadow = Platform.select({
    web: { boxShadow: '0 8px 24px rgba(6,54,59,.08)' } as object,
    default: { shadowColor: '#06363b', shadowOpacity: .08, shadowRadius: 16, shadowOffset: { width: 0, height: 8 }, elevation: 3 },
  });
  return StyleSheet.create({
    screen: { flex: 1, backgroundColor: C.bg },
    row: { flexDirection: ROW },
    rowC: { flexDirection: ROW, alignItems: 'center' },
    between: { flexDirection: ROW, justifyContent: 'space-between', alignItems: 'center', gap: 8 },
    // פתיחה
    hero: { paddingTop: Platform.OS === 'ios' ? 72 : 52, paddingHorizontal: 24, paddingBottom: 60, overflow: 'hidden' },
    brandRow: { flexDirection: ROW, alignItems: 'center', gap: 8 },
    brandMark: { width: 30, height: 30, borderRadius: 9, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
    brand: { fontFamily: F.x, fontSize: 20, color: '#fff' },
    heroTitle: { fontFamily: F.x, fontSize: 38, lineHeight: 42, color: '#fff', textAlign: TA, marginTop: 22 },
    heroSub: { fontFamily: F.r, fontSize: 16, lineHeight: 24, color: '#cfeff0', textAlign: TA, marginTop: 10 },
    pills: { flexDirection: ROW, flexWrap: 'wrap', gap: 8, marginTop: 18 },
    pill: { flexDirection: ROW, alignItems: 'center', gap: 6, backgroundColor: 'rgba(255,255,255,.12)', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 20 },
    pillText: { fontFamily: F.m, fontSize: 13, color: '#e6f7f8' },
    artLoco: { width: 72, height: 52, backgroundColor: C.coral, borderRadius: 10, borderTopRightRadius: 28, padding: 8 },
    artLocoWin: { width: 22, height: 16, borderRadius: 4, backgroundColor: '#ffe3e5' },
    artCar: { width: 76, height: 52, backgroundColor: '#fff', borderRadius: 12, padding: 8 },
    artWin: { width: 16, height: 16, borderRadius: 4, backgroundColor: '#bfe3e5' },
    wheel: { width: 14, height: 14, borderRadius: 7, backgroundColor: C.deep, borderWidth: 3, borderColor: C.aqua },
    rail: { height: 3, backgroundColor: 'rgba(255,255,255,.3)', marginTop: 10, borderRadius: 2 },
    // כללי
    card: { backgroundColor: C.card, borderRadius: 24, padding: 18, marginTop: 14, ...shadow },
    h1: { fontFamily: F.x, fontSize: 24, color: C.ink, textAlign: TA },
    h3: { fontFamily: F.b, fontSize: 18, color: C.ink, textAlign: TA },
    body: { fontFamily: F.r, fontSize: 15, lineHeight: 21, color: C.ink, textAlign: TA },
    bold: { fontFamily: F.b },
    hint: { fontFamily: F.r, fontSize: 13, color: C.mut, textAlign: TA },
    label: { fontFamily: F.m, fontSize: 14, color: C.ink, textAlign: TA, marginTop: 16, marginBottom: 6 },
    input: { minHeight: 54, borderWidth: 1.5, borderColor: C.line, borderRadius: 16, paddingHorizontal: 14, flexDirection: ROW, alignItems: 'center', gap: 10, backgroundColor: C.field },
    inputText: { fontFamily: F.r, fontSize: 16, color: C.ink, textAlign: TA, paddingVertical: 12 },
    err: { fontFamily: F.m, color: C.red, textAlign: TA, marginTop: 12 },
    station: { flexDirection: ROW, alignItems: 'center', gap: 12, paddingVertical: 15, paddingHorizontal: 20, borderBottomWidth: 1, borderColor: C.line },
    btn: { minHeight: 56, borderRadius: 18, backgroundColor: C.coral, flexDirection: ROW, alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 24 },
    btnText: { fontFamily: F.b, color: '#fff', fontSize: 17 },
    demo: { flexDirection: ROW, alignItems: 'center', gap: 6, alignSelf: START, backgroundColor: C.demoBg, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 10 },
    demoText: { fontFamily: F.m, fontSize: 12, color: C.ink },
    dot: { width: 9, height: 9, borderRadius: 5 },
    sheet: { flex: 1, backgroundColor: C.card, paddingTop: 20 },
    // כותרת ראשית
    header: { paddingTop: Platform.OS === 'ios' ? 60 : 40, paddingHorizontal: 16, paddingBottom: 22, borderBottomLeftRadius: 30, borderBottomRightRadius: 30 },
    glass: { flexDirection: ROW, alignItems: 'center', gap: 7, backgroundColor: 'rgba(255,255,255,.14)', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 20 },
    glassText: { fontFamily: F.m, color: '#fff', fontSize: 13 },
    codeText: { fontFamily: F.x, color: '#fff', fontSize: 15, letterSpacing: 2 },
    ticket: { backgroundColor: C.card, borderRadius: 22, padding: 18, marginTop: 16 },
    tLabel: { fontFamily: F.r, fontSize: 12, color: C.mut },
    tStation: { fontFamily: F.x, fontSize: 18, lineHeight: 22, color: C.ink, marginTop: 2 },
    routeLine: { flex: 1, height: 2, backgroundColor: C.tealLine },
    routeDot: { width: 10, height: 10, borderRadius: 5, borderWidth: 2.5, borderColor: C.teal, backgroundColor: C.card },
    timeChip: { backgroundColor: C.tealSoft, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 4, marginHorizontal: 6, flexDirection: ROW, alignItems: 'center', gap: 4 },
    timeText: { fontFamily: F.b, fontSize: 14, color: C.teal },
    perf: { borderTopWidth: 1.5, borderStyle: 'dashed', borderColor: C.line, marginVertical: 14 },
    meta: { fontFamily: F.r, fontSize: 14, color: C.ink },
    // רצועת רכבת
    stripWrap: { marginTop: 12, marginBottom: 6 },
    stripLoco: { width: 34, height: 26, borderRadius: 7, borderTopLeftRadius: I18nManager.isRTL ? 7 : 16, borderTopRightRadius: I18nManager.isRTL ? 16 : 7, backgroundColor: C.deep, alignItems: 'center', justifyContent: 'center' },
    stripCar: { flex: 1, height: 26, borderRadius: 7, alignItems: 'center', justifyContent: 'center' },
    stripText: { fontFamily: F.b, fontSize: 12 },
    stripBadge: { position: 'absolute', top: 3, right: 3, width: 6, height: 6, borderRadius: 3 },
    coupler: { width: 3, height: 3, backgroundColor: C.mut, borderRadius: 2 },
    // חברים
    count: { fontFamily: F.b, fontSize: 13, color: C.teal, backgroundColor: C.tealSoft, paddingHorizontal: 10, paddingVertical: 3, borderRadius: 10, overflow: 'hidden' },
    empty: { flexDirection: ROW, alignItems: 'center', gap: 10, marginTop: 12, padding: 14, borderRadius: 16, borderWidth: 1.5, borderStyle: 'dashed', borderColor: C.tealLine },
    onlineDot: { position: 'absolute', bottom: 1, right: 1, width: 15, height: 15, borderRadius: 8, backgroundColor: C.green, borderWidth: 3, borderColor: C.card },
    friendName: { fontFamily: F.m, fontSize: 13, color: C.ink, marginTop: 6 },
    friendCar: { fontFamily: F.r, fontSize: 11, color: C.mut },
    // קרונות
    locoTag: { flexDirection: ROW, alignItems: 'center', gap: 4, backgroundColor: C.tealSoft, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10 },
    locoText: { fontFamily: F.m, fontSize: 12, color: C.teal },
    car: { backgroundColor: C.tile, borderRadius: 22, padding: 12, justifyContent: 'space-between', borderWidth: 1.5, borderColor: 'transparent' },
    carFull: { backgroundColor: C.tealSoft, borderColor: C.tealLine },
    carMine: { borderWidth: 2.5, borderColor: C.coral, backgroundColor: C.mineBg },
    carFocus: { borderWidth: 2.5, borderColor: C.teal },
    carLabel: { fontFamily: F.r, fontSize: 12, color: C.mut, textAlign: TA },
    carNo: { fontFamily: F.x, fontSize: 32, lineHeight: 36, color: C.ink, textAlign: TA },
    hereTag: { backgroundColor: C.coral, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
    hereText: { fontFamily: F.b, fontSize: 11, color: '#fff' },
    meter: { flex: 1, height: 6, borderRadius: 3 },
    meterText: { fontFamily: F.m, fontSize: 12, textAlign: TA, marginTop: 5 },
    seg: { flex: 1, minHeight: 50, borderRadius: 16, borderWidth: 1.5, borderColor: C.line, flexDirection: ROW, alignItems: 'center', justifyContent: 'center', gap: 6 },
    segText: { fontFamily: F.m, fontSize: 15, color: C.ink },
    noteRow: { flexDirection: ROW, alignItems: 'center', gap: 10, marginTop: 12 },
    // פיד
    feedIcon: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
    feedLine: { width: 2, flex: 1, backgroundColor: C.line, marginVertical: 2 },
    leave: { flexDirection: ROW, alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 20, padding: 12 },
    // לשוניות
    tabs: { flexDirection: ROW, backgroundColor: C.card, borderTopWidth: 1, borderColor: C.line, paddingTop: 8, ...Platform.select({ web: { boxShadow: '0 -6px 20px rgba(6,54,59,.06)' } as object, default: {} }), paddingBottom: Platform.OS === 'ios' ? 28 : 10 },
    tab: { flex: 1, alignItems: 'center', gap: 3, paddingVertical: 4 },
    tabText: { fontFamily: F.m, fontSize: 11.5 },
    badge: { position: 'absolute', top: -5, right: 4, minWidth: 18, height: 18, borderRadius: 9, backgroundColor: C.coral, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
    badgeText: { fontFamily: F.b, fontSize: 11, color: '#fff' },
    // צ'אט
    bubble: { maxWidth: '80%', paddingHorizontal: 14, paddingVertical: 9, borderRadius: 18, marginTop: 6 },
    bubbleMe: { backgroundColor: C.teal, alignSelf: START },
    bubbleThem: { backgroundColor: C.card, alignSelf: I18nManager.isRTL ? 'flex-end' : 'flex-start', borderWidth: 1, borderColor: C.line },
    chip: { flexDirection: ROW, alignItems: 'center', gap: 6, paddingHorizontal: 12, minHeight: 38, borderRadius: 19, borderWidth: 1.5, borderColor: C.line, backgroundColor: C.card },
    chipOn: { backgroundColor: C.teal, borderColor: C.teal },
    chipText: { fontFamily: F.m, fontSize: 14, color: C.ink },
    composer: { flexDirection: ROW, alignItems: 'center', gap: 8, padding: 10, backgroundColor: C.card, borderTopWidth: 1, borderColor: C.line },
    sendBtn: { width: 46, height: 46, borderRadius: 23, backgroundColor: C.coral, alignItems: 'center', justifyContent: 'center' },
    // פרופיל
    rowItem: { flexDirection: ROW, alignItems: 'center', gap: 12, paddingVertical: 14, borderBottomWidth: 1, borderColor: C.line },
    swatch: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
    miniBadge: { position: 'absolute', bottom: -3, left: -3, width: 18, height: 18, borderRadius: 9, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: C.card },
    toast: { position: 'absolute', top: Platform.OS === 'ios' ? 54 : 30, left: 16, right: 16, zIndex: 10, flexDirection: ROW, alignItems: 'center', gap: 12, backgroundColor: C.card, padding: 12, borderRadius: 20, ...shadow, elevation: 8 },
  });
}

export type Theme = { C: Colors; st: ReturnType<typeof makeStyles>; dark: boolean };
export const ThemeCtx = createContext<Theme>({ C: light, st: makeStyles(light), dark: false });
export const useT = () => useContext(ThemeCtx);
