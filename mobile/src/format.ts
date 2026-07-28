import type { Indicator } from './indicators';

export type Direction = 'up' | 'down' | 'flat';

/** 0 으로 볼 만큼 작은 변동. 부동소수 오차를 흡수합니다. */
const EPSILON = 1e-9;

/** 천 단위 콤마. */
export function comma(text: string): string {
  const parts = text.split('.');
  parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return parts.join('.');
}

/**
 * Yahoo 는 국채 금리 심볼(^TNX 등)을 시기에 따라 4.25 또는 42.5 로 줍니다.
 * 금리가 20% 를 넘는 경우는 현실적으로 없으니 10 으로 나눠 정규화합니다.
 */
export function normalize(indicator: Indicator, value: number): number {
  if (indicator.type === 'rate' && value > 20) return value / 10;
  return value;
}

export function formatPrice(indicator: Indicator, price: number): string {
  if (indicator.type === 'rate') return `${price.toFixed(2)}%`;
  if (indicator.type === 'fx') return comma(price.toFixed(price >= 100 ? 1 : 4));
  return comma(price.toFixed(price >= 1000 ? 0 : 2));
}

/** 부호를 직접 붙여 +/− 글리프를 통일하고, 보합은 부호 없이 표기합니다. */
export function signed(value: number, text: string): string {
  if (Math.abs(value) < EPSILON) return text;
  return (value > 0 ? '+' : '−') + text;
}

/** 금리는 bp, 나머지는 절대값 + % 로 변동폭을 표기합니다. */
export function formatChange(indicator: Indicator, price: number, prev: number): string {
  const diff = price - prev;

  if (indicator.type === 'rate') {
    const bp = diff * 100;
    return `${signed(bp, Math.abs(bp).toFixed(1))}bp`;
  }

  if (!prev) return '–';

  const abs = Math.abs(diff);
  // 자리수는 변동폭이 아니라 지표의 가격 단위에 맞춥니다.
  // (유로/달러처럼 1 근처에서 움직이는 지표는 4자리라야 변동이 보입니다)
  const decimals = abs >= 1000 ? 0 : abs >= 10 ? 1 : price < 10 ? 4 : 2;
  const pct = (diff / prev) * 100;

  return `${signed(diff, comma(abs.toFixed(decimals)))} (${signed(pct, Math.abs(pct).toFixed(2))}%)`;
}

export function direction(price: number, prev: number): Direction {
  const diff = price - prev;
  if (Math.abs(diff) < EPSILON) return 'flat';
  return diff > 0 ? 'up' : 'down';
}

/** 한국 시간 기준 HH:MM. */
export function formatClockKst(timestamp: number): string {
  const kst = new Date(timestamp + 9 * 60 * 60 * 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(kst.getUTCHours())}:${pad(kst.getUTCMinutes())}`;
}
