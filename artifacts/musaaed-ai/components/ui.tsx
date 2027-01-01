import { Feather } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React from 'react';
import { Platform, Pressable, StyleSheet, Text, View, type TextProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useColors } from '@/hooks/useColors';

export const font = {
  regular: 'IBMPlexSansArabic_400Regular',
  medium: 'IBMPlexSansArabic_500Medium',
  bold: 'IBMPlexSansArabic_700Bold',
};

export function T({ style, weight = 'regular', muted, ...props }: TextProps & { weight?: keyof typeof font; muted?: boolean }) {
  const c = useColors();
  return <Text {...props} style={[styles.text, { fontFamily: font[weight], color: muted ? c.mutedForeground : c.foreground }, style]} />;
}

export function IconButton({ icon, label, onPress, color, disabled }: {
  icon: keyof typeof Feather.glyphMap; label: string; onPress(): void; color?: string; disabled?: boolean;
}) {
  const c = useColors();
  return (
    <Pressable
      accessibilityRole="button" accessibilityLabel={label} testID={label} onPress={onPress} disabled={disabled}
      style={({ pressed }) => [styles.icon, { opacity: disabled ? 0.35 : pressed ? 0.6 : 1 }]}>
      <Feather name={icon} size={22} color={color ?? c.foreground} />
    </Pressable>
  );
}

export function Button({ title, onPress, variant = 'primary', disabled }: {
  title: string; onPress(): void; variant?: 'primary' | 'secondary' | 'danger'; disabled?: boolean;
}) {
  const c = useColors();
  const bg = variant === 'primary' ? c.primary : variant === 'danger' ? c.destructive : c.secondary;
  const fg = variant === 'primary' ? c.primaryForeground : variant === 'danger' ? c.destructiveForeground : c.secondaryForeground;
  return (
    <Pressable
      accessibilityRole="button" onPress={onPress} disabled={disabled}
      style={({ pressed }) => [styles.button, { backgroundColor: bg, opacity: disabled ? 0.4 : pressed ? 0.75 : 1 }]}>
      <Text style={{ color: fg, fontFamily: font.medium, fontSize: 15 }}>{title}</Text>
    </Pressable>
  );
}

export function Header({ title, back, actions }: { title: string; back?: boolean; actions?: React.ReactNode }) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const top = Platform.OS === 'web' ? 67 : insets.top;
  return (
    <View style={[styles.header, { paddingTop: top + 8, borderBottomColor: c.border, backgroundColor: c.background }]}>
      {back ? <IconButton icon="arrow-right" label="رجوع" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} /> : null}
      <T weight="bold" style={styles.title}>{title}</T>
      {actions}
    </View>
  );
}

const styles = StyleSheet.create({
  text: { fontSize: 15, lineHeight: 24, textAlign: 'right', writingDirection: 'rtl' },
  icon: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  button: { minHeight: 46, borderRadius: 14, paddingHorizontal: 18, alignItems: 'center', justifyContent: 'center' },
  header: { flexDirection: 'row-reverse', alignItems: 'center', paddingHorizontal: 12, paddingBottom: 8, borderBottomWidth: StyleSheet.hairlineWidth },
  title: { flex: 1, fontSize: 22, lineHeight: 34, paddingHorizontal: 8 },
});
