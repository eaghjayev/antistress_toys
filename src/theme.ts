export const ink = '#1E2233';
export const muted = '#4A5366';

export const font = {
  bold: 'Nunito_700Bold',
  heavy: 'Nunito_800ExtraBold',
  black: 'Nunito_900Black'
} as const;

/** Background and accent per screen, matching the web version. */
export const screens = {
  home: { bg: '#F6F4EF', note: muted },
  pop: { bg: '#FFF4F7', note: '#8A5A6B', accent: '#D84F82' },
  spin: { bg: '#EEF3FF', note: '#4F5B7A', accent: '#3F6FE0' },
  spinDark: { bg: '#0E1424', note: '#C9D6FF', accent: '#3F6FE0' },
  wrap: { bg: '#EAF7F2', note: '#2F5F52', accent: '#1F9C7F' },
  board: { bg: '#FFF6EA', note: '#7A5A33', accent: '#E08A2E' },
  breathe: { bg: '#F1EDFF', note: '#5E5488', accent: '#6B4FD8' },
  squishy: { bg: '#FFF1EC', note: '#8A4B36', accent: '#E0603A' },
  shred: { bg: '#EEF0F5', note: muted, accent: ink },
  boss: { bg: '#E9EEF5', note: muted, accent: '#E0603A' }
} as const;

export const shadow = {
  shadowColor: '#1E2233',
  shadowOpacity: 0.08,
  shadowRadius: 3,
  shadowOffset: { width: 0, height: 1 },
  elevation: 2
} as const;
