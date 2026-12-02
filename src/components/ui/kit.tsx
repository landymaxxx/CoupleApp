import React from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  StyleProp,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  TextStyle,
  View,
  ViewStyle,
} from 'react-native';

import { colors, fontSize, radius, shadows, spacing } from '../../theme/tokens';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';

export interface AppButtonProps {
  title: string;
  onPress?: () => void;
  variant?: ButtonVariant;
  icon?: string;
  loading?: boolean;
  disabled?: boolean;
  fullWidth?: boolean;
  compact?: boolean;
  style?: StyleProp<ViewStyle>;
}

export function AppButton({
  title,
  onPress,
  variant = 'primary',
  icon,
  loading = false,
  disabled = false,
  fullWidth = false,
  compact = false,
  style,
}: AppButtonProps) {
  const isDisabled = disabled || loading;

  return (
    <Pressable
      onPress={isDisabled ? undefined : onPress}
      disabled={isDisabled}
      style={({ pressed }) => [
        styles.btn,
        compact ? styles.btnCompact : styles.btnRegular,
        variant === 'primary' && styles.btnPrimary,
        variant === 'secondary' && styles.btnSecondary,
        variant === 'ghost' && styles.btnGhost,
        variant === 'danger' && styles.btnDanger,
        fullWidth && styles.stretch,
        pressed && !isDisabled && styles.btnPressed,
        isDisabled && styles.btnDisabled,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator
          size="small"
          color={variant === 'primary' || variant === 'danger' ? colors.textInverse : colors.brand}
        />
      ) : (
        <>
          {icon ? <Text style={styles.btnIcon}>{icon}</Text> : null}
          <Text
            style={[
              styles.btnText,
              compact && styles.btnTextCompact,
              variant === 'primary' && { color: colors.textInverse },
              variant === 'secondary' && { color: colors.brand },
              variant === 'ghost' && { color: colors.textMuted },
              variant === 'danger' && { color: colors.textInverse },
            ]}
            numberOfLines={1}
          >
            {title}
          </Text>
        </>
      )}
    </Pressable>
  );
}

export interface IconButtonProps {
  icon: string;
  onPress?: () => void;
  size?: number;
  tone?: 'light' | 'soft' | 'transparent';
  disabled?: boolean;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
}

export function IconButton({
  icon,
  onPress,
  size = 38,
  tone = 'soft',
  disabled = false,
  accessibilityLabel,
  style,
}: IconButtonProps) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityLabel={accessibilityLabel}
      hitSlop={6}
      style={({ pressed }) => [
        styles.iconBtn,
        { width: size, height: size, borderRadius: size / 2 },
        tone === 'soft' && styles.iconBtnSoft,
        tone === 'light' && styles.iconBtnLight,
        tone === 'transparent' && styles.iconBtnTransparent,
        pressed && !disabled && { opacity: 0.65 },
        disabled && { opacity: 0.4 },
        style,
      ]}
    >
      <Text style={{ fontSize: Math.round(size * 0.45) }}>{icon}</Text>
    </Pressable>
  );
}

export interface ChipProps {
  label: string;
  active?: boolean;
  onPress?: () => void;
  icon?: string;
  style?: StyleProp<ViewStyle>;
}

export function Chip({ label, active = false, onPress, icon, style }: ChipProps) {
  const body = (
    <>
      {icon ? <Text style={styles.chipIcon}>{icon}</Text> : null}
      <Text style={[styles.chipText, active && { color: colors.textInverse }]} numberOfLines={1}>
        {label}
      </Text>
    </>
  );

  if (!onPress) {
    return <View style={[styles.chip, active && styles.chipActive, style]}>{body}</View>;
  }

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.chip, active && styles.chipActive, pressed && { opacity: 0.7 }, style]}
    >
      {body}
    </Pressable>
  );
}

export interface CardProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  padded?: boolean;
  muted?: boolean;
}

export function Card({ children, style, padded = true, muted = false }: CardProps) {
  return (
    <View
      style={[
        styles.card,
        padded && { padding: spacing.lg },
        muted && { backgroundColor: colors.surfaceAlt },
        style,
      ]}
    >
      {children}
    </View>
  );
}

export function Divider({ style }: { style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.divider, style]} />;
}

export interface AvatarProps {
  uri?: string | null;
  name?: string | null;
  size?: number;
  emoji?: string;
  ring?: boolean;
}

