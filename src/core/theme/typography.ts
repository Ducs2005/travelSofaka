import { Platform } from 'react-native';

export const fontFamilies = {
  regular: Platform.select({
    ios: 'System',
    android: 'sans-serif',
    default: 'sans-serif',
  }),
  medium: Platform.select({
    ios: 'System',
    android: 'sans-serif-medium',
    default: 'sans-serif-medium',
  }),
  semibold: Platform.select({
    ios: 'System',
    android: 'sans-serif-medium',
    default: 'sans-serif',
  }),
  bold: Platform.select({
    ios: 'System',
    android: 'sans-serif',
    default: 'sans-serif',
  }),
  extrabold: Platform.select({
    ios: 'System',
    android: 'sans-serif',
    default: 'sans-serif',
  }),
};

export const typography = {
  fontSizes: {
    '2xs': 12,
    xs: 12,
    sm: 13,
    base: 14,
    md: 15,
    lg: 18,
    xl: 20,
    '2xl': 24,
    '3xl': 28,
  },
  lineHeights: {
    '2xs': 16,
    xs: 16,
    sm: 18,
    base: 20,
    md: 24,
    lg: 26,
    xl: 28,
    '2xl': 32,
    '3xl': 38,
  },
  fontWeights: {
    regular: '400' as const,
    medium: '500' as const,
    semibold: '600' as const,
    bold: '700' as const,
    extrabold: '800' as const,
  },
};
