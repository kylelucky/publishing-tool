import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import type { Quote } from '../api';
import { direction, formatChange, formatPrice } from '../format';
import type { Indicator } from '../indicators';
import { changeColors, colors, type ColorConvention } from '../theme';
import { Sparkline } from './Sparkline';

const SPARK_WIDTH = 96;
const SPARK_HEIGHT = 34;

interface Props {
  indicator: Indicator;
  quote?: Quote;
  /** 이번 갱신에서 못 받아와 이전 값을 보여주는 중 */
  stale?: boolean;
  convention: ColorConvention;
}

export function IndicatorCard({ indicator, quote, stale, convention }: Props) {
  if (!quote) {
    return (
      <View style={styles.slot}>
        <View style={styles.card}>
          <Text style={styles.label} numberOfLines={1}>
            {indicator.label}
          </Text>
          <Text style={styles.failedPrice}>–</Text>
          <Text style={styles.failedNote}>불러오기 실패</Text>
        </View>
      </View>
    );
  }

  const dir = direction(quote.price, quote.prev);
  const tint = changeColors[convention][dir];

  return (
    <View style={styles.slot}>
      <View style={[styles.card, stale && styles.stale]}>
        <View style={styles.sparkSlot} pointerEvents="none">
          <Sparkline
            series={quote.series}
            color={tint}
            width={SPARK_WIDTH}
            height={SPARK_HEIGHT}
          />
        </View>

        <Text style={styles.label} numberOfLines={1}>
          {indicator.label}
        </Text>
        <Text style={styles.price} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
          {formatPrice(indicator, quote.price)}
        </Text>
        <Text style={[styles.change, { color: tint }]} numberOfLines={1}>
          {formatChange(indicator, quote.price, quote.prev)}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  // 2단 고정. gap 대신 슬롯 패딩으로 간격을 만들어야
  // 항목이 홀수인 그룹에서도 마지막 카드가 절반 폭을 유지합니다.
  slot: {
    width: '50%',
    padding: 4,
  },
  card: {
    backgroundColor: colors.card,
    borderColor: colors.cardLine,
    borderWidth: StyleSheet.hairlineWidth * 2,
    borderRadius: 14,
    paddingHorizontal: 11,
    paddingTop: 10,
    paddingBottom: 9,
    minHeight: 78,
    overflow: 'hidden',
  },
  stale: { opacity: 0.55 },
  sparkSlot: {
    position: 'absolute',
    right: 0,
    bottom: 0,
  },
  label: {
    fontSize: 11,
    color: colors.muted,
    marginBottom: 3,
  },
  price: {
    fontSize: 17,
    fontWeight: '600',
    color: colors.text,
    letterSpacing: -0.4,
  },
  change: {
    fontSize: 11.5,
    fontWeight: '500',
    marginTop: 2,
  },
  failedPrice: {
    fontSize: 14,
    fontWeight: '500',
    color: colors.dim,
  },
  failedNote: {
    fontSize: 11.5,
    color: colors.dim,
    marginTop: 2,
  },
});