export function Avatar({ uri, name, size = 40, emoji, ring = false }: AvatarProps) {
  const letter = (name || '').trim().charAt(0).toUpperCase() || '?';
  const common: ViewStyle = {
    width: size,
    height: size,
    borderRadius: size / 2,
    alignItems: 'center',
    justifyContent: 'center',
  };

  return (
    <View
      style={[
        common,
        { backgroundColor: colors.brandSoft },
        ring && { borderWidth: 2, borderColor: colors.surface },
      ]}
    >
      {uri ? (
        <Image source={{ uri }} style={{ width: size, height: size, borderRadius: size / 2 }} />
      ) : (
        <Text
          style={{
            fontSize: Math.round(size * 0.42),
            fontWeight: '700',
            color: colors.brand,
          }}
        >
          {emoji || letter}
        </Text>
      )}
    </View>
  );
}

export interface TextFieldProps extends TextInputProps {
  label?: string;
  hint?: string;
  leftIcon?: string;
  rightElement?: React.ReactNode;
  containerStyle?: StyleProp<ViewStyle>;
  inputStyle?: StyleProp<TextStyle>;
}

export function TextField({
  label,
  hint,
  leftIcon,
  rightElement,
  containerStyle,
  inputStyle,
  multiline,
  ...rest
}: TextFieldProps) {
  return (
    <View style={[{ marginBottom: spacing.md }, containerStyle]}>
      {label ? <Text style={styles.fieldLabel}>{label}</Text> : null}
      <View style={[styles.fieldBox, multiline && styles.fieldBoxMultiline]}>
        {leftIcon ? <Text style={styles.fieldIcon}>{leftIcon}</Text> : null}
        <TextInput
          placeholderTextColor={colors.textFaint}
          multiline={multiline}
          style={[styles.fieldInput, multiline && styles.fieldInputMultiline, inputStyle]}
          {...rest}
        />
        {rightElement}
      </View>
      {hint ? <Text style={styles.fieldHint}>{hint}</Text> : null}
    </View>
  );
}

export interface ScreenHeaderProps {
  title: string;
  subtitle?: string;
  onBack?: () => void;
  backLabel?: string;
  left?: React.ReactNode;
  right?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}

export function ScreenHeader({
  title,
  subtitle,
  onBack,
  backLabel = 'Quay lại',
  left,
  right,
  style,
}: ScreenHeaderProps) {
  return (
    <View style={[styles.header, style]}>
      <View style={styles.headerLeft}>
        {onBack ? (
          <Pressable
            onPress={onBack}
            hitSlop={8}
            style={({ pressed }) => [styles.backBtn, pressed && { opacity: 0.6 }]}
          >
            <Text style={styles.backIcon}>‹</Text>
            <Text style={styles.backLabel}>{backLabel}</Text>
          </Pressable>
        ) : null}
        {left}
      </View>

      <View style={styles.headerCenter}>
        <Text style={styles.headerTitle} numberOfLines={1}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={styles.headerSubtitle} numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
      </View>

      <View style={styles.headerRight}>{right}</View>
    </View>
  );
}

export interface EmptyStateProps {
  icon?: string;
  title: string;
  description?: string;
  action?: React.ReactNode;
}

export function EmptyState({ icon = '📭', title, description, action }: EmptyStateProps) {
  return (
    <View style={styles.empty}>
      <Text style={styles.emptyIcon}>{icon}</Text>
      <Text style={styles.emptyTitle}>{title}</Text>
      {description ? <Text style={styles.emptyDesc}>{description}</Text> : null}
      {action ? <View style={{ marginTop: spacing.lg }}>{action}</View> : null}
    </View>
  );
}

export interface TogglePillProps {
  label: string;
  value: boolean;
  onValueChange: (next: boolean) => void;
  icon?: string;
  offLabel?: string;
  disabled?: boolean;
}

