// Shared building blocks: screen frame with top bar, chips, segmented control, buttons, sheet.
import { router } from 'expo-router';
import { type ReactNode } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { play } from '../lib/sound';
import { haptic } from '../lib/haptics';
import { font, ink, muted, shadow } from '../theme';
import { Icon, type IconName } from './icons';

export function Screen({ bg, children }: { bg: string; children: ReactNode }) {
  const ins = useSafeAreaInsets();
  return (
    <View style={[styles.screen, { backgroundColor: bg, paddingTop: ins.top, paddingBottom: Math.max(ins.bottom, 12) }]}>
      {children}
    </View>
  );
}

export function TopBar({ title, right, onRight, rightLabel, dark }: { title: string; right?: IconName; onRight?: () => void; rightLabel?: string; dark?: boolean }) {
  return (
    <View style={styles.top}>
      <RoundBtn icon="back" label="Back to toys" onPress={() => { play('click', 0.6); router.back(); }} />
      <Text style={[styles.title, dark && { color: '#C9D6FF' }]} accessibilityRole="header">{title}</Text>
      {right ? <RoundBtn icon={right} label={rightLabel ?? title} onPress={onRight} /> : <View style={{ width: 44 }} />}
    </View>
  );
}

export function RoundBtn({ icon, label, onPress, style }: { icon: IconName; label: string; onPress?: () => void; style?: StyleProp<ViewStyle> }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={6}
      style={({ pressed }) => [styles.rnd, shadow, pressed && { transform: [{ scale: 0.94 }] }, style]}>
      <Icon name={icon} size={20} color={ink} />
    </Pressable>
  );
}

export function Chips({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={[{ flexGrow: 0 }, style]} contentContainerStyle={styles.chips}>
      {children}
    </ScrollView>
  );
}

export function Chip({ label, on, onPress, disabled, icon }: { label: string; on?: boolean; onPress?: () => void; disabled?: boolean; icon?: IconName }) {
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: !!on, disabled }} disabled={disabled}
      onPress={() => { onPress?.(); play('click', 0.6); haptic(); }}
      style={[styles.chip, shadow, on && styles.chipOn, disabled && { opacity: 0.55 }]}>
      {icon ? <Icon name={icon} size={13} color={on ? '#fff' : muted} /> : null}
      <Text style={[styles.chipT, on && { color: '#fff' }]}>{label}</Text>
    </Pressable>
  );
}

export function Seg<T extends string>({ items, value, onChange, style }: { items: [T, string][]; value: T; onChange: (v: T) => void; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[styles.seg, shadow, style]} accessibilityRole="radiogroup">
      {items.map(([v, label]) => (
        <Pressable key={v} accessibilityRole="radio" accessibilityState={{ selected: v === value }}
          onPress={() => { onChange(v); play('click', 0.6); haptic(); }}
          style={[styles.segB, v === value && { backgroundColor: ink }]}>
          <Text style={[styles.segT, v === value && { color: '#fff' }]}>{label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

export function Cta({ label, onPress, color = ink, disabled, style, small }: { label: string; onPress?: () => void; color?: string; disabled?: boolean; style?: StyleProp<ViewStyle>; small?: boolean }) {
  return (
    <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress}
      style={({ pressed }) => [styles.cta, small && { height: 48 }, { backgroundColor: color }, disabled && { opacity: 0.85 }, pressed && { transform: [{ scale: 0.98 }] }, style]}>
      <Text style={styles.ctaT}>{label}</Text>
    </Pressable>
  );
}

export function Ghost({ label, onPress, style, disabled, small }: { label: string; onPress?: () => void; style?: StyleProp<ViewStyle>; disabled?: boolean; small?: boolean }) {
  return (
    <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress}
      style={({ pressed }) => [styles.cta, small && { height: 48 }, styles.ghost, shadow, disabled && { opacity: 0.5 }, pressed && { transform: [{ scale: 0.98 }] }, style]}>
      <Text style={[styles.ctaT, { color: ink }]}>{label}</Text>
    </Pressable>
  );
}

export function Note({ children, color = muted, style }: { children: ReactNode; color?: string; style?: StyleProp<TextStyle> }) {
  return <Text style={[styles.note, { color }, style]}>{children}</Text>;
}

export function Sheet({ visible, title, onClose, children }: { visible: boolean; title: string; onClose: () => void; children: ReactNode }) {
  const ins = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.scrim} onPress={onClose} accessibilityLabel="Close" />
      <View style={[styles.sheet, { bottom: Math.max(ins.bottom, 12) }]}>
        <Text style={styles.sheetT}>{title}</Text>
        {children}
        <Ghost label="Close" small onPress={onClose} style={{ marginTop: 12 }} />
      </View>
    </Modal>
  );
}

export const styles = StyleSheet.create({
  screen: { flex: 1 },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: 4 },
  title: { fontFamily: font.black, fontSize: 20, color: ink },
  rnd: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  chips: { gap: 8, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 4 },
  chip: { height: 36, paddingHorizontal: 14, borderRadius: 18, backgroundColor: '#fff', flexDirection: 'row', alignItems: 'center', gap: 6 },
  chipOn: { backgroundColor: ink },
  chipT: { fontFamily: font.heavy, fontSize: 14, color: muted },
  seg: { flexDirection: 'row', backgroundColor: '#fff', borderRadius: 22, padding: 3 },
  segB: { height: 38, paddingHorizontal: 12, borderRadius: 19, justifyContent: 'center' },
  segT: { fontFamily: font.heavy, fontSize: 14, color: muted },
  cta: { height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 },
  ctaT: { fontFamily: font.heavy, fontSize: 17, color: '#fff' },
  ghost: { backgroundColor: '#fff' },
  note: { fontFamily: font.bold, fontSize: 13, textAlign: 'center' },
  big: { fontFamily: font.black, fontSize: 46, color: ink, lineHeight: 52, fontVariant: ['tabular-nums'] },
  sub: { fontFamily: font.bold, fontSize: 14, color: muted },
  foot: { paddingHorizontal: 20, gap: 10 },
  scrim: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: 'rgba(30,34,51,.25)' },
  sheet: { position: 'absolute', left: 12, right: 12, backgroundColor: '#fff', borderRadius: 24, padding: 18 },
  sheetT: { fontFamily: font.black, fontSize: 18, color: ink, marginBottom: 8 }
});
