// Plain building blocks for the list-based screens. Colours and type come
// from the active theme (see src/theme).
import Ionicons from '@expo/vector-icons/Ionicons';
import { Children, useState, type ComponentProps, type ReactNode } from 'react';
import { Pressable, Text, TextInput, View, type StyleProp, type TextInputProps, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useEnsureVisible } from '@/components/KeyboardAwareScroll';
import type { DragHandlers } from '@/components/ReorderableList';
import { fonts } from '@/theme/palette';
import { useTheme } from '@/theme/settings';

export type IconName = ComponentProps<typeof Ionicons>['name'];

type ButtonProps = {
  label: string;
  onPress: () => void;
  /** primary: the screen's one main action, filled blue. link: a blue text action. danger: outlined in the negative colour. quiet: a grey text action. */
  variant?: 'primary' | 'secondary' | 'danger' | 'link' | 'quiet';
  icon?: IconName;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  compact?: boolean;
  /** What a screen reader says, when the label alone is a symbol like "−". */
  accessibilityLabel?: string;
};

export function Button({ label, onPress, variant = 'secondary', icon, disabled, style, compact, accessibilityLabel }: ButtonProps) {
  const { styles, colors } = useTheme();
  const textColor =
    variant === 'primary'
      ? colors.onPrimary
      : variant === 'danger'
        ? colors.negative
        : variant === 'quiet'
          ? colors.muted
          : variant === 'link'
            ? colors.action
            : colors.text;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled: !!disabled }}
      onPress={onPress}
      disabled={disabled}
      // Smaller buttons keep a 44-point touch area.
      hitSlop={compact || variant === 'link' || variant === 'quiet' ? 4 : undefined}
      style={({ pressed }) => [
        styles.button,
        !label && styles.buttonIconOnly,
        compact && styles.buttonCompact,
        variant === 'primary' && styles.buttonPrimary,
        variant === 'danger' && styles.buttonDanger,
        (variant === 'link' || variant === 'quiet') && styles.buttonLink,
        disabled && styles.buttonDisabled,
        pressed && styles.pressed,
        style,
      ]}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        {icon ? <Ionicons name={icon} size={(compact ? 16 : 18) + (label ? 0 : 2)} color={textColor} /> : null}
        {label ? (
          <Text
            style={[
              styles.buttonText,
              // Large text wraps inside the button.
              { flexShrink: 1, textAlign: 'center' },
              variant === 'primary' && styles.buttonTextPrimary,
              variant === 'danger' && styles.buttonTextDanger,
              variant === 'link' && [styles.buttonTextLink, !compact && { fontFamily: fonts.semibold }],
              variant === 'quiet' && { color: colors.muted, fontFamily: fonts.medium },
              compact && { fontSize: 14 },
            ]}
          >
            {label}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

type ListRowProps = {
  title: string;
  subtitle?: string;
  /** A line in the data hue under the title, e.g. "In progress · started 16:55". */
  status?: string;
  /** Colour of the status line; the data hue unless given. */
  statusColor?: string;
  onPress?: () => void;
  right?: ReactNode;
  disabled?: boolean;
};

export function ListRow({ title, subtitle, status, statusColor, onPress, right, disabled }: ListRowProps) {
  const { styles, colors } = useTheme();
  return (
    <Pressable
      accessibilityRole={onPress ? 'button' : undefined}
      onPress={onPress}
      disabled={disabled || !onPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressed, disabled && styles.buttonDisabled]}
    >
      <View style={styles.rowText}>
        <Text style={styles.rowTitle} numberOfLines={1}>
          {title}
        </Text>
        {status ? <Text style={[styles.rowSubtitle, { color: statusColor ?? colors.accent }]}>{status}</Text> : null}
        {subtitle ? <Text style={styles.rowSubtitle}>{subtitle}</Text> : null}
      </View>
      {right}
    </Pressable>
  );
}

/** One card holding a list of rows, with a hairline between them. */
export function CardList({ children }: { children: ReactNode }) {
  const { styles, colors } = useTheme();
  return (
    <View style={[styles.card, { paddingVertical: 4, gap: 0 }]}>
      {Children.toArray(children).map((child, i) => (
        <View key={i} style={i > 0 && { borderTopWidth: 1, borderTopColor: colors.border }}>
          {child}
        </View>
      ))}
    </View>
  );
}

/** A row inside a CardList: a title, an optional second line, and a value or control on the right. */
export function CardRow({
  title,
  subtitle,
  right,
  onPress,
  disabled,
}: {
  title: string;
  subtitle?: string;
  right?: ReactNode;
  onPress?: () => void;
  disabled?: boolean;
}) {
  const { styles } = useTheme();
  const layout = { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64, paddingVertical: 12 } as const;
  const content = (
    <>
      <View style={styles.rowText}>
        <Text style={styles.rowTitle} numberOfLines={1}>
          {title}
        </Text>
        {subtitle ? <Text style={[styles.muted, styles.number]}>{subtitle}</Text> : null}
      </View>
      {right}
    </>
  );
  // A plain view, not a disabled button, which would mark the control inside it as disabled too.
  if (!onPress) return <View style={layout}>{content}</View>;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [layout, pressed && styles.pressed, disabled && styles.buttonDisabled]}
    >
      {content}
    </Pressable>
  );
}

