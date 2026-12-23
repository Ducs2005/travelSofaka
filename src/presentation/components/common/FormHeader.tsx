import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { palette, radii, spacing, typography } from '@/core/theme';

interface Props {
  title: string;
  onBack: () => void;
  backLabel?: string;
  detail?: string;
}

export function FormHeader({ title, onBack, backLabel = 'Quay lại', detail }: Props) {
  return (
    <View style={s.header}>
      <TouchableOpacity accessibilityRole="button" accessibilityLabel={backLabel} onPress={onBack} style={s.back}>
        <Text style={s.link}>← {backLabel}</Text>
      </TouchableOpacity>
      <View style={s.heading}>
        <Text accessibilityRole="header" style={s.title}>{title}</Text>
        {detail && <Text style={s.detail}>{detail}</Text>}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  header: {
    flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: spacing.base,
    backgroundColor: palette.common.white, borderRadius: radii.lg,
    paddingHorizontal: spacing.base, paddingVertical: spacing.xs,
  },
  back: { minHeight: 48, justifyContent: 'center' },
  link: { color: palette.teal[700], fontSize: typography.fontSizes.base, fontWeight: '700' },
  heading: { flexGrow: 1, flexBasis: 150 },
  title: { color: palette.slate[900], fontSize: typography.fontSizes.lg, fontWeight: '800' },
  detail: { color: palette.slate[600], fontSize: typography.fontSizes.sm },
});
