import React, { useState } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { Image } from 'expo-image'
import * as WebBrowser from 'expo-web-browser'
import { Theme, tierColor } from '@/constants/theme'
import { AuditAmount, KamiVerdict } from '../types'
import { COINGECKO_API_URL, formatTokenPrice, formatUsdCompact } from '../api'

interface Props {
  verdict: KamiVerdict
  amount: AuditAmount
  onChangeAmount: (amount: AuditAmount) => void
  seekerVerified: boolean
}

const AMOUNTS: AuditAmount[] = [20, 100, 500]

export function VerdictCard({ verdict, amount, onChangeAmount, seekerVerified }: Props) {
  const [showMetrics, setShowMetrics] = useState(false)
  const accent = tierColor(verdict.tier)
  const chg = verdict.change24hPct || 0
  const chgColor = chg >= 0 ? Theme.pos : Theme.neg
  const exec = verdict.execution

  return (
    <View style={styles.card}>
      {/* Top Row: Token Icon + Identity + 0-100 Score */}
      <View style={styles.topRow}>
        <View style={styles.identityRow}>
          {verdict.imageUrl ? (
            <Image source={{ uri: verdict.imageUrl }} style={styles.tokenIcon} contentFit="cover" />
          ) : (
            <View style={styles.tokenFallback}>
              <Text style={styles.tokenFallbackText}>{verdict.symbol.slice(0, 2).toUpperCase()}</Text>
            </View>
          )}

          <View style={styles.tokenInfo}>
            <View style={styles.symbolRow}>
              <Text style={styles.symbol}>{verdict.symbol}</Text>
              <View style={styles.categoryPill}>
                <Text style={styles.categoryText}>{verdict.categoryBadge}</Text>
              </View>
            </View>
            <Text style={styles.name} numberOfLines={1}>
              {verdict.name}
            </Text>
            <View style={styles.priceRow}>
              <Text style={styles.price}>{formatTokenPrice(verdict.priceUsd)}</Text>
              <Text style={[styles.delta, { color: chgColor }]}>
                {chg >= 0 ? '+' : ''}
                {chg.toFixed(2)}% (24h)
              </Text>
            </View>
          </View>
        </View>

        <View style={[styles.scoreBox, { borderColor: accent }]}>
          <Text style={[styles.scoreNum, { color: accent }]}>{verdict.score}</Text>
          <Text style={[styles.scoreTier, { color: accent }]}>{verdict.veto ? 'VETO' : verdict.tier}</Text>
        </View>
      </View>

      {/* Exit Size Selector ($20 / $100 / $500) + Explicit BigInt LP Fee & Slippage */}
      <View style={styles.execSection}>
        <View style={styles.amountRow}>
          <Text style={styles.amountLabel}>Exit liquidity test:</Text>
          <View style={styles.amountPills}>
            {AMOUNTS.map((val) => {
              const active = val === amount
              return (
                <Pressable
                  key={val}
                  onPress={() => onChangeAmount(val)}
                  style={[styles.amountPill, active && styles.amountPillActive]}
                >
                  <Text style={[styles.amountPillText, active && styles.amountPillTextActive]}>${val}</Text>
                </Pressable>
              )
            })}
          </View>
        </View>

        {exec && (
          <View style={styles.feeStrip}>
            <Text style={styles.feeMain}>
              Net Exit: <Text style={styles.feeHighlight}>${exec.netOutUsd.toFixed(2)}</Text>
            </Text>
            <Text style={styles.feeSub}>
              {exec.lpFeeBps} bps LP (${exec.lpFeeUsd.toFixed(2)}) + {(exec.slippageBps / 100).toFixed(2)}% slip (${exec.slippageUsd.toFixed(2)})
            </Text>
          </View>
        )}
      </View>

      {/* 3 Human Answers */}
      <View style={styles.answersList}>
        {verdict.answers.map((ans) => {
          const dotColor = ans.status === 'GOOD' ? Theme.pos : ans.status === 'WARN' ? Theme.warn : Theme.neg
          return (
            <View key={ans.id} style={styles.answerItem}>
              <View style={styles.answerHeader}>
                <View style={[styles.dot, { backgroundColor: dotColor }]} />
                <Text style={styles.answerQuestion}>{ans.question}</Text>
              </View>
              <Text style={styles.answerText}>{ans.text}</Text>
            </View>
          )
        })}
      </View>

      {/* Seeker Verified Extended Note */}
      {seekerVerified && (
        <View style={styles.seekerRow}>
          <Text style={styles.seekerText}>
            Seeker Verified: Top 10 concentration {verdict.metrics.top10Pct != null ? `${verdict.metrics.top10Pct}%` : 'n/a'} · Flow {verdict.metrics.buyPct}% buy / {verdict.metrics.sellPct}% sell
          </Text>
        </View>
      )}

      {/* Expandable On-Chain Metrics */}
      <Pressable onPress={() => setShowMetrics((v) => !v)} style={styles.metricsToggle}>
        <Text style={styles.metricsToggleText}>
          {showMetrics ? 'Hide CoinGecko Onchain Metrics ▲' : 'Inspect CoinGecko Onchain Metrics ▼'}
        </Text>
      </Pressable>

      {showMetrics && (
        <View style={styles.metricsGrid}>
          <MetricCell label="Active Pool Depth" value={formatUsdCompact(verdict.metrics.executableReserveUsd)} />
          <MetricCell label="24h Volume" value={formatUsdCompact(verdict.metrics.volume24hUsd)} />
          <MetricCell label="Pool Age" value={verdict.metrics.poolAgeLabel} />
          <MetricCell label="Mint Auth" value={verdict.metrics.mintAuthority} />
          <MetricCell label="Freeze Auth" value={verdict.metrics.freezeAuthority} />
          <MetricCell
            label="Top 10 Holders"
            value={verdict.metrics.top10Pct != null ? `${verdict.metrics.top10Pct}%` : 'n/a'}
          />
        </View>
      )}

      {/* Clickable Official CoinGecko Attribution & Explorer Links */}
      <View style={styles.footerRow}>
        <Pressable
          onPress={() => WebBrowser.openBrowserAsync(verdict.links.coingeckoApi || COINGECKO_API_URL)}
          style={styles.cgBadge}
        >
          <View style={styles.cgDot} />
          <Text style={styles.attribution}>{verdict.attribution} ↗</Text>
        </Pressable>

        <View style={styles.linkRow}>
          <Pressable onPress={() => WebBrowser.openBrowserAsync(verdict.links.solscan)}>
            <Text style={styles.linkText}>Solscan ↗</Text>
          </Pressable>
          <Text style={styles.linkSep}>·</Text>
          <Pressable onPress={() => WebBrowser.openBrowserAsync(verdict.links.geckoTerminal)}>
            <Text style={styles.linkText}>Pool ↗</Text>
          </Pressable>
        </View>
      </View>
    </View>
  )
}

