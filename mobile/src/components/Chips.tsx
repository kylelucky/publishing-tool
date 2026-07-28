import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { MarketStatus } from '../market';
import { colors } from '../theme';

export function MarketChip({ status }: { status: MarketStatus }) {
  return (
    <View style={styles.chip}>
      <View style={[styles.dot, status.open && styles.dotOpen]} />
      <Text style={styles.chipText}>{status.label}</Text>
    </View>
  );
}

export function ActionChip({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      hitSlop={6}
      style={({ pressed }) => [styles.chip, pressed && styles.chipPressed]}
    >
      <Text style={styles.chipText}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: colors.card,
    borderColor: colors.cardLine,
    borderWidth: StyleSheet.hairlineWidth * 2,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  chipPressed: {
    backgroundColor: colors.cardPressed,
    borderColor: '#2f3648',
  },
  chipText: {
    fontSize: 11,
    color: colors.muted,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.dim,
  },
  dotOpen: {
    backgroundColor: colors.open,
  },
});
