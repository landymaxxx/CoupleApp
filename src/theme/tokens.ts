/**
 * Design tokens dùng chung cho toàn app.
 *
 * Thay cho việc hard-code màu / kích thước rải rác trong từng file.
 */

export const colors = {
  brand: '#FF4B4B',
  brandDark: '#D93A3A',
  brandSoft: '#FFEDED',
  accent: '#5B8DEF',
  accentSoft: '#EEF4FF',
  success: '#22A06B',
  successSoft: '#E7F7F0',
  warning: '#C77700',
  warningSoft: '#FFF4E0',
  danger: '#E5484D',
  dangerSoft: '#FFECEC',

  text: '#101828',
  textMuted: '#667085',
  textFaint: '#98A2B3',
  textInverse: '#FFFFFF',

  bg: '#F7F8FA',
  surface: '#FFFFFF',
  surfaceAlt: '#F2F4F7',
  border: '#E4E7EC',
  borderStrong: '#D0D5DD',

  overlay: 'rgba(16, 24, 40, 0.55)',
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const;

export const radius = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  pill: 999,
} as const;

export const fontSize = {
  xs: 11,
  sm: 12,
  md: 13,
  base: 15,
  lg: 17,
  xl: 20,
  xxl: 26,
} as const;

export const shadows = {
  card: {
    shadowColor: '#101828',
    shadowOpacity: 0.06,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 },
    elevation: 2,
  },
  lifted: {
    shadowColor: '#101828',
    shadowOpacity: 0.14,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 6,
  },
} as const;
