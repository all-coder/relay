import { Platform, StyleSheet } from 'react-native';
export const colors = { bg: '#000000', surface: '#0A0A0A', text: '#FFFFFF', secondary: '#A3A3A3', muted: '#737373', border: '#303030', red: '#FF4444', amber: '#FBBF24', green: '#4ADE80' };
export const mono = Platform.select({ ios: 'Menlo', android: 'monospace', default: 'monospace' });
export const ui = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  between: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  card: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 8, padding: 16, gap: 12 },
  label: { color: colors.secondary, fontFamily: mono, fontSize: 11, letterSpacing: 1.5, lineHeight: 18 },
  text: { color: colors.text, fontSize: 15, lineHeight: 22 },
  muted: { color: colors.secondary, fontSize: 13, lineHeight: 20 },
  title: { color: colors.text, fontSize: 24, fontWeight: '700', letterSpacing: -0.6, flexShrink: 1 },
  input: { color: colors.text, backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 6, padding: 12, minHeight: 48, fontSize: 16 },
});