/** A row of a ReorderableList inside a CardList: it draws its own hairline, and lifts out of the panel while dragged. */
export function DraggableRow({
  title,
  subtitle,
  right,
  onPress,
  lifted,
  first,
  ...drag
}: {
  title: string;
  subtitle: string;
  right: ReactNode;
  onPress?: () => void;
  lifted: boolean;
  first: boolean;
} & DragHandlers) {
  const { styles, colors } = useTheme();
  const layout = { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64, paddingVertical: 12 } as const;
  const content = (
    <>
      <View style={{ flex: 1 }}>
        <Text style={styles.rowTitle} numberOfLines={1}>
          {title}
        </Text>
        <Text style={[styles.muted, styles.number]}>{subtitle}</Text>
      </View>
      {right}
    </>
  );
  return (
    <View style={!first && { borderTopWidth: 1, borderTopColor: lifted ? 'transparent' : colors.border }}>
      {onPress ? (
        <Pressable
          accessibilityRole="button"
          onPress={onPress}
          {...drag}
          style={({ pressed }) => [
            layout,
            // Wider than the panel's content, so the lifted outline doesn't touch the text.
            { marginHorizontal: -12, paddingHorizontal: 12, borderRadius: 20 },
            lifted ? { backgroundColor: colors.surface, boxShadow: `0 0 0 1.5px ${colors.text}` } : pressed && styles.pressed,
          ]}
        >
          {content}
        </Pressable>
      ) : (
        // A plain view, not a disabled button, which would mark the control inside it as disabled too.
        <View style={layout}>{content}</View>
      )}
    </View>
  );
}

/** A trailing chevron for rows that open another screen. */
export function Chevron() {
  const { colors } = useTheme();
  return <Ionicons name="chevron-forward" size={18} color={colors.text} />;
}

/** `onPage`: the field sits straight on the page background, not in a panel. */
export function Field(props: TextInputProps & { invalid?: boolean; onPage?: boolean }) {
  const { styles, colors } = useTheme();
  const { invalid, onPage, style, onFocus, onBlur, ...rest } = props;
  const [focused, setFocused] = useState(false);
  const ensureVisible = useEnsureVisible();
  return (
    <TextInput
      placeholderTextColor={colors.muted}
      {...rest}
      onFocus={(e) => {
        onFocus?.(e);
        setFocused(true);
        // Inside a KeyboardAwareScroll, bring this field above the keyboard.
        ensureVisible();
      }}
      onBlur={(e) => {
        onBlur?.(e);
        setFocused(false);
      }}
      style={[styles.field, onPage && styles.fieldOnPage, focused && styles.fieldFocused, invalid && styles.fieldInvalid, style]}
    />
  );
}

/** A search box straight on the page: a Field with a magnifying glass. */
export function SearchField({ style, ...props }: TextInputProps) {
  const { colors } = useTheme();
  return (
    <View style={{ justifyContent: 'center' }}>
      <Field onPage returnKeyType="search" {...props} style={[{ paddingLeft: 46 }, !props.value && { fontFamily: fonts.light }, style]} />
      <Ionicons name="search" size={18} color={colors.text} style={{ position: 'absolute', left: 20, pointerEvents: 'none' }} />
    </View>
  );
}

export function ErrorView({ message, onRetry }: { message: string; onRetry: () => void }) {
  const { styles } = useTheme();
  return (
    <View style={styles.centered}>
      <Text style={styles.errorText}>{message}</Text>
      <Button label="Try again" onPress={onRetry} />
    </View>
  );
}

export function EmptyText({ children }: { children: ReactNode }) {
  const { styles } = useTheme();
  return <Text style={styles.empty}>{children}</Text>;
}

/** `underField`: lined up with the text in the pill field above it. */
export function InlineError({ children, underField }: { children: ReactNode; underField?: boolean }) {
  const { styles } = useTheme();
  return <Text style={[styles.inlineError, underField && { paddingHorizontal: 18 }]}>{children}</Text>;
}

/** Pill toggle; the selected option is filled blue. */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  accessibilityLabel,
  stretch,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  accessibilityLabel?: string;
  /** Fill the width, options sharing it evenly. */
  stretch?: boolean;
}) {
  const { styles } = useTheme();
  return (
    <View style={[styles.segmented, stretch && { alignSelf: 'stretch' }]} accessibilityRole="radiogroup" accessibilityLabel={accessibilityLabel}>
      {options.map((o) => {
        const selected = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="radio"
            accessibilityState={{ checked: selected }}
            onPress={() => onChange(o.value)}
            hitSlop={{ top: 4, bottom: 4 }}
            style={[styles.segment, stretch && { flexGrow: 1, flexShrink: 1, minHeight: 40, alignItems: 'center', paddingHorizontal: 8 }, selected && styles.segmentSelected]}
          >
            <Text style={[styles.segmentText, stretch && { textAlign: 'center' }, selected && styles.segmentTextSelected]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** The screen's title (its h1) on tab root screens. */
export function PageHeader({ title, subtitle, right }: { title: string; subtitle?: string; right?: ReactNode }) {
  const { styles } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View style={{ paddingTop: insets.top + 16, paddingHorizontal: 18, paddingBottom: 4, flexDirection: 'row', alignItems: 'flex-end' }}>
      <View style={{ flex: 1 }}>
        <Text role="heading" aria-level={1} style={styles.pageTitle}>
          {title}
        </Text>
        {subtitle ? <Text style={styles.pageSubtitle}>{subtitle}</Text> : null}
      </View>
      {right}
    </View>
  );
}
