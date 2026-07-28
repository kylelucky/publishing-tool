export const colors = {
  bg: '#0a0c11',
  card: '#141821',
  cardLine: '#232937',
  cardPressed: '#1c2130',
  text: '#f2f4f8',
  muted: '#8b93a7',
  dim: '#5c6479',
  open: '#22c55e',
  bannerBg: '#2a1d1d',
  bannerLine: '#4a2a2a',
  bannerText: '#ffb4b4',
};

/** 국내 관행: 상승 빨강 / 하락 파랑. 국제 관행: 상승 초록 / 하락 빨강. */
export const changeColors = {
  kr: { up: '#ff4d4f', down: '#3b82f6', flat: '#8b93a7' },
  intl: { up: '#22c55e', down: '#ff4d4f', flat: '#8b93a7' },
};

export type ColorConvention = keyof typeof changeColors;
