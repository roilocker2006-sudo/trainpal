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

// עיצוב 3.0: כותרת כהה כמעט שחורה (לילה ברציף), ירוק-מסילה לפעולות, אדום-אות לדברים שלי ולדחוף
const base = { deep: '#0c1f22', teal: '#0b7a70', coral: '#ff4f45', green: '#1fb866', amber: '#f2a516', red: '#e5484d', aqua: '#8fe0d4' };
export const light = { ...base, bg: '#f2f3f1', card: '#ffffff', ink: '#0c1f22', mut: '#5f6b6c', line: '#e3e6e3', tealSoft: '#e3f1ee', tealLine: '#b9ddd6', tile: '#f6f7f5', mineBg: '#fff4f2', field: '#f8f9f7', off: '#d6dbd8', demoBg: '#fff2d1' };
export const dark: typeof light = { ...base, teal: '#2bb3a3', bg: '#070f10', card: '#101a1c', ink: '#ecf2f1', mut: '#8c9c9b', line: '#1f2d2f', tealSoft: '#0e2a28', tealLine: '#1b4a45', tile: '#152224', mineBg: '#2a1614', field: '#0c1517', off: '#2a3a3b', demoBg: '#3a3115' };
export type Colors = typeof light;

export function makeStyles(C: Colors) {
  const shadow = Platform.select({
    web: { boxShadow: '0 1px 2px rgba(12,31,34,.04), 0 6px 18px rgba(12,31,34,.05)' } as object,
    default: { shadowColor: '#0c1f22', shadowOpacity: .05, shadowRadius: 12, shadowOffset: { width: 0, height: 8 }, elevation: 3 },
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
    heroTitle: { fontFamily: F.x, fontSize: 40, lineHeight: 42, letterSpacing: -.8, color: '#fff', textAlign: TA, marginTop: 22 },
    heroSub: { fontFamily: F.r, fontSize: 16, lineHeight: 24, color: 'rgba(255,255,255,.72)', textAlign: TA, marginTop: 10 },
    pills: { flexDirection: ROW, flexWrap: 'wrap', gap: 8, marginTop: 18 },
    pill: { flexDirection: ROW, alignItems: 'center', gap: 6, backgroundColor: 'rgba(255,255,255,.08)', borderWidth: 1, borderColor: 'rgba(255,255,255,.14)', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 20 },
    pillText: { fontFamily: F.m, fontSize: 13, color: 'rgba(255,255,255,.88)' },
    artLoco: { width: 72, height: 52, backgroundColor: C.coral, borderRadius: 10, borderTopRightRadius: 28, padding: 8 },
    artLocoWin: { width: 22, height: 16, borderRadius: 4, backgroundColor: '#ffe3e5' },
    artCar: { width: 76, height: 52, backgroundColor: '#fff', borderRadius: 12, padding: 8 },
    artWin: { width: 16, height: 16, borderRadius: 4, backgroundColor: '#bfe3e5' },
    wheel: { width: 14, height: 14, borderRadius: 7, backgroundColor: C.deep, borderWidth: 3, borderColor: C.aqua },
    rail: { height: 3, backgroundColor: 'rgba(255,255,255,.3)', marginTop: 10, borderRadius: 2 },
    // כללי
    card: { backgroundColor: C.card, borderRadius: 22, padding: 18, marginTop: 12, borderWidth: 1, borderColor: C.line, ...shadow },
    h1: { fontFamily: F.x, fontSize: 26, letterSpacing: -.5, color: C.ink, textAlign: TA },
    h3: { fontFamily: F.b, fontSize: 18, letterSpacing: -.3, color: C.ink, textAlign: TA },
    body: { fontFamily: F.r, fontSize: 15, lineHeight: 21, color: C.ink, textAlign: TA },
    bold: { fontFamily: F.b },
    hint: { fontFamily: F.r, fontSize: 13, color: C.mut, textAlign: TA },
    label: { fontFamily: F.m, fontSize: 14, color: C.ink, textAlign: TA, marginTop: 16, marginBottom: 6 },
    input: { minHeight: 54, borderWidth: 1, borderColor: C.off, borderRadius: 14, paddingHorizontal: 14, flexDirection: ROW, alignItems: 'center', gap: 10, backgroundColor: C.field },
    inputText: { fontFamily: F.r, fontSize: 16, color: C.ink, textAlign: TA, paddingVertical: 12 },
    err: { fontFamily: F.m, color: C.red, textAlign: TA, marginTop: 12 },
    station: { flexDirection: ROW, alignItems: 'center', gap: 12, paddingVertical: 15, paddingHorizontal: 20, borderBottomWidth: 1, borderColor: C.line },
    btn: { minHeight: 56, borderRadius: 28, backgroundColor: C.coral, flexDirection: ROW, alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 24 },
    btnText: { fontFamily: F.b, color: '#fff', fontSize: 17, letterSpacing: -.2 },
    demo: { flexDirection: ROW, alignItems: 'center', gap: 6, alignSelf: START, backgroundColor: C.demoBg, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 10 },
    demoText: { fontFamily: F.m, fontSize: 12, color: C.ink },
    dot: { width: 9, height: 9, borderRadius: 5 },
    sheet: { flex: 1, backgroundColor: C.card, paddingTop: 20 },
    // כותרת ראשית
    header: { paddingTop: Platform.OS === 'ios' ? 60 : 36, paddingHorizontal: 16, paddingBottom: 20, borderBottomLeftRadius: 28, borderBottomRightRadius: 28 },
    glass: { flexDirection: ROW, alignItems: 'center', gap: 7, backgroundColor: 'rgba(255,255,255,.07)', borderWidth: 1, borderColor: 'rgba(255,255,255,.12)', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 20 },
    glassText: { fontFamily: F.m, color: '#fff', fontSize: 13 },
    codeText: { fontFamily: F.x, color: '#fff', fontSize: 15, letterSpacing: 2 },
    ticket: { backgroundColor: C.card, borderRadius: 20, padding: 18, marginTop: 16, overflow: 'hidden' },
    tLabel: { fontFamily: F.m, fontSize: 12, color: C.mut },
    tTime: { fontFamily: F.x, fontSize: 34, lineHeight: 38, letterSpacing: -1, color: C.ink, fontVariant: ['tabular-nums'] },
    notch: { position: 'absolute', width: 22, height: 22, borderRadius: 11, backgroundColor: '#0e2827', top: -11 },
    tStation: { fontFamily: F.b, fontSize: 15, lineHeight: 19, color: C.ink, marginTop: 2 },
    routeLine: { flex: 1, height: 2, backgroundColor: C.tealLine },
    routeDot: { width: 10, height: 10, borderRadius: 5, borderWidth: 2.5, borderColor: C.teal, backgroundColor: C.card },
    timeChip: { backgroundColor: C.tealSoft, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 4, marginHorizontal: 6, flexDirection: ROW, alignItems: 'center', gap: 4 },
    timeText: { fontFamily: F.b, fontSize: 14, color: C.teal },
    perf: { borderTopWidth: 1.5, borderStyle: 'dashed', borderColor: C.off, marginVertical: 14, marginHorizontal: -4 },
    meta: { fontFamily: F.r, fontSize: 14, color: C.ink },
    // רצועת רכבת
    stripWrap: { marginTop: 12, marginBottom: 6 },
    stripLoco: { width: 34, height: 26, borderRadius: 7, borderTopLeftRadius: I18nManager.isRTL ? 7 : 16, borderTopRightRadius: I18nManager.isRTL ? 16 : 7, backgroundColor: C.deep, alignItems: 'center', justifyContent: 'center' },
    stripCar: { flex: 1, height: 26, borderRadius: 7, alignItems: 'center', justifyContent: 'center' },
    stripText: { fontFamily: F.b, fontSize: 12 },
    stripBadge: { position: 'absolute', top: 3, right: 3, width: 6, height: 6, borderRadius: 3 },
    coupler: { width: 3, height: 3, backgroundColor: C.mut, borderRadius: 2 },
    // חברים
    count: { fontFamily: F.b, fontSize: 13, color: C.ink, backgroundColor: C.tile, paddingHorizontal: 10, paddingVertical: 3, borderRadius: 10, overflow: 'hidden' },
    empty: { flexDirection: ROW, alignItems: 'center', gap: 10, marginTop: 12, padding: 14, borderRadius: 16, borderWidth: 1.5, borderStyle: 'dashed', borderColor: C.tealLine },
    onlineDot: { position: 'absolute', bottom: 1, right: 1, width: 15, height: 15, borderRadius: 8, backgroundColor: C.green, borderWidth: 3, borderColor: C.card },
    friendName: { fontFamily: F.m, fontSize: 13, color: C.ink, marginTop: 6 },
    friendCar: { fontFamily: F.r, fontSize: 11, color: C.mut },
    // קרונות
    locoTag: { flexDirection: ROW, alignItems: 'center', gap: 4, backgroundColor: C.tealSoft, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10 },
    locoText: { fontFamily: F.m, fontSize: 12, color: C.teal },
    car: { backgroundColor: C.tile, borderRadius: 18, padding: 12, justifyContent: 'space-between', borderWidth: 1.5, borderColor: 'transparent' },
    carFull: { backgroundColor: C.tealSoft, borderColor: C.tealLine },
    carMine: { borderWidth: 2.5, borderColor: C.coral, backgroundColor: C.mineBg },
    carFocus: { borderWidth: 2.5, borderColor: C.teal },
    carLabel: { fontFamily: F.r, fontSize: 12, color: C.mut, textAlign: TA },
    carNo: { fontFamily: F.x, fontSize: 32, lineHeight: 36, color: C.ink, textAlign: TA },
    hereTag: { backgroundColor: C.coral, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
    hereText: { fontFamily: F.b, fontSize: 11, color: '#fff' },
    meter: { flex: 1, height: 6, borderRadius: 3 },
    meterText: { fontFamily: F.m, fontSize: 12, textAlign: TA, marginTop: 5 },
    seg: { flex: 1, minHeight: 50, borderRadius: 16, borderWidth: 1, borderColor: C.line, flexDirection: ROW, alignItems: 'center', justifyContent: 'center', gap: 6 },
    segText: { fontFamily: F.m, fontSize: 15, color: C.ink },
    noteRow: { flexDirection: ROW, alignItems: 'center', gap: 10, marginTop: 12 },
    // פיד
    feedIcon: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
    feedLine: { width: 2, flex: 1, backgroundColor: C.line, marginVertical: 2 },
    leave: { flexDirection: ROW, alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 20, padding: 12 },
    // לשוניות
    // סרגל לשוניות צף, כהה
    tabs: { flexDirection: ROW, backgroundColor: C.deep, marginHorizontal: 14, marginBottom: Platform.OS === 'ios' ? 28 : 12, marginTop: 6, borderRadius: 26, padding: 6, ...Platform.select({ web: { boxShadow: '0 10px 30px rgba(12,31,34,.28)' } as object, default: { shadowColor: '#000', shadowOpacity: .25, shadowRadius: 16, elevation: 8 } }) },
    tab: { flex: 1, flexDirection: ROW, alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 10, borderRadius: 20 },
    tabText: { fontFamily: F.m, fontSize: 13.5 },
    badge: { position: 'absolute', top: -5, right: 4, minWidth: 18, height: 18, borderRadius: 9, backgroundColor: C.coral, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
    badgeText: { fontFamily: F.b, fontSize: 11, color: '#fff' },
    // צ'אט
    bubble: { maxWidth: '80%', paddingHorizontal: 14, paddingVertical: 9, borderRadius: 18, marginTop: 6 },
    bubbleMe: { backgroundColor: C.deep, alignSelf: START },
    bubbleThem: { backgroundColor: C.card, alignSelf: I18nManager.isRTL ? 'flex-end' : 'flex-start', borderWidth: 1, borderColor: C.line },
    chip: { flexDirection: ROW, alignItems: 'center', gap: 6, paddingHorizontal: 12, minHeight: 38, borderRadius: 19, borderWidth: 1, borderColor: C.line, backgroundColor: C.card },
    chipOn: { backgroundColor: C.deep, borderColor: C.deep },
    chipText: { fontFamily: F.m, fontSize: 14, color: C.ink },
    composer: { flexDirection: ROW, alignItems: 'center', gap: 8, padding: 10, backgroundColor: C.card, borderTopWidth: 1, borderColor: C.line },
    sendBtn: { width: 46, height: 46, borderRadius: 23, backgroundColor: C.coral, alignItems: 'center', justifyContent: 'center' },
    // פרופיל
    rowItem: { flexDirection: ROW, alignItems: 'center', gap: 12, paddingVertical: 14, borderBottomWidth: 1, borderColor: C.line },
    swatch: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
    miniBadge: { position: 'absolute', bottom: -3, left: -3, width: 18, height: 18, borderRadius: 9, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: C.card },
    toast: { position: 'absolute', top: Platform.OS === 'ios' ? 54 : 30, left: 16, right: 16, zIndex: 10, flexDirection: ROW, alignItems: 'center', gap: 12, backgroundColor: C.card, padding: 12, borderRadius: 20, borderWidth: 1, borderColor: C.line, ...Platform.select({ web: { boxShadow: '0 12px 32px rgba(12,31,34,.18)' } as object, default: { shadowColor: '#000', shadowOpacity: .18, shadowRadius: 18 } }), elevation: 8 },
  });
}

export type Theme = { C: Colors; st: ReturnType<typeof makeStyles>; dark: boolean };
export const ThemeCtx = createContext<Theme>({ C: light, st: makeStyles(light), dark: false });
export const useT = () => useContext(ThemeCtx);
