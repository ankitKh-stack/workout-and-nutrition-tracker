import { useRef, useState, type ComponentRef } from 'react';
import { Pressable, Text, TextInput, View, type TextInputProps } from 'react-native';

import { useEnsureVisible } from '@/components/KeyboardAwareScroll';
import { fonts } from '@/theme/palette';
import { useTheme } from '@/theme/settings';

const NUMBER = { fontFamily: fonts.medium, fontSize: 25, lineHeight: 32 } as const;
const SMALL_NUMBER = { fontFamily: fonts.medium, fontSize: 20, lineHeight: 26 } as const;

type Props = TextInputProps & {
  value: string;
  /** Small text after the number: "reps" or the weight unit. */
  suffix: string;
  /** Colour of the suffix, readable on the capsule's own colour. */
  suffixColor: string;
  invalid?: boolean;
  /** In the smaller capsule of an intensifier. */
  small?: boolean;
};

/**
 * A number typed straight into a capsule, with its unit right after it. The
 * whole area focuses the input. A line under the number marks focus, or an
 * invalid value.
 */
export function CapsuleInput({ value, suffix, suffixColor, invalid, small, onFocus, onBlur, ...rest }: Props) {
  const { styles, colors } = useTheme();
  const [focused, setFocused] = useState(false);
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const ensureVisible = useEnsureVisible();
  const number = small ? SMALL_NUMBER : NUMBER;
  const line = invalid ? colors.negative : focused ? colors.primary : 'transparent';
  return (
    <Pressable
      accessible={false}
      tabIndex={-1}
      onPress={() => input.current?.focus()}
      // With large text the unit goes under the number.
      style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 3, minHeight: 50, paddingVertical: small ? 12 : 9 }}
    >
      <View style={{ maxWidth: '100%' }}>
        {/* Gives the input the width of its text, so the unit follows the number. */}
        <Text aria-hidden accessible={false} numberOfLines={1} style={[number, styles.number, { opacity: 0 }]}>
          {value || '–'}
        </Text>
        <TextInput
          ref={input}
          {...rest}
          value={value}
          placeholder="–"
          placeholderTextColor={colors.text}
          onFocus={(e) => {
            onFocus?.(e);
            setFocused(true);
            // Inside a KeyboardAwareScroll, bring this input above the keyboard.
            ensureVisible();
          }}
          onBlur={(e) => {
            onBlur?.(e);
            setFocused(false);
          }}
          style={[
            { fontFamily: number.fontFamily, fontSize: number.fontSize, color: colors.text },
            styles.number,
            {
              position: 'absolute',
              top: 0,
              bottom: 0,
              left: 0,
              // Room for the cursor and the next digit, before the hidden text grows.
              right: -24,
              padding: 0,
              includeFontPadding: false,
              textAlignVertical: 'center',
              outlineStyle: 'solid',
              outlineWidth: 0,
            },
          ]}
        />
        <View style={{ position: 'absolute', left: 0, right: 0, bottom: -2, height: 2, borderRadius: 1, backgroundColor: line, pointerEvents: 'none' }} />
      </View>
      <Text aria-hidden accessible={false} style={[styles.small, { color: suffixColor }]}>
        {suffix}
      </Text>
    </Pressable>
  );
}
