import { StyleSheet } from 'react-native';

import { fonts, type Palette } from '@/theme/palette';

// Type scale: 12 / 14 / 16 / 20 / 25 / 29, with 11, 13, 15, 19 and 34 where the mockups use them. Weights 300, 400, 500 and 600 only.
// Numbers ask for tabular figures so digits line up and do not jitter as they update.
const tabular = { fontVariant: ['tabular-nums' as const] };

/**
 * Shared styles, rebuilt from the active palette. Panels are lighter than the
 * background, with one soft shadow in the light theme only; radius is 30 on
 * panels, 24 on fields and full pills on controls.
 */
export function makeStyles(c: Palette) {
  return StyleSheet.create({
    screen: { flex: 1, backgroundColor: c.background },
    content: { paddingVertical: 16, paddingHorizontal: 18, gap: 12 },
    centered: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 12, backgroundColor: c.background },

    pageTitle: { fontFamily: fonts.semibold, fontSize: 29, lineHeight: 38, letterSpacing: -0.8, color: c.text },
    pageSubtitle: { fontFamily: fonts.light, fontSize: 14, lineHeight: 20, color: c.muted },
    /** A heading straight on the page, above a panel. */
    sectionTitle: { fontFamily: fonts.medium, fontSize: 16, lineHeight: 22, color: c.text, marginTop: 8, marginHorizontal: 4 },
    title: { fontFamily: fonts.semibold, fontSize: 20, lineHeight: 26, color: c.text },
    /** The big line of a panel or a screen: a Day in progress, its volume, the variation being logged. */
    panelTitle: { fontFamily: fonts.semibold, fontSize: 25, lineHeight: 32, letterSpacing: -0.6, color: c.text },
    body: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20, color: c.text },
    bodyStrong: { fontFamily: fonts.medium, fontSize: 14, lineHeight: 20, color: c.text },
    muted: { fontFamily: fonts.light, fontSize: 14, lineHeight: 20, color: c.muted },
    small: { fontFamily: fonts.light, fontSize: 12, lineHeight: 16, color: c.muted },
    label: { fontFamily: fonts.light, fontSize: 12, lineHeight: 16, color: c.muted },
    number: { ...tabular },

    card: { backgroundColor: c.surface, borderRadius: 30, paddingVertical: 18, paddingHorizontal: 20, gap: 10, boxShadow: c.shadow },

    button: {
      minHeight: 50,
      paddingVertical: 13,
      paddingHorizontal: 20,
      borderRadius: 999,
      backgroundColor: c.secondary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    buttonCompact: { minHeight: 36, paddingVertical: 7, paddingHorizontal: 14 },
    /** A button that is only an icon. */
    buttonIconOnly: { minHeight: 44, paddingVertical: 0, backgroundColor: c.raised },
    buttonPrimary: { backgroundColor: c.primary },
    buttonDanger: { backgroundColor: 'transparent', borderWidth: 1, borderColor: c.negative },
    buttonLink: { backgroundColor: 'transparent', paddingHorizontal: 6, minHeight: 36 },
    buttonDisabled: { opacity: 0.4 },
    buttonText: { fontFamily: fonts.medium, fontSize: 16, color: c.text },
    buttonTextPrimary: { color: c.onPrimary },
    buttonTextLink: { color: c.action },
    buttonTextDanger: { color: c.negative },
    pressed: { opacity: 0.65 },

    row: {
      flexDirection: 'row',
      alignItems: 'center',
      minHeight: 64,
      paddingVertical: 12,
      paddingHorizontal: 20,
      borderRadius: 30,
      backgroundColor: c.surface,
      boxShadow: c.shadow,
      gap: 12,
    },
    rowText: { flex: 1, gap: 2 },
    rowTitle: { fontFamily: fonts.medium, fontSize: 16, lineHeight: 22, color: c.text },
    rowSubtitle: { fontFamily: fonts.light, fontSize: 13, lineHeight: 18, color: c.muted },

    field: {
      minHeight: 48,
      borderRadius: 24,
      paddingVertical: 10,
      paddingHorizontal: 18,
      fontFamily: fonts.medium,
      fontSize: 16,
      color: c.text,
      backgroundColor: c.raised,
      borderWidth: 2,
      borderColor: 'transparent',
      // The blue border shows focus; without this browsers draw their own ring over it.
      outlineStyle: 'solid',
      outlineWidth: 0,
      ...tabular,
    },
    fieldFocused: { borderColor: c.primary },
    /** A field straight on the page, where `raised` would not show. */
    fieldOnPage: { backgroundColor: c.surface },
    fieldInvalid: { borderColor: c.negative },

    errorText: { fontFamily: fonts.regular, fontSize: 15, color: c.text, textAlign: 'center' },
    empty: { fontFamily: fonts.light, fontSize: 14, lineHeight: 20, color: c.muted, paddingVertical: 8 },
    inlineError: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: c.negative },
    buttonRow: { flexDirection: 'row', gap: 10 },

    segmented: { flexDirection: 'row', backgroundColor: c.raised, borderRadius: 999, padding: 4, alignSelf: 'flex-start' },
    segment: { minHeight: 36, justifyContent: 'center', paddingHorizontal: 18, borderRadius: 999 },
    segmentSelected: { backgroundColor: c.primary },
    segmentText: { fontFamily: fonts.regular, fontSize: 14, color: c.text },
    segmentTextSelected: { color: c.onPrimary, fontFamily: fonts.medium },
  });
}