/** Công tắc dạng viên thuốc — rõ ràng hơn Switch mặc định. */
export function TogglePill({
  label,
  value,
  onValueChange,
  icon,
  offLabel,
  disabled = false,
}: TogglePillProps) {
  return (
    <Pressable
      onPress={() => !disabled && onValueChange(!value)}
      disabled={disabled}
      style={({ pressed }) => [
        styles.pill,
        value ? styles.pillOn : styles.pillOff,
        pressed && { opacity: 0.75 },
        disabled && { opacity: 0.45 },
      ]}
    >
      {icon ? <Text style={styles.pillIcon}>{icon}</Text> : null}
      <Text
        style={[styles.pillText, value ? { color: colors.textInverse } : { color: colors.textMuted }]}
        numberOfLines={1}
      >
        {value ? label : offLabel ?? label}
      </Text>
      <View style={[styles.pillDot, value ? styles.pillDotOn : styles.pillDotOff]}>
        <View style={[styles.pillKnob, value ? styles.pillKnobOn : styles.pillKnobOff]} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  stretch: { alignSelf: 'stretch' },

  btn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md,
  },
  btnRegular: { paddingVertical: 13, paddingHorizontal: spacing.lg },
  btnCompact: { paddingVertical: 9, paddingHorizontal: spacing.md },
  btnPrimary: { backgroundColor: colors.brand, ...shadows.card },
  btnSecondary: { backgroundColor: colors.brandSoft, borderWidth: 1, borderColor: colors.brand },
  btnGhost: { backgroundColor: 'transparent' },
  btnDanger: { backgroundColor: colors.danger },
  btnPressed: { opacity: 0.85, transform: [{ scale: 0.99 }] },
  btnDisabled: { opacity: 0.5 },
  btnIcon: { marginRight: spacing.sm, fontSize: fontSize.base },
  btnText: { fontSize: fontSize.base, fontWeight: '700' },
  btnTextCompact: { fontSize: fontSize.md },

  iconBtn: { alignItems: 'center', justifyContent: 'center' },
  iconBtnSoft: { backgroundColor: colors.surfaceAlt },
  iconBtnLight: { backgroundColor: colors.surface, ...shadows.card },
  iconBtnTransparent: { backgroundColor: 'transparent' },

  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: 7,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    marginRight: spacing.sm,
    marginBottom: spacing.sm,
  },
  chipActive: { backgroundColor: colors.brand, borderColor: colors.brand },
  chipIcon: { marginRight: spacing.xs, fontSize: fontSize.md },
  chipText: { fontSize: fontSize.sm, fontWeight: '600', color: colors.textMuted },

  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadows.card,
  },
  divider: { height: 1, backgroundColor: colors.border, marginVertical: spacing.md },

  fieldLabel: {
    fontSize: fontSize.sm,
    fontWeight: '700',
    color: colors.textMuted,
    marginBottom: spacing.xs,
  },
  fieldBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
  },
  fieldBoxMultiline: { alignItems: 'flex-start', paddingVertical: spacing.sm },
  fieldIcon: { marginRight: spacing.sm, fontSize: fontSize.base },
  fieldInput: {
    flex: 1,
    paddingVertical: 11,
    fontSize: fontSize.base,
    color: colors.text,
  },
  fieldInputMultiline: { minHeight: 84, textAlignVertical: 'top' },
  fieldHint: { fontSize: fontSize.xs, color: colors.textFaint, marginTop: spacing.xs },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  headerLeft: { flexDirection: 'row', alignItems: 'center', minWidth: 84 },
  headerCenter: { flex: 1, alignItems: 'center' },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    minWidth: 84,
  },
  backBtn: { flexDirection: 'row', alignItems: 'center' },
  backIcon: { fontSize: 24, color: colors.brand, marginRight: 2, marginTop: -2 },
  backLabel: { fontSize: fontSize.md, fontWeight: '700', color: colors.brand },
  headerTitle: { fontSize: fontSize.lg, fontWeight: '800', color: colors.text },
  headerSubtitle: { fontSize: fontSize.xs, color: colors.textFaint, marginTop: 1 },

  empty: { alignItems: 'center', justifyContent: 'center', paddingVertical: spacing.xxl },
  emptyIcon: { fontSize: 40, marginBottom: spacing.md },
  emptyTitle: { fontSize: fontSize.base, fontWeight: '700', color: colors.text },
  emptyDesc: {
    fontSize: fontSize.md,
    color: colors.textMuted,
    marginTop: spacing.xs,
    textAlign: 'center',
    paddingHorizontal: spacing.xl,
    lineHeight: 19,
  },

  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: spacing.md,
    paddingRight: spacing.sm,
    paddingVertical: 7,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
  pillOn: { backgroundColor: colors.brand, borderColor: colors.brand },
  pillOff: { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
  pillIcon: { fontSize: fontSize.md, marginRight: spacing.xs },
  pillText: { fontSize: fontSize.sm, fontWeight: '700', marginRight: spacing.sm },
  pillDot: { width: 34, height: 20, borderRadius: 10, justifyContent: 'center' },
  pillDotOn: { backgroundColor: 'rgba(255,255,255,0.35)' },
  pillDotOff: { backgroundColor: colors.borderStrong },
  pillKnob: { width: 16, height: 16, borderRadius: 8, backgroundColor: colors.surface },
  pillKnobOn: { alignSelf: 'flex-end', marginRight: 2 },
  pillKnobOff: { alignSelf: 'flex-start', marginLeft: 2 },
});




