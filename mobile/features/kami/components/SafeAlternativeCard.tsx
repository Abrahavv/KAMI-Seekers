import React from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import * as WebBrowser from 'expo-web-browser'
import { Theme } from '@/constants/theme'
import { SafeAlternative } from '../types'
import { buildJupiterSwapUrl } from '../api'

interface Props {
  alternative: SafeAlternative
  amount: number
  onSelect: (mint: string) => void
}

export function SafeAlternativeCard({ alternative, amount, onSelect }: Props) {
  const jupUrl = buildJupiterSwapUrl(alternative.mint, amount)

  return (
    <View style={styles.card}>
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
        {alternative.netOutUsd != null ? ` · Net value: $${alternative.netOutUsd.toFixed(2)}` : ''}
      </Text>
      <View style={styles.actionsRow}>
        <Pressable onPress={() => onSelect(alternative.mint)} style={styles.auditBtn}>
          <Text style={styles.auditBtnText}>Audit {alternative.symbol}</Text>
        </Pressable>
        <Pressable
          onPress={() => WebBrowser.openBrowserAsync(jupUrl)}
          style={styles.jupBtn}
        >
          <Text style={styles.jupBtnText}>
            Buy ${amount} {alternative.symbol} on Jupiter ↗
          </Text>
        </Pressable>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: Theme.bgSurface,
    borderWidth: 1,
    borderColor: Theme.pos,
    borderRadius: 12,
    padding: 13,
    gap: 6,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  kicker: {
    color: Theme.pos,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.7,
  },
  scorePill: {
    backgroundColor: Theme.bgElevated,
    borderWidth: 1,
    borderColor: Theme.pos,
    borderRadius: 5,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  scoreText: {
    color: Theme.pos,
    fontSize: 11.5,
    fontWeight: '800',
  },
  title: {
    color: Theme.textPrimary,
    fontSize: 15,
    fontWeight: '800',
  },
  reason: {
    color: Theme.textSecondary,
    fontSize: 12,
  },
  actionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
    marginTop: 4,
  },
  auditBtn: {
    flex: 1,
    minWidth: 110,
    backgroundColor: Theme.bgElevated,
    borderWidth: 1,
    borderColor: Theme.borderStrong,
    borderRadius: 8,
    paddingVertical: 9,
    paddingHorizontal: 8,
    alignItems: 'center',
  },
  auditBtnText: {
    color: Theme.textPrimary,
    fontSize: 12,
    fontWeight: '700',
  },
  jupBtn: {
    flex: 1.4,
    minWidth: 150,
    backgroundColor: Theme.textPrimary,
    borderRadius: 8,
    paddingVertical: 9,
    paddingHorizontal: 8,
    alignItems: 'center',
  },
  jupBtnText: {
    color: Theme.bgCanvas,
    fontSize: 12,
    fontWeight: '800',
    textAlign: 'center',
  },
})
