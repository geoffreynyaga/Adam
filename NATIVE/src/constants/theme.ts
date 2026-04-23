export const Colors = {
  // Primary accent
  accent: '#F97316',
  accentLight: '#FED7AA',
  accentMuted: '#FFF7ED',

  // Surfaces
  white: '#FFFFFF',
  surface: '#FAFAF9',
  surfaceElevated: '#F5F4F2',
  surfaceSunken: '#F0EFED',

  // Borders
  border: '#E8E6E1',
  borderLight: '#F0EEE9',

  // Text
  textPrimary: '#1A1916',
  textSecondary: '#6B6860',
  textTertiary: '#9C9A94',
  textDisabled: '#C4C2BC',
  textInverse: '#FFFFFF',

  // Semantic
  success: '#16A34A',
  successLight: '#DCFCE7',
  warning: '#D97706',
  warningLight: '#FEF3C7',
  error: '#DC2626',
  errorLight: '#FEE2E2',
  info: '#2563EB',
  infoLight: '#DBEAFE',

  // Neutrals
  neutral50: '#FAFAFA',
  neutral100: '#F5F5F4',
  neutral200: '#E7E5E4',
  neutral300: '#D6D3D1',
  neutral400: '#A8A29E',
  neutral500: '#78716C',
  neutral600: '#57534E',
  neutral700: '#44403C',
  neutral800: '#292524',
  neutral900: '#1C1917',

  // Priority
  priorityHigh: '#DC2626',
  priorityMedium: '#F97316',
  priorityLow: '#16A34A',

  // Category colors
  cat1: '#F97316',
  cat2: '#2563EB',
  cat3: '#16A34A',
  cat4: '#D97706',
  cat5: '#DC2626',
  cat6: '#7C3AED',
};

export const Typography = {
  // Font families
  regular: 'Inter-Regular',
  medium: 'Inter-Medium',
  semiBold: 'Inter-SemiBold',
  bold: 'Inter-Bold',

  // Display
  display2: {
    fontFamily: 'Inter-Bold',
    fontSize: 40,
    lineHeight: 48,
    letterSpacing: -1.5,
  },
  display1: {
    fontFamily: 'Inter-Bold',
    fontSize: 32,
    lineHeight: 38,
    letterSpacing: -1,
  },

  // Headings
  h1: {
    fontFamily: 'Inter-Bold',
    fontSize: 26,
    lineHeight: 32,
    letterSpacing: -0.5,
  },
  h2: {
    fontFamily: 'Inter-SemiBold',
    fontSize: 22,
    lineHeight: 28,
    letterSpacing: -0.3,
  },
  h3: {
    fontFamily: 'Inter-SemiBold',
    fontSize: 18,
    lineHeight: 24,
    letterSpacing: -0.2,
  },
  h4: {
    fontFamily: 'Inter-Medium',
    fontSize: 16,
    lineHeight: 22,
    letterSpacing: -0.1,
  },

  // Body
  bodyLarge: {
    fontFamily: 'Inter-Regular',
    fontSize: 17,
    lineHeight: 26,
    letterSpacing: 0,
  },
  body: {
    fontFamily: 'Inter-Regular',
    fontSize: 15,
    lineHeight: 23,
    letterSpacing: 0,
  },
  bodyMedium: {
    fontFamily: 'Inter-Medium',
    fontSize: 15,
    lineHeight: 23,
    letterSpacing: 0,
  },
  bodySmall: {
    fontFamily: 'Inter-Regular',
    fontSize: 13,
    lineHeight: 20,
    letterSpacing: 0,
  },
  bodySmallMedium: {
    fontFamily: 'Inter-Medium',
    fontSize: 13,
    lineHeight: 20,
    letterSpacing: 0,
  },

  // Labels
  label: {
    fontFamily: 'Inter-Medium',
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: 0.3,
  },
  labelSmall: {
    fontFamily: 'Inter-Medium',
    fontSize: 11,
    lineHeight: 14,
    letterSpacing: 0.4,
  },
  labelCaps: {
    fontFamily: 'Inter-SemiBold',
    fontSize: 11,
    lineHeight: 14,
    letterSpacing: 1.2,
    textTransform: 'uppercase' as const,
  },

  // Numbers / Mono
  numericLarge: {
    fontFamily: 'Inter-Bold',
    fontSize: 36,
    lineHeight: 42,
    letterSpacing: -1,
  },
  numericMedium: {
    fontFamily: 'Inter-SemiBold',
    fontSize: 24,
    lineHeight: 30,
    letterSpacing: -0.5,
  },
  numericSmall: {
    fontFamily: 'Inter-Medium',
    fontSize: 17,
    lineHeight: 22,
    letterSpacing: -0.2,
  },
};

export const Spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
  section: 40,
  screen: 20,
};

export const Radius = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  full: 999,
};

export const Shadows = {
  none: {},
  sm: {
    shadowColor: '#1A1916',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 1,
  },
  md: {
    shadowColor: '#1A1916',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2,
  },
  lg: {
    shadowColor: '#1A1916',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 16,
    elevation: 4,
  },
  accent: {
    shadowColor: '#F97316',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 12,
    elevation: 4,
  },
};
