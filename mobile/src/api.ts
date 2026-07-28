import { normalize } from './format';
import type { Indicator } from './indicators';

/**
 * Yahoo Finance 공개 chart API. 키가 필요 없습니다.
 *
 * 앱은 네이티브 fetch 를 쓰므로 웹과 달리 CORS 제약이 없습니다.
 * 다만 한쪽 호스트가 간헐적으로 막히는 일이 있어 query1 → query2 순으로 시도합니다.
 */
const HOSTS = ['https://query1.finance.yahoo.com', 'https://query2.finance.yahoo.com'];

const TIMEOUT_MS = 12000;

export interface Quote {
  price: number;
  prev: number;
  /** 당일 5분봉 종가. 미니 차트용이며 없을 수도 있습니다. */
  series: number[];
}

function firstNumber(candidates: unknown[]): number | null {
  for (const candidate of candidates) {
    if (typeof candidate === 'number' && isFinite(candidate)) return candidate;
  }
  return null;
}

async function fetchJson(url: string): Promise<any> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json', 'User-Agent': 'Mozilla/5.0' },
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
}

function parseChart(json: any, indicator: Indicator): Quote {
  const result = json?.chart?.result?.[0];
  if (!result?.meta) throw new Error('응답 형식이 예상과 다릅니다');

  const meta = result.meta;
  const price = firstNumber([meta.regularMarketPrice, meta.previousClose]);
  const prev = firstNumber([meta.chartPreviousClose, meta.previousClose, price]);
  if (price === null || prev === null) throw new Error('가격 정보가 없습니다');

  const rawCloses: unknown[] = result.indicators?.quote?.[0]?.close ?? [];
  const series: number[] = [];
  for (const close of rawCloses) {
    if (typeof close === 'number' && isFinite(close)) series.push(close);
  }

  return {
    price: normalize(indicator, price),
    prev: normalize(indicator, prev),
    series,
  };
}

/** 호스트를 순서대로 시도하고, 모두 실패하면 마지막 오류를 던집니다. */
export async function fetchQuote(indicator: Indicator): Promise<Quote> {
  const path = `/v8/finance/chart/${encodeURIComponent(indicator.symbol)}?range=1d&interval=5m`;
  let lastError: unknown = new Error('요청을 시도하지 못했습니다');

  for (const host of HOSTS) {
    try {
      return parseChart(await fetchJson(host + path), indicator);
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError;
}
