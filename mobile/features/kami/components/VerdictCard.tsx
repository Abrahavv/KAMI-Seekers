import React, { useState } from 'react'
import { Keyboard, Pressable, StyleSheet, Text, TextInput, View } from 'react-native'
import { Image } from 'expo-image'
import * as WebBrowser from 'expo-web-browser'
import { Theme, tierActionLabel, tierColor } from '@/constants/theme'
import { AuditAmount, KamiTimeframeKey, KamiVerdict } from '../types'
import {
  buildJupiterSwapUrl,
  formatTokenPrice,
  formatTokenQty,
  formatUsdCompact,
  parseStrictUsdInput,
} from '../api'

interface Props {
  verdict: KamiVerdict
  amount: AuditAmount
  onChangeAmount: (amount: AuditAmount) => void
  seekerVerified: boolean
}

const QUICK_AMOUNTS = [20, 100, 500, 2500]
const TIMEFRAME_KEYS: KamiTimeframeKey[] = ['24H', '72H', '7D']

export function VerdictCard({ verdict, amount, onChangeAmount, seekerVerified }: Props) {
  const [draftAmount, setDraftAmount] = useState<string | null>(null)
  const [amountError, setAmountError] = useState<string | null>(null)
  const [selectedTf, setSelectedTf] = useState<KamiTimeframeKey>('7D')
  const [failedIconUrl, setFailedIconUrl] = useState<string | null>(null)

  const customText = draftAmount ?? String(amount)
  const iconFailed = Boolean(verdict.imageUrl && failedIconUrl === verdict.imageUrl)

  const accent = tierColor(verdict.tier)
  const chg = verdict.change24hPct || 0
  const chgColor = chg >= 0 ? Theme.pos : Theme.neg
  const exec = verdict.execution
  const jupUrl = verdict.links?.jupiter || buildJupiterSwapUrl(verdict.mint, verdict.amountUsd)
  const estTokens =
    verdict.priceUsd && verdict.priceUsd > 0 && exec
      ? formatTokenQty(exec.netOutUsd / verdict.priceUsd)
      : null

  function submitCustomAmount() {
    Keyboard.dismiss()
    if (draftAmount === null) return
    const check = parseStrictUsdInput(draftAmount)
    if (!check.valid) {
      setAmountError(check.error)
      return
    }
    setAmountError(null)
    setDraftAmount(null)
    onChangeAmount(check.value)
  }

  // Active timeframe horizon (24H / 72H / 7D) with sqrt(Delta t) scaled volatility
  const activeHorizon = verdict.timeframes?.[selectedTf] || null
  const activePrices = activeHorizon?.prices || verdict.sparkline7d?.prices || []
  const activeChangePct = activeHorizon
    ? activeHorizon.changePct
    : (verdict.sparkline7d?.change7dPct ?? 0)
  const activeLow = activeHorizon ? activeHorizon.low : (verdict.sparkline7d?.low ?? 0)
  const activeHigh = activeHorizon ? activeHorizon.high : (verdict.sparkline7d?.high ?? 0)

  // Downsample active horizon closes to 24 clean native vertical micro-bars
  const sampledBars = (() => {
    if (activePrices.length < 2) return []
    const target = 24
    const out: number[] = []
    for (let i = 0; i < target; i++) {
      const idx = Math.min(
        activePrices.length - 1,
        Math.floor((i / (target - 1)) * (activePrices.length - 1)),
      )
      out.push(activePrices[idx])
    }
    const min = Math.min(...out)
    const max = Math.max(...out)
    const span = max - min || 1
    return out.map((p) => 0.2 + ((p - min) / span) * 0.8)
  })()

  const buyPct = Number(verdict.metrics.buyPct ?? 50)
  const sellPct = Number(verdict.metrics.sellPct ?? 50)

  return (
    <View style={styles.card}>
      {/* Top Hero: Token Icon + Identity + 0-100 Score */}
      <View style={styles.topRow}>
        <View style={styles.identityRow}>
          {verdict.imageUrl && !iconFailed ? (
            <Image
              source={{ uri: verdict.imageUrl }}
              style={styles.tokenIcon}
              contentFit="cover"
              onError={() => setFailedIconUrl(verdict.imageUrl ?? null)}
            />
          ) : (
            <View style={styles.tokenFallback}>
              <Text style={styles.tokenFallbackText}>
                {(verdict.symbol || 'TK').slice(0, 2).toUpperCase()}
              </Text>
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
              {verdict.name} · {verdict.mint.slice(0, 4)}..{verdict.mint.slice(-4)}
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
          <Text style={[styles.scoreTier, { color: accent }]}>
            {tierActionLabel(verdict.tier)}
          </Text>
        </View>
      </View>

      {/* Custom Buy / Test Amount Box + Safe Cap S_max */}
      <View style={styles.calcBox}>
        <View style={styles.calcTop}>
          <Text style={styles.calcLabel}>Amount to buy / test (USD)</Text>
          <Text
            style={[
              styles.smaxText,
              {
                color:
                  verdict.veto || amount > (verdict.safeCapUsd || 0) ? Theme.warn : Theme.pos,
              },
            ]}
          >
            S_max: {verdict.veto ? '$0 (VETO)' : formatUsdCompact(verdict.safeCapUsd || 0)}
          </Text>
        </View>

        <View style={styles.customInputRow}>
          <View style={styles.usdInputWrap}>
            <Text style={styles.usdPrefix}>$</Text>
            <TextInput
              value={customText}
              onChangeText={(txt) => {
                setDraftAmount(txt)
                if (amountError) setAmountError(null)
              }}
              onSubmitEditing={submitCustomAmount}
              onBlur={submitCustomAmount}
              keyboardType="number-pad"
              returnKeyType="done"
              maxLength={6}
              style={styles.usdInput}
            />
          </View>
          <Pressable onPress={submitCustomAmount} style={styles.calcBtn}>
            <Text style={styles.calcBtnText}>Calculate</Text>
          </Pressable>
        </View>

        {amountError && <Text style={styles.amountErrorText}>{amountError}</Text>}

        <View style={styles.pillsRow}>
          {QUICK_AMOUNTS.map((val) => {
            const active = val === amount && draftAmount === null
            return (
              <Pressable
                key={val}
                onPress={() => {
                  setDraftAmount(null)
                  setAmountError(null)
                  onChangeAmount(val)
                }}
                style={[styles.amountPill, active && styles.amountPillActive]}
              >
                <Text style={[styles.amountPillText, active && styles.amountPillTextActive]}>
                  ${val}
                </Text>
              </Pressable>
            )
          })}
        </View>

        {exec && (
          <View style={styles.execSummary}>
            <Text style={styles.feeMain}>
              Net Value: <Text style={styles.feeHighlight}>${exec.netOutUsd.toFixed(2)}</Text>
              {estTokens ? ` (~${estTokens})` : ''}
            </Text>
            <Text style={styles.feeSub}>
              {exec.lpFeeBps}bps CPMM LP + {(exec.slippageBps / 100).toFixed(2)}% slip
            </Text>
          </View>
        )}
      </View>

      {/* Multi-Horizon (24H / 72H / 7D) Trajectory & sqrt(Delta t) Volatility */}
      {sampledBars.length > 0 && (
        <View style={styles.sparkBox}>
          <View style={styles.sparkTop}>
            <Text style={styles.sparkTitle}>
              {selectedTf} Price ({activeChangePct >= 0 ? '+' : ''}
              {activeChangePct}%)
            </Text>
            {verdict.timeframes && (
              <View style={styles.tfPills}>
                {TIMEFRAME_KEYS.map((tf) => {
                  const isSel = tf === selectedTf
                  return (
                    <Pressable
                      key={tf}
                      onPress={() => setSelectedTf(tf)}
                      style={[styles.tfPill, isSel && styles.tfPillActive]}
                    >
                      <Text style={[styles.tfPillText, isSel && styles.tfPillTextActive]}>
                        {tf}
                      </Text>
                    </Pressable>
                  )
                })}
              </View>
            )}
          </View>

          <View style={styles.sparkSubRow}>
            {activeHorizon ? (
              <Text style={styles.sparkVol}>
                Vol σ: {activeHorizon.volPct.toFixed(2)}% (×
                {activeHorizon.sqrtScaleVs24h.toFixed(2)} √Δt)
              </Text>
            ) : (
              <Text style={styles.sparkVol}>Pool Trajectory</Text>
            )}
            <Text style={styles.sparkRange}>
              L: {formatTokenPrice(activeLow)} · H: {formatTokenPrice(activeHigh)}
            </Text>
          </View>

          <View style={styles.barsRow}>
            {sampledBars.map((ratio, idx) => (
              <View
                key={idx}
                style={[
                  styles.barCol,
                  {
                    height: Math.round(ratio * 32),
                    backgroundColor: activeChangePct >= 0 ? Theme.pos : Theme.neg,
                    opacity: 0.45 + (idx / sampledBars.length) * 0.55,
                  },
                ]}
              />
            ))}
          </View>
        </View>
      )}

      {/* 4-Row BigInt Slippage & Fee Ladder */}
      {Array.isArray(verdict.slippageLadder) && verdict.slippageLadder.length > 0 && (
        <View style={styles.ladderWrap}>
          <View style={styles.ladderHead}>
            <Text style={[styles.ladderHeadText, { width: 52 }]}>SIZE</Text>
            <Text style={[styles.ladderHeadText, { flex: 1 }]}>NET VALUE</Text>
            <Text style={[styles.ladderHeadText, { flex: 1 }]}>FEE + SLIP</Text>
            <Text style={[styles.ladderHeadText, { width: 62, textAlign: 'center' }]}>GATE</Text>
          </View>
          {verdict.slippageLadder.map((row) => {
            const tagColor =
              row.status === 'SAFE'
                ? Theme.pos
                : row.status === 'WARN'
                  ? Theme.warn
                  : Theme.neg
            const selected = row.inUsd === amount
            return (
              <Pressable
                key={row.inUsd}
                onPress={() => {
                  setDraftAmount(null)
                  setAmountError(null)
                  onChangeAmount(row.inUsd)
                }}
                style={[styles.ladderRow, selected && styles.ladderRowSelected]}
              >
                <Text style={[styles.ladderSize, { width: 52 }]}>${row.inUsd}</Text>
                <Text style={[styles.ladderNet, { flex: 1 }]}>${row.netOutUsd.toFixed(2)}</Text>
                <Text style={[styles.ladderSlip, { flex: 1 }]}>
                  -{(row.totalCostBps / 100).toFixed(2)}%
                </Text>
                <View style={[styles.gateTag, { borderColor: tagColor, width: 62 }]}>
                  <Text style={[styles.gateTagText, { color: tagColor }]}>
                    {row.status === 'OVER_CAP' ? 'OVER CAP' : row.status}
                  </Text>
                </View>
              </Pressable>
            )
          })}
        </View>
      )}

      {/* Bicolor Order Flow Bar */}
      <View style={styles.flowBox}>
        <View style={styles.flowTop}>
          <Text style={[styles.flowPct, { color: Theme.pos }]}>BUY {buyPct}%</Text>
          <Text style={styles.flowMid}>24h DEX Pressure</Text>
          <Text style={[styles.flowPct, { color: Theme.neg }]}>{sellPct}% SELL</Text>
        </View>
        <View style={styles.flowTrack}>
          <View style={[styles.flowFillBuy, { width: `${Math.max(0, Math.min(100, buyPct))}%` }]} />
        </View>
      </View>

      {/* 3 Human Answers */}
      <View style={styles.answersList}>
        {verdict.answers.map((ans) => {
          const dotColor =
            ans.status === 'GOOD' ? Theme.pos : ans.status === 'WARN' ? Theme.warn : Theme.neg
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

      {seekerVerified && (
        <View style={styles.seekerRow}>
          <Text style={styles.seekerText}>
            Seeker Verified: Top 10 concentration{' '}
            {verdict.metrics.top10Pct != null ? `${verdict.metrics.top10Pct}%` : 'n/a'} · Flow{' '}
            {buyPct}% buy / {sellPct}% sell
          </Text>
        </View>
      )}

      {/* 6-Cell Security & Depth Radar (Responsive 3x2 Flex Grid) */}
      <View style={styles.metricsGrid}>
        <MetricCell
          label="Pool Depth"
          value={formatUsdCompact(verdict.metrics.executableReserveUsd)}
        />
        <MetricCell label="24h Vol" value={formatUsdCompact(verdict.metrics.volume24hUsd)} />
        <MetricCell label="Pool Age" value={verdict.metrics.poolAgeLabel} />
        <MetricCell
          label="Top 10 Hold"
          value={verdict.metrics.top10Pct != null ? `${verdict.metrics.top10Pct}%` : 'n/a'}
        />
        <MetricCell label="Mint Auth" value={verdict.metrics.mintAuthority} />
        <MetricCell label="Freeze Auth" value={verdict.metrics.freezeAuthority} />
      </View>

      {/* Recent DEX Swaps Tape */}
      {Array.isArray(verdict.recentTrades) && verdict.recentTrades.length > 0 && (
        <View style={styles.tapeSection}>
          <Text style={styles.tapeHeader}>RECENT DEX SWAPS</Text>
          {verdict.recentTrades.slice(0, 4).map((tr, i) => (
            <View key={`${tr.txHash}-${i}`} style={styles.tapeRow}>
              <Text
                style={[
                  styles.tapeKind,
                  { color: tr.kind === 'BUY' ? Theme.pos : Theme.neg },
                ]}
              >
                {tr.kind}
              </Text>
              <Text style={styles.tapeVol}>${tr.volumeUsd.toFixed(2)}</Text>
              <Text style={styles.tapeMaker}>{tr.makerShort || ''}</Text>
              {tr.solscanTxUrl && (
                <Pressable onPress={() => WebBrowser.openBrowserAsync(tr.solscanTxUrl!)}>
                  <Text style={styles.linkText}>Tx ↗</Text>
                </Pressable>
              )}
            </View>
          ))}
        </View>
      )}

      {/* Clean Explorer Links Row */}
      <View style={styles.footerRow}>
        <Text style={styles.contractLabel}>
          CA: {verdict.mint.slice(0, 6)}...{verdict.mint.slice(-4)}
        </Text>
        <View style={styles.linkRow}>
          <Pressable onPress={() => WebBrowser.openBrowserAsync(jupUrl)}>
            <Text style={[styles.linkText, { color: Theme.pos }]}>Jupiter ↗</Text>
          </Pressable>
          <Pressable onPress={() => WebBrowser.openBrowserAsync(verdict.links.solscan)}>
            <Text style={styles.linkText}>Solscan ↗</Text>
          </Pressable>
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
      <Text style={styles.metricLabel} numberOfLines={1}>
        {label}
      </Text>
      <Text style={styles.metricValue} numberOfLines={1}>
        {value}
      </Text>
    </View>
  )
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: Theme.bgSurface,
    borderWidth: 1,
    borderColor: Theme.borderSubtle,
    borderRadius: 12,
    padding: 14,
    gap: 12,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
  },
  identityRow: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  tokenIcon: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: Theme.bgElevated,
  },
  tokenFallback: {
    width: 42,
    height: 42,
    borderRadius: 21,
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
    minWidth: 0,
    gap: 2,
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
    fontWeight: '900',
    letterSpacing: -0.3,
  },
  categoryPill: {
    backgroundColor: Theme.bgElevated,
    borderWidth: 1,
    borderColor: Theme.borderStrong,
    borderRadius: 5,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  categoryText: {
    color: Theme.textSecondary,
    fontSize: 10,
    fontWeight: '600',
  },
  name: {
    color: Theme.textSecondary,
    fontSize: 11.5,
  },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 7,
    marginTop: 2,
  },
  price: {
    color: Theme.textPrimary,
    fontSize: 14,
    fontWeight: '700',
  },
  delta: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  scoreBox: {
    width: 66,
    height: 66,
    borderRadius: 33,
    borderWidth: 2,
    backgroundColor: Theme.bgElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scoreNum: {
    fontSize: 22,
    fontWeight: '900',
    lineHeight: 25,
  },
  scoreTier: {
    fontSize: 8,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  calcBox: {
    backgroundColor: Theme.bgElevated,
    borderWidth: 1,
    borderColor: Theme.borderSubtle,
    borderRadius: 10,
    padding: 10,
    gap: 8,
  },
  calcTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 4,
  },
  calcLabel: {
    color: Theme.textSecondary,
    fontSize: 11.5,
    fontWeight: '600',
  },
  smaxText: {
    fontSize: 11.5,
    fontWeight: '800',
  },
  customInputRow: {
    flexDirection: 'row',
    gap: 6,
    alignItems: 'center',
  },
  usdInputWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Theme.bgCanvas,
    borderWidth: 1,
    borderColor: Theme.borderStrong,
    borderRadius: 7,
    paddingHorizontal: 10,
    height: 36,
  },
  usdPrefix: {
    color: Theme.textSecondary,
    fontSize: 13,
    fontWeight: '700',
    marginRight: 4,
  },
  usdInput: {
    flex: 1,
    color: Theme.textPrimary,
    fontSize: 13,
    fontWeight: '700',
    paddingVertical: 0,
  },
  calcBtn: {
    backgroundColor: Theme.bgSurface,
    borderWidth: 1,
    borderColor: Theme.borderStrong,
    borderRadius: 7,
    height: 36,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  calcBtnText: {
    color: Theme.textPrimary,
    fontSize: 12,
    fontWeight: '700',
  },
  amountErrorText: {
    color: Theme.neg,
    fontSize: 11,
    fontWeight: '600',
  },
  pillsRow: {
    flexDirection: 'row',
    gap: 6,
  },
  amountPill: {
    flex: 1,
    paddingVertical: 6,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: Theme.borderSubtle,
    backgroundColor: Theme.bgSurface,
    alignItems: 'center',
  },
  amountPillActive: {
    borderColor: Theme.textPrimary,
    backgroundColor: Theme.textPrimary,
  },
  amountPillText: {
    color: Theme.textSecondary,
    fontSize: 11,
    fontWeight: '700',
  },
  amountPillTextActive: {
    color: Theme.bgCanvas,
  },
  execSummary: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 4,
    paddingTop: 6,
    borderTopWidth: 1,
    borderColor: Theme.borderSubtle,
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
    fontSize: 10.5,
    fontWeight: '600',
  },
  sparkBox: {
    backgroundColor: Theme.bgElevated,
    borderWidth: 1,
    borderColor: Theme.borderSubtle,
    borderRadius: 8,
    padding: 10,
    gap: 6,
  },
  sparkTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 6,
  },
  sparkTitle: {
    color: Theme.textPrimary,
    fontSize: 11.5,
    fontWeight: '700',
  },
  tfPills: {
    flexDirection: 'row',
    gap: 4,
  },
  tfPill: {
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 5,
    borderWidth: 1,
    borderColor: Theme.borderSubtle,
    backgroundColor: Theme.bgSurface,
  },
  tfPillActive: {
    borderColor: Theme.textPrimary,
    backgroundColor: Theme.textPrimary,
  },
  tfPillText: {
    color: Theme.textSecondary,
    fontSize: 9.5,
    fontWeight: '800',
  },
  tfPillTextActive: {
    color: Theme.bgCanvas,
  },
  sparkSubRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 4,
  },
  sparkVol: {
    color: Theme.textSecondary,
    fontSize: 10,
    fontWeight: '600',
  },
  sparkRange: {
    color: Theme.textMuted,
    fontSize: 10,
  },
  barsRow: {
    height: 34,
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 3,
  },
  barCol: {
    flex: 1,
    borderRadius: 2,
  },
  ladderWrap: {
    gap: 4,
  },
  ladderHead: {
    flexDirection: 'row',
    paddingHorizontal: 8,
    paddingBottom: 2,
  },
  ladderHeadText: {
    color: Theme.textMuted,
    fontSize: 9.5,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  ladderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Theme.bgElevated,
    borderWidth: 1,
    borderColor: Theme.borderSubtle,
    borderRadius: 7,
    paddingHorizontal: 8,
    paddingVertical: 7,
  },
  ladderRowSelected: {
    borderColor: Theme.textPrimary,
  },
  ladderSize: {
    color: Theme.textPrimary,
    fontSize: 11.5,
    fontWeight: '800',
  },
  ladderNet: {
    color: Theme.textPrimary,
    fontSize: 11.5,
    fontWeight: '700',
  },
  ladderSlip: {
    color: Theme.textSecondary,
    fontSize: 11,
  },
  gateTag: {
    borderWidth: 1,
    borderRadius: 4,
    paddingVertical: 2,
    alignItems: 'center',
  },
  gateTagText: {
    fontSize: 9,
    fontWeight: '800',
  },
  flowBox: {
    backgroundColor: Theme.bgElevated,
    borderWidth: 1,
    borderColor: Theme.borderSubtle,
    borderRadius: 8,
    padding: 9,
    gap: 5,
  },
  flowTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  flowPct: {
    fontSize: 10.5,
    fontWeight: '800',
  },
  flowMid: {
    color: Theme.textMuted,
    fontSize: 10,
    fontWeight: '600',
  },
  flowTrack: {
    height: 6,
    borderRadius: 3,
    backgroundColor: Theme.neg,
    overflow: 'hidden',
  },
  flowFillBuy: {
    height: '100%',
    backgroundColor: Theme.pos,
  },
  answersList: {
    gap: 8,
  },
  answerItem: {
    backgroundColor: Theme.bgElevated,
    borderRadius: 8,
    padding: 10,
    gap: 3,
    borderWidth: 1,
    borderColor: Theme.borderSubtle,
  },
  answerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  answerQuestion: {
    color: Theme.textPrimary,
    fontSize: 12,
    fontWeight: '700',
  },
  answerText: {
    color: Theme.textSecondary,
    fontSize: 12,
    lineHeight: 17,
  },
  seekerRow: {
    backgroundColor: Theme.bgElevated,
    borderWidth: 1,
    borderColor: Theme.borderStrong,
    borderRadius: 8,
    padding: 9,
  },
  seekerText: {
    color: Theme.textPrimary,
    fontSize: 11.5,
    fontWeight: '500',
  },
  metricsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  metricCell: {
    flexBasis: '29%',
    flexGrow: 1,
    minWidth: 88,
    backgroundColor: Theme.bgElevated,
    borderRadius: 7,
    padding: 8,
    borderWidth: 1,
    borderColor: Theme.borderSubtle,
  },
  metricLabel: {
    color: Theme.textMuted,
    fontSize: 9.5,
  },
  metricValue: {
    color: Theme.textPrimary,
    fontSize: 11.5,
    fontWeight: '700',
    marginTop: 2,
  },
  tapeSection: {
    gap: 5,
  },
  tapeHeader: {
    color: Theme.textMuted,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.8,
  },
  tapeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: Theme.bgElevated,
    borderWidth: 1,
    borderColor: Theme.borderSubtle,
    borderRadius: 6,
    paddingHorizontal: 9,
    paddingVertical: 6,
  },
  tapeKind: {
    fontSize: 11,
    fontWeight: '800',
    width: 40,
  },
  tapeVol: {
    color: Theme.textPrimary,
    fontSize: 11,
    fontWeight: '700',
    flex: 1,
  },
  tapeMaker: {
    color: Theme.textMuted,
    fontSize: 10.5,
    marginRight: 10,
  },
  footerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    paddingTop: 8,
    borderTopWidth: 1,
    borderColor: Theme.borderSubtle,
  },
  contractLabel: {
    color: Theme.textMuted,
    fontSize: 10.5,
  },
  linkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  linkText: {
    color: Theme.textSecondary,
    fontSize: 11,
    fontWeight: '700',
    textDecorationLine: 'underline',
  },
})