function MetricCell({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.metricCell}>
      <Text style={styles.metricLabel}>{label}</Text>
      <Text style={styles.metricValue}>{value}</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: Theme.bgSurface,
    borderWidth: 1,
    borderColor: Theme.borderSubtle,
    borderRadius: 12,
    padding: 16,
    gap: 14,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
  },
  identityRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  tokenIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: Theme.bgElevated,
  },
  tokenFallback: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: Theme.bgElevated,
    borderWidth: 1,
    borderColor: Theme.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tokenFallbackText: {
    color: Theme.textPrimary,
    fontSize: 13,
    fontWeight: '800',
  },
  tokenInfo: {
    flex: 1,
    gap: 3,
  },
  symbolRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  symbol: {
    color: Theme.textPrimary,
    fontSize: 20,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  categoryPill: {
    backgroundColor: Theme.bgElevated,
    borderWidth: 1,
    borderColor: Theme.borderStrong,
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  categoryText: {
    color: Theme.textSecondary,
    fontSize: 10,
    fontWeight: '600',
  },
  name: {
    color: Theme.textSecondary,
    fontSize: 12,
  },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 1,
  },
  price: {
    color: Theme.textPrimary,
    fontSize: 14,
    fontWeight: '700',
  },
  delta: {
    fontSize: 12,
    fontWeight: '600',
  },
  scoreBox: {
    width: 70,
    height: 70,
    borderRadius: 12,
    borderWidth: 1.5,
    backgroundColor: Theme.bgElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scoreNum: {
    fontSize: 25,
    fontWeight: '800',
    lineHeight: 29,
  },
  scoreTier: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.7,
  },
  execSection: {
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: Theme.borderSubtle,
    paddingVertical: 10,
    gap: 8,
  },
  amountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  amountLabel: {
    color: Theme.textSecondary,
    fontSize: 12,
    fontWeight: '500',
  },
  amountPills: {
    flexDirection: 'row',
    gap: 6,
  },
  amountPill: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: Theme.borderSubtle,
    backgroundColor: Theme.bgElevated,
  },
  amountPillActive: {
    borderColor: Theme.textPrimary,
    backgroundColor: Theme.textPrimary,
  },
  amountPillText: {
    color: Theme.textSecondary,
    fontSize: 12,
    fontWeight: '700',
  },
  amountPillTextActive: {
    color: Theme.bgCanvas,
  },
  feeStrip: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: Theme.bgElevated,
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  feeMain: {
    color: Theme.textSecondary,
    fontSize: 11,
    fontWeight: '600',
  },
  feeHighlight: {
    color: Theme.textPrimary,
    fontWeight: '800',
  },
  feeSub: {
    color: Theme.textMuted,
    fontSize: 11,
    fontWeight: '500',
  },
  answersList: {
    gap: 10,
  },
  answerItem: {
    backgroundColor: Theme.bgElevated,
    borderRadius: 8,
    padding: 12,
    gap: 4,
    borderWidth: 1,
    borderColor: Theme.borderSubtle,
  },
  answerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  answerQuestion: {
    color: Theme.textPrimary,
    fontSize: 13,
    fontWeight: '700',
  },
  answerText: {
    color: Theme.textSecondary,
    fontSize: 13,
    lineHeight: 18,
  },
  seekerRow: {
    backgroundColor: Theme.bgElevated,
    borderWidth: 1,
    borderColor: Theme.borderStrong,
    borderRadius: 8,
    padding: 10,
  },
  seekerText: {
    color: Theme.textPrimary,
    fontSize: 12,
    fontWeight: '500',
  },
  metricsToggle: {
    alignItems: 'center',
    paddingVertical: 4,
  },
  metricsToggleText: {
    color: Theme.textSecondary,
    fontSize: 12,
    fontWeight: '600',
  },
  metricsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  metricCell: {
    width: '48%',
    backgroundColor: Theme.bgElevated,
    borderRadius: 8,
    padding: 10,
    borderWidth: 1,
    borderColor: Theme.borderSubtle,
  },
  metricLabel: {
    color: Theme.textMuted,
    fontSize: 11,
  },
  metricValue: {
    color: Theme.textPrimary,
    fontSize: 13,
    fontWeight: '700',
    marginTop: 2,
  },
  footerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 8,
    borderTopWidth: 1,
    borderColor: Theme.borderSubtle,
    gap: 8,
  },
  cgBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  cgDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: Theme.pos,
  },
  attribution: {
    color: Theme.textSecondary,
    fontSize: 11,
    fontWeight: '600',
    textDecorationLine: 'underline',
  },
  linkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  linkText: {
    color: Theme.textSecondary,
    fontSize: 11,
    fontWeight: '600',
    textDecorationLine: 'underline',
  },
  linkSep: {
    color: Theme.textMuted,
    fontSize: 11,
  },
})
