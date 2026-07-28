/**
 * 매크로 지표 정의.
 *
 * type 이 표시 형식(소수 자리·단위·변동 표기)을 결정합니다.
 *   index     지수     · 변동 %
 *   rate      금리     · % 표기, 변동 bp
 *   fx        환율     · 통화별 자리수, 변동 %
 *   commodity 원자재   · 변동 %
 *   vol       변동성   · 변동 %
 */
export type IndicatorType = 'index' | 'rate' | 'fx' | 'commodity' | 'vol';

export interface Indicator {
  /** Yahoo Finance 티커 */
  symbol: string;
  label: string;
  type: IndicatorType;
}

export interface IndicatorGroup {
  title: string;
  items: Indicator[];
}

export const GROUPS: IndicatorGroup[] = [
  {
    title: '지수',
    items: [
      { symbol: '^GSPC', label: 'S&P 500', type: 'index' },
      { symbol: '^IXIC', label: '나스닥', type: 'index' },
      { symbol: '^DJI', label: '다우', type: 'index' },
      { symbol: '^KS11', label: '코스피', type: 'index' },
      { symbol: '^KQ11', label: '코스닥', type: 'index' },
      { symbol: '^N225', label: '니케이', type: 'index' },
    ],
  },
  {
    title: '선물 · 변동성',
    items: [
      { symbol: 'ES=F', label: 'S&P 선물', type: 'index' },
      { symbol: 'NQ=F', label: '나스닥 선물', type: 'index' },
      { symbol: '^VIX', label: 'VIX', type: 'vol' },
    ],
  },
  {
    title: '금리',
    items: [
      { symbol: '^IRX', label: '미 13주', type: 'rate' },
      { symbol: '^FVX', label: '미 5년', type: 'rate' },
      { symbol: '^TNX', label: '미 10년', type: 'rate' },
      { symbol: '^TYX', label: '미 30년', type: 'rate' },
    ],
  },
  {
    title: '환율',
    items: [
      { symbol: 'DX-Y.NYB', label: '달러인덱스', type: 'fx' },
      { symbol: 'KRW=X', label: '원/달러', type: 'fx' },
      { symbol: 'JPY=X', label: '엔/달러', type: 'fx' },
      { symbol: 'EURUSD=X', label: '유로/달러', type: 'fx' },
    ],
  },
  {
    title: '원자재 · 기타',
    items: [
      { symbol: 'GC=F', label: '금', type: 'commodity' },
      { symbol: 'CL=F', label: 'WTI', type: 'commodity' },
      { symbol: 'HG=F', label: '구리', type: 'commodity' },
      { symbol: 'BTC-USD', label: '비트코인', type: 'commodity' },
    ],
  },
];

export const ALL_INDICATORS: Indicator[] = GROUPS.reduce<Indicator[]>(
  (acc, group) => acc.concat(group.items),
  []
);
