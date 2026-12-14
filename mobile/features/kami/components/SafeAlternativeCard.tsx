import React from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { Theme } from '@/constants/theme'
import { SafeAlternative } from '../types'

interface Props {
  alternative: SafeAlternative
  onSelect: (mint: string) => void
}

export function SafeAlternativeCard({ alternative, onSelect }: Props) {
  return (
    <Pressable onPress={() => onSelect(alternative.mint)} style={styles.card}>
      <View style={styles.headerRow}>
        <Text style={styles.kicker}>VERIFIED SAFE ALTERNATIVE (LIVE)</Text>
        <View style={styles.scorePill}>
          <Text style={styles.scoreText}>{alternative.score}/100</Text>
        </View>
      </View>
      <Text style={styles.title}>
        {alternative.name} ({alternative.symbol})
      </Text>
      <Text style={styles.reason}>
        {alternative.reason}
        {alternative.netOutUsd != null ? ` · Net exit: $${alternative.netOutUsd.toFixed(2)}` : ''}
      </Text>
      <Text style={styles.cta}>Tap to audit {alternative.symbol} →</Text>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: Theme.bgSurface,
    borderWidth: 1,
    borderColor: Theme.pos,
    borderRadius: 12,
    padding: 14,
    gap: 6,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  kicker: {
    color: Theme.pos,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  scorePill: {
    backgroundColor: Theme.bgElevated,
    borderWidth: 1,
    borderColor: Theme.pos,
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  scoreText: {
    color: Theme.pos,
    fontSize: 12,
    fontWeight: '800',
  },
  title: {
    color: Theme.textPrimary,
    fontSize: 16,
    fontWeight: '700',
  },
  reason: {
    color: Theme.textSecondary,
    fontSize: 13,
  },
  cta: {
    color: Theme.textPrimary,
    fontSize: 12,
    fontWeight: '700',
    marginTop: 2,
  },
})
