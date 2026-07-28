import * as Haptics from 'expo-haptics';
import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

import { fetchQuote, type Quote } from './src/api';
import { ActionChip, MarketChip } from './src/components/Chips';
import { IndicatorCard } from './src/components/IndicatorCard';
import { formatClockKst } from './src/format';
import { ALL_INDICATORS, GROUPS } from './src/indicators';
import { marketStatuses, type MarketStatus } from './src/market';
import { loadCache, loadConvention, saveCache, saveConvention } from './src/storage';
import { colors, type ColorConvention } from './src/theme';

/** 포그라운드에 있을 때 자동 갱신 간격 */
const REFRESH_INTERVAL_MS = 60 * 1000;
/** 개장 표시 갱신 간격 */
const CLOCK_INTERVAL_MS = 30 * 1000;

type QuoteMap = Record<string, Quote>;

export default function App() {
  const [quotes, setQuotes] = useState<QuoteMap>({});
  const [staleSymbols, setStaleSymbols] = useState<Record<string, boolean>>({});
  const [updatedAt, setUpdatedAt] = useState<number | null>(null);
  const [fromCache, setFromCache] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [convention, setConvention] = useState<ColorConvention>('kr');
  const [markets, setMarkets] = useState<MarketStatus[]>(() => marketStatuses());

  // 동시에 두 번 갱신되는 것을 막습니다. state 는 반영이 늦어 ref 를 씁니다.
  const inFlight = useRef(false);
  // 갱신 실패 시 직전 값을 되살리기 위해 최신 스냅샷을 들고 있습니다.
  const latestQuotes = useRef<QuoteMap>({});

  const refresh = useCallback(async (options?: { userInitiated?: boolean }) => {
    if (inFlight.current) return;
    inFlight.current = true;
    if (options?.userInitiated) setRefreshing(true);

    try {
      const results = await Promise.allSettled(
        ALL_INDICATORS.map((indicator) => fetchQuote(indicator))
      );

      const nextQuotes: QuoteMap = { ...latestQuotes.current };
      const nextStale: Record<string, boolean> = {};
      let failures = 0;

      results.forEach((result, index) => {
        const symbol = ALL_INDICATORS[index].symbol;
        if (result.status === 'fulfilled') {
          nextQuotes[symbol] = result.value;
        } else {
          failures += 1;
          // 값이 있으면 흐리게라도 남겨둡니다.
          if (nextQuotes[symbol]) nextStale[symbol] = true;
        }
      });

      latestQuotes.current = nextQuotes;
      setQuotes(nextQuotes);
      setStaleSymbols(nextStale);

      if (failures < ALL_INDICATORS.length) {
        const at = Date.now();
        setUpdatedAt(at);
        setFromCache(false);
        void saveCache({ at, data: nextQuotes });
      }

      if (failures === ALL_INDICATORS.length) {
        setNotice('데이터를 불러오지 못했습니다. 네트워크를 확인해 주세요.');
      } else if (failures > 0) {
        setNotice(`${failures}개 지표를 불러오지 못해 마지막 값을 표시합니다.`);
      } else {
        setNotice(null);
      }

      if (options?.userInitiated) {
        void Haptics.notificationAsync(
          failures === ALL_INDICATORS.length
            ? Haptics.NotificationFeedbackType.Error
            : Haptics.NotificationFeedbackType.Success
        );
      }
    } finally {
      inFlight.current = false;
      setRefreshing(false);
    }
  }, []);

  // 첫 진입: 저장된 값을 먼저 그려주고 곧바로 갱신합니다.
  useEffect(() => {
    let cancelled = false;

    void (async () => {
      const [cache, savedConvention] = await Promise.all([loadCache(), loadConvention()]);
      if (cancelled) return;

      setConvention(savedConvention);
      if (cache?.data) {
        latestQuotes.current = cache.data;
        setQuotes(cache.data);
        setUpdatedAt(cache.at);
        setFromCache(true);
      }
      void refresh();
    })();

    return () => {
      cancelled = true;
    };
  }, [refresh]);

  // 포그라운드에서만 주기 갱신. 백그라운드로 내려가면 타이머를 걷습니다.
  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | null = null;

    const start = () => {
      if (timer === null) timer = setInterval(() => void refresh(), REFRESH_INTERVAL_MS);
    };
    const stop = () => {
      if (timer !== null) {
        clearInterval(timer);
        timer = null;
      }
    };

    start();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        void refresh();
        start();
      } else {
        stop();
      }
    });

    return () => {
      stop();
      subscription.remove();
    };
  }, [refresh]);

  useEffect(() => {
    const timer = setInterval(() => setMarkets(marketStatuses()), CLOCK_INTERVAL_MS);
    return () => clearInterval(timer);
  }, []);

  const toggleConvention = useCallback(() => {
    setConvention((current) => {
      const next: ColorConvention = current === 'kr' ? 'intl' : 'kr';
      void saveConvention(next);
      void Haptics.selectionAsync();
      return next;
    });
  }, []);

  const timeLabel =
    updatedAt === null
      ? '불러오는 중…'
      : fromCache
        ? `저장된 값 · ${formatClockKst(updatedAt)}`
        : `${formatClockKst(updatedAt)} 기준`;

  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
        <ScrollView
          contentContainerStyle={styles.content}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => void refresh({ userInitiated: true })}
              tintColor={colors.muted}
            />
          }
        >
          <View style={styles.header}>
            <Text style={styles.title}>매크로 지표</Text>
            <Text style={styles.time}>{timeLabel}</Text>
          </View>

          <View style={styles.chipRow}>
            {markets.map((status) => (
              <MarketChip key={status.code} status={status} />
            ))}
            <ActionChip label="색상 전환" onPress={toggleConvention} />
          </View>

          {notice !== null && (
            <View style={styles.banner}>
              <Text style={styles.bannerText}>{notice}</Text>
            </View>
          )}

          {GROUPS.map((group) => (
            <View key={group.title} style={styles.section}>
              <Text style={styles.sectionTitle}>{group.title}</Text>
              <View style={styles.grid}>
                {group.items.map((indicator) => (
                  <IndicatorCard
                    key={indicator.symbol}
                    indicator={indicator}
                    quote={quotes[indicator.symbol]}
                    stale={staleSymbols[indicator.symbol]}
                    convention={convention}
                  />
                ))}
              </View>
            </View>
          ))}

          <Text style={styles.footer}>
            데이터: Yahoo Finance · 15~20분 지연될 수 있습니다{'\n'}
            지표는 참고용이며 투자 판단의 책임은 본인에게 있습니다
          </Text>
        </ScrollView>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  content: {
    paddingHorizontal: 14,
    paddingTop: 8,
    paddingBottom: 36,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
  },
  title: {
    fontSize: 22,
    fontWeight: '700',
    color: colors.text,
    letterSpacing: -0.3,
  },
  time: {
    fontSize: 11,
    color: colors.dim,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 10,
    marginBottom: 16,
  },
  banner: {
    backgroundColor: colors.bannerBg,
    borderColor: colors.bannerLine,
    borderWidth: StyleSheet.hairlineWidth * 2,
    borderRadius: 10,
    paddingHorizontal: 11,
    paddingVertical: 9,
    marginBottom: 14,
  },
  bannerText: {
    fontSize: 11.5,
    lineHeight: 17,
    color: colors.bannerText,
  },
  section: {
    marginBottom: 18,
  },
  sectionTitle: {
    fontSize: 11,
    fontWeight: '600',
    color: colors.dim,
    letterSpacing: 0.6,
    marginBottom: 8,
    marginLeft: 2,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    // 슬롯 패딩(4)을 상쇄해 카드가 섹션 가장자리에 맞도록 합니다.
    marginHorizontal: -4,
  },
  footer: {
    marginTop: 4,
    fontSize: 11,
    lineHeight: 19,
    color: colors.dim,
    textAlign: 'center',
  },
});
