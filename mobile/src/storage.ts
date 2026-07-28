import AsyncStorage from '@react-native-async-storage/async-storage';

import type { Quote } from './api';
import type { ColorConvention } from './theme';

const CACHE_KEY = 'macro.cache.v1';
const CONVENTION_KEY = 'macro.colors';

export interface CachedQuotes {
  at: number;
  data: Record<string, Quote>;
}

/** 저장·복원 실패는 앱 동작을 막지 않습니다. 캐시는 어디까지나 보조 수단입니다. */
export async function loadCache(): Promise<CachedQuotes | null> {
  try {
    const raw = await AsyncStorage.getItem(CACHE_KEY);
    return raw ? (JSON.parse(raw) as CachedQuotes) : null;
  } catch {
    return null;
  }
}

export async function saveCache(cache: CachedQuotes): Promise<void> {
  try {
    await AsyncStorage.setItem(CACHE_KEY, JSON.stringify(cache));
  } catch {
    // 저장 실패는 무시 — 다음 갱신 때 다시 시도합니다.
  }
}

export async function loadConvention(): Promise<ColorConvention> {
  try {
    const raw = await AsyncStorage.getItem(CONVENTION_KEY);
    return raw === 'intl' ? 'intl' : 'kr';
  } catch {
    return 'kr';
  }
}

export async function saveConvention(convention: ColorConvention): Promise<void> {
  try {
    await AsyncStorage.setItem(CONVENTION_KEY, convention);
  } catch {
    // 무시
  }
}
