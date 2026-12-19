import { useRef, useState, type ReactNode } from 'react';
import {
  KeyboardAvoidingView, Platform, Pressable, ScrollView,
  StyleSheet, Text, TextInput, View,
} from 'react-native';
import { router } from 'expo-router';
import { ArrowLeft, ArrowUpRight } from 'lucide-react-native';
import { colors, mono, ui } from '@/theme/tokens';
import { useApp } from '@/store/app';
import type { CoordinationRecord } from '@/types/models';

export { ui, colors, mono };

export function Label({ children }: { children: ReactNode }) {
  return <Text style={ui.label}>{children}</Text>;
}
export function Body({ children }: { children: ReactNode }) {
  return <Text style={ui.text}>{children}</Text>;
}
export function Note({ children }: { children: ReactNode }) {
  return <Text style={ui.muted}>{children}</Text>;
}
export function Card({ children }: { children: ReactNode }) {
  return <View style={ui.card}>{children}</View>;
}

interface ScreenProps {
  title: string;
  eyebrow?: string;
  children: ReactNode;
  back?: boolean;
  action?: ReactNode;
}
export function Screen({ title, eyebrow, children, back = false, action }: ScreenProps) {
  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: colors.bg }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={styles.header}>
        {back && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Go back"
            onPress={() => router.canGoBack() ? router.back() : router.replace('/')}
            style={styles.back}>
            <ArrowLeft color={colors.text} size={22} />
          </Pressable>
        )}
        <View style={{ flex: 1, minWidth: 0 }}>
          {eyebrow && <Label>{eyebrow}</Label>}
          <Text style={ui.title}>{title}</Text>
        </View>
        {action}
      </View>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
        {children}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

interface ButtonProps {
  label: string;
  onPress: () => void | Promise<unknown>;
  tone?: 'default' | 'primary' | 'danger';
  disabled?: boolean;
}
export function Button({ label, onPress, tone = 'default', disabled = false }: ButtonProps) {
  const [busy, setBusy] = useState(false);
  const locked = useRef(false);

  async function press() {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    try {
      await onPress();
    } catch (error) {
      useApp.getState().notify(error instanceof Error ? error.message : 'Action failed.');
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: disabled || busy, busy }}
      disabled={disabled || busy}
      onPress={press}
      style={({ pressed }) => [
        styles.button,
        tone === 'primary' && { backgroundColor: colors.text, borderColor: colors.text },
        tone === 'danger' && { borderColor: colors.red },
        (disabled || busy) && { opacity: .45 },
        pressed && { opacity: .7 },
      ]}>
      <Text style={[
        styles.buttonText,
        tone === 'primary' && { color: colors.bg },
        tone === 'danger' && { color: colors.red },
      ]}>
        {busy ? 'Working…' : label}
      </Text>
    </Pressable>
  );
}

interface ChoicesProps {
  values: { value: string; label: string }[];
  selected: string;
  onSelect: (value: string) => void;
}
export function Choices({ values, selected, onSelect }: ChoicesProps) {
  return (
    <View style={ui.row}>
      {values.map(option => (
        <Pressable
          key={option.value}
          accessibilityRole="radio"
          accessibilityState={{ checked: selected === option.value }}
          onPress={() => onSelect(option.value)}
          style={[
            styles.choice,
            selected === option.value && { borderColor: colors.text, backgroundColor: '#171717' },
          ]}>
          <Text style={[
            ui.muted,
            { flexShrink: 1 },
            selected === option.value && { color: colors.text },
          ]}>
            {option.label}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

interface FieldProps {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  multiline?: boolean;
  numeric?: boolean;
}
export function Field({ label, value, onChangeText, multiline = false, numeric = false }: FieldProps) {
  return (
    <View style={{ gap: 8 }}>
      <Label>{label}</Label>
      <TextInput
        accessibilityLabel={label}
        value={value}
        onChangeText={onChangeText}
        multiline={multiline}
        keyboardType={numeric ? 'number-pad' : 'default'}
        maxLength={multiline ? 1500 : 120}
        placeholderTextColor={colors.muted}
        style={[ui.input, multiline && { minHeight: 96, textAlignVertical: 'top' }]}
      />
    </View>
  );
}

export function Empty({ text }: { text: string }) {
  return <Card><Label>NOTHING HERE YET</Label><Note>{text}</Note></Card>;
}
export function age(timestamp: number) {
  const minutes = Math.max(0, Math.floor((Date.now() - timestamp) / 60000));
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes}m ago`;
  if (minutes < 1440) return `${Math.floor(minutes / 60)}h ago`;
  return `${Math.floor(minutes / 1440)}d ago`;
}
export function Status({ value }: { value: string }) {
  let color: string = colors.secondary;
  if (['critical', 'BLOCKED', 'HAZARDOUS'].includes(value)) color = colors.red;
  else if (['high', 'QUEUED', 'EXPLORING'].includes(value)) color = colors.amber;
  else if (['RESOLVED', 'CLEAR', 'ACKNOWLEDGED'].includes(value)) color = colors.green;
  return <Text style={[ui.label, { color, letterSpacing: .5 }]}>{value.replaceAll('_', ' ').toUpperCase()}</Text>;
}

export function RecordCard({ record }: { record: CoordinationRecord }) {
  const neighbourhood = useApp(s =>
    s.data?.neighbourhoods.find(n => n.id === record.neighbourhoodId)?.name ?? record.neighbourhoodId,
  );
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`View ${record.title}`}
      onPress={() => router.push({ pathname: '/request/[id]', params: { id: record.id } })}
      style={({ pressed }) => [ui.card, { opacity: pressed ? .65 : 1 }]}>
      <View style={ui.between}>
        <Label>{record.kind === 'request' ? `${record.mode} / ${record.category}` : record.kind}</Label>
        <Status value={record.urgency} />
      </View>
      <View style={ui.between}>
        <Text style={[ui.text, { flex: 1, fontSize: 18, fontWeight: '600' }]}>
          {record.quantity ? `${record.quantity} ${record.unit} · ` : ''}{record.title}
        </Text>
        <ArrowUpRight color={colors.secondary} size={20} />
      </View>
      <Note>{neighbourhood || 'Local area'} · {age(record.updatedAt)}</Note>
      <View style={ui.between}>
        <Status value={record.status} />
        <Status value={record.delivery} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row', alignItems: 'center', padding: 16, minHeight: 88,
    gap: 8, borderBottomWidth: 1, borderBottomColor: colors.border,
  },
  back: { width: 48, minHeight: 48, justifyContent: 'center', alignItems: 'center' },
  content: { padding: 16, gap: 24, paddingBottom: 32 },
  button: {
    borderWidth: 1, borderColor: colors.border, borderRadius: 6,
    minHeight: 48, minWidth: 48, padding: 12, alignItems: 'center', justifyContent: 'center',
  },
  buttonText: { color: colors.text, fontSize: 14, fontWeight: '600', textAlign: 'center' },
  choice: {
    minHeight: 48, minWidth: 48, maxWidth: '100%', justifyContent: 'center',
    borderWidth: 1, borderColor: colors.border, borderRadius: 6,
    paddingHorizontal: 12, paddingVertical: 8, flexShrink: 1,
  },
});
