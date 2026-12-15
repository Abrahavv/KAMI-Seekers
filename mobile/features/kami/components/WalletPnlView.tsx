import React, { useCallback, useEffect, useRef, useState } from 'react'
import {
  ActivityIndicator,
  Keyboard,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native'
import { Image } from 'expo-image'
import * as WebBrowser from 'expo-web-browser'
import * as Haptics from 'expo-haptics'
import { Theme, tierColor } from '@/constants/theme'
import { KamiWalletHolding, KamiWalletReport, WalletSubTab } from '../types'
import {
  buildJupiterSwapUrl,
  fetchKamiWallet,
  formatSignedUsd,
  formatTokenPrice,
  formatTokenQty,
  formatUsdCompact,
  parseStrictUsdInput,
} from '../api'

interface Props {
  connectedWallet: string | null
  amount: number
  onChangeAmount: (amount: number) => void
  onAuditToken: (mint: string, amountOverride?: number) => void
}

const ALLOC_COLORS = ['#22c55e', '#38bdf8', '#eab308', '#a855f7', '#f97316', '#64748b']

function shortAddr(addr: string): string {
  return `${addr.slice(0, 6)}...${addr.slice(-6)}`
}

function fmtShortDate(iso: string | null): string {
  if (!iso) return ''
  const d = new Date(iso)
  return Number.isNaN(d.getTime())
    ? ''
    : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

export function WalletPnlView({ connectedWallet, amount, onChangeAmount, onAuditToken }: Props) {
  const [addressInput, setAddressInput] = useState(connectedWallet || '')
  const [buyAmtDraft, setBuyAmtDraft] = useState<string | null>(null)
  const [buyAmtError, setBuyAmtError] = useState<string | null>(null)
  const [subTab, setSubTab] = useState<WalletSubTab>('coins')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [report, setReport] = useState<KamiWalletReport | null>(null)

  const abortRef = useRef<AbortController | null>(null)
  const buyAmtText = buyAmtDraft ?? String(amount)

  const loadWallet = useCallback(async (target: string) => {
    const cleaned = target.trim()
    if (!cleaned) {
      setError('Enter a Solana wallet address or tap SKR Holder.')
      return
    }
    Keyboard.dismiss()
    abortRef.current?.abort()
    const controller = new AbortController()
    abortRef.current = controller

    setError(null)
    setLoading(true)
    try {
      const res = await fetchKamiWallet(cleaned, controller.signal)
      setReport(res)
      setSubTab('coins')
      if (!res.isLiveDemo) {
        setAddressInput(res.walletAddress)
      }
      Haptics.selectionAsync().catch(() => {})
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return
      setError(err instanceof Error ? err.message : 'Unable to fetch Solana Wallet Portfolio.')
    } finally {
      if (abortRef.current === controller) {
        setLoading(false)
      }
    }
  }, [])

  useEffect(() => {
    let active = true
    const target = connectedWallet || 'demo'
    const controller = new AbortController()
    abortRef.current?.abort()
    abortRef.current = controller

    fetchKamiWallet(target, controller.signal)
      .then((res) => {
        if (!active) return
        setError(null)
        setReport(res)
        setSubTab('coins')
        if (!res.isLiveDemo) {
          setAddressInput(res.walletAddress)
        }
      })
      .catch((err) => {
        if (!active || (err instanceof Error && err.name === 'AbortError')) return
        setError(err instanceof Error ? err.message : 'Unable to fetch Solana Wallet Portfolio.')
      })
      .finally(() => {
        if (active && abortRef.current === controller) {
          setLoading(false)
        }
      })

    return () => {
      active = false
      controller.abort()
    }
  }, [connectedWallet])

  function resolveCommittedBuyAmount(): number {
    if (buyAmtDraft === null) return amount
    const check = parseStrictUsdInput(buyAmtDraft)
    if (!check.valid) {
      setBuyAmtError(check.error)
      return amount
    }
    setBuyAmtError(null)
    setBuyAmtDraft(null)
    onChangeAmount(check.value)
    return check.value
  }

  function applyBuyAmount() {
    Keyboard.dismiss()
    resolveCommittedBuyAmount()
  }

  const parsedDraft = buyAmtDraft !== null ? parseStrictUsdInput(buyAmtDraft) : null
  const activeButtonAmount = parsedDraft && parsedDraft.valid ? parsedDraft.value : amount

  return (
    <View style={styles.wrap}>
      {/* Wallet Address Input + 2 Live Solana Presets */}
      <View style={styles.searchCard}>
        <TextInput
          value={addressInput}
          onChangeText={setAddressInput}
          onSubmitEditing={() => loadWallet(addressInput)}
          placeholder="Paste any Solana wallet address..."
          placeholderTextColor={Theme.textMuted}
          autoCapitalize="none"
          autoCorrect={false}
          style={styles.input}
        />
        <View style={styles.btnRow}>
          <Pressable onPress={() => loadWallet(addressInput)} style={styles.primaryBtn}>
            <Text style={styles.primaryBtnText}>Track Wallet</Text>
          </Pressable>
          <Pressable onPress={() => loadWallet('demo')} style={styles.secondaryBtn}>
            <Text style={styles.secondaryBtnText}>SKR Holder</Text>
          </Pressable>
          <Pressable onPress={() => loadWallet('defi')} style={styles.secondaryBtn}>
            <Text style={styles.secondaryBtnText}>RWA Wallet</Text>
          </Pressable>
        </View>
      </View>

      {loading && (
        <View style={styles.stateBox}>
          <ActivityIndicator color={Theme.textPrimary} />
          <Text style={styles.stateText}>
            Fetching current wallet coins, Real Liquid Exit & PnL...
          </Text>
        </View>
      )}

      {error && !loading && (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>{error}</Text>
        </View>
      )}

      {report && !loading && (
        <View style={styles.card}>
          {/* Header + Health Score */}
          <View style={styles.headerRow}>
            <View>
              <Text style={styles.walletLabel}>
                {report.demoProfile ? report.demoProfile.toUpperCase() : 'SOLANA WALLET PORTFOLIO'}
              </Text>
              <Text style={styles.walletAddr}>{shortAddr(report.walletAddress)}</Text>
            </View>
            <View style={styles.headerRight}>
              <View
                style={[
                  styles.healthBadge,
                  { borderColor: tierColor(report.summary.walletHealthTier) },
                ]}
              >
                <Text
                  style={[
                    styles.healthText,
                    { color: tierColor(report.summary.walletHealthTier) },
                  ]}
                >
                  Health {report.summary.walletHealthScore}/100
                </Text>
              </View>
              <Pressable onPress={() => WebBrowser.openBrowserAsync(report.links.solscanWallet)}>
                <Text style={styles.linkText}>Solscan ↗</Text>
              </Pressable>
            </View>
          </View>

          {/* 4 Executive KPIs (Responsive 2x2 Flex Grid) */}
          <View style={styles.kpiGrid}>
            <View style={styles.kpiCell}>
              <Text style={styles.kpiLabel}>Current Balance</Text>
              <Text style={styles.kpiValue}>
                {formatUsdCompact(report.summary.currentBalanceUsd)}
              </Text>
              <Text style={styles.kpiSub}>{report.summary.holdingsCount} current coins</Text>
            </View>
            <View style={styles.kpiCell}>
              <Text style={styles.kpiLabel}>Real Liquid Exit</Text>
              <Text style={[styles.kpiValue, { color: Theme.pos }]}>
                {formatUsdCompact(report.summary.realLiquidExitUsd)}
              </Text>
              <Text style={styles.kpiSub}>
                -{formatUsdCompact(report.summary.illiquidHaircutUsd)} AMM fee+slip
              </Text>
            </View>
            <View style={styles.kpiCell}>
              <Text style={styles.kpiLabel}>24h Portfolio Change</Text>
              <Text
                style={[
                  styles.kpiValue,
                  { color: report.summary.change24hUsd >= 0 ? Theme.pos : Theme.neg },
                ]}
              >
                {formatSignedUsd(report.summary.change24hUsd)}
              </Text>
              <Text
                style={[
                  styles.kpiSub,
                  { color: report.summary.change24hPct >= 0 ? Theme.pos : Theme.neg },
                ]}
              >
                {report.summary.change24hPct >= 0 ? '+' : ''}
                {report.summary.change24hPct}% (24h)
              </Text>
            </View>
            <View style={styles.kpiCell}>
              <Text style={styles.kpiLabel}>Total Net PnL</Text>
              <Text
                style={[
                  styles.kpiValue,
                  { color: report.summary.netPnlUsd >= 0 ? Theme.pos : Theme.neg },
                ]}
              >
                {formatSignedUsd(report.summary.netPnlUsd)}
              </Text>
              <Text style={styles.kpiSub}>
                uPnL {formatSignedUsd(report.summary.unrealizedPnlUsd)}
              </Text>
            </View>
          </View>

          {/* 3 Sub-Tabs: Coins | Allocation | Transactions */}
          <View style={styles.subTabs}>
            {(['coins', 'allocation', 'txs'] as WalletSubTab[]).map((key) => {
              const active = subTab === key
              const label =
                key === 'coins'
                  ? `Coins (${report.holdings.length})`
                  : key === 'allocation'
                    ? 'Allocation'
                    : 'Transactions'
              return (
                <Pressable
                  key={key}
                  onPress={() => setSubTab(key)}
                  style={[styles.subTab, active && styles.subTabActive]}
                >
                  <Text style={[styles.subTabText, active && styles.subTabTextActive]}>
                    {label}
                  </Text>
                </Pressable>
              )
            })}
          </View>

          {/* SUB-TAB 1: CURRENT COINS */}
          {subTab === 'coins' && (
            <View style={styles.listSection}>
              <View style={styles.buySizeRow}>
                <Text style={styles.buySizeLabel}>Jupiter Buy Size:</Text>
                <View style={styles.buySizeInputWrap}>
                  <Text style={styles.buySizePrefix}>$</Text>
                  <TextInput
                    value={buyAmtText}
                    onChangeText={(txt) => {
                      setBuyAmtDraft(txt)
                      if (buyAmtError) setBuyAmtError(null)
                    }}
                    onSubmitEditing={applyBuyAmount}
                    onBlur={applyBuyAmount}
                    keyboardType="number-pad"
                    returnKeyType="done"
                    maxLength={6}
                    style={styles.buySizeInput}
                  />
                </View>
                <Pressable onPress={applyBuyAmount} style={styles.miniBtn}>
                  <Text style={styles.miniBtnText}>Apply ${activeButtonAmount}</Text>
                </Pressable>
              </View>
              {buyAmtError && <Text style={styles.amountErrorText}>{buyAmtError}</Text>}

              {report.holdings.length > 0 ? (
                report.holdings.map((h) => (
                  <HoldingItem
                    key={h.mint}
                    holding={h}
                    amount={activeButtonAmount}
                    onAudit={() => {
                      const committed = resolveCommittedBuyAmount()
                      onAuditToken(h.mint, committed)
                    }}
                    onBuyJupiter={() => {
                      const committed = resolveCommittedBuyAmount()
                      WebBrowser.openBrowserAsync(buildJupiterSwapUrl(h.mint, committed))
                    }}
                  />
                ))
              ) : (
                <Text style={styles.emptyText}>
                  This wallet currently holds $0 in active Solana tokens. Tap &quot;SKR Holder&quot;
                  or &quot;RWA Wallet&quot; above to inspect an active portfolio.
                </Text>
              )}
            </View>
          )}

          {/* SUB-TAB 2: ALLOCATION */}
          {subTab === 'allocation' && (
            <View style={styles.listSection}>
              <View style={styles.allocBar}>
                {report.allocations.map((a, idx) => (
                  <View
                    key={`${a.symbol}-${idx}`}
                    style={{
                      width: `${Math.max(2, a.pct)}%`,
                      height: '100%',
                      backgroundColor: ALLOC_COLORS[idx % ALLOC_COLORS.length],
                    }}
                  />
                ))}
              </View>

              {report.summary.topHoldingSharePct >= 55 && (
                <View style={styles.warnBox}>
                  <Text style={styles.warnText}>
                    Concentration Notice: {report.summary.topHoldingSymbol} accounts for{' '}
                    {report.summary.topHoldingSharePct}% of current wallet value.
                  </Text>
                </View>
              )}

              {report.allocations.map((a, idx) => (
                <View key={`${a.symbol}-row-${idx}`} style={styles.allocRow}>
                  <View style={styles.allocLeft}>
                    <View
                      style={[
                        styles.allocDot,
                        { backgroundColor: ALLOC_COLORS[idx % ALLOC_COLORS.length] },
                      ]}
                    />
                    <Text style={styles.allocSym}>{a.symbol}</Text>
                  </View>
                  <Text style={styles.allocRight}>
                    ${a.valueUsd.toFixed(2)} · <Text style={styles.allocPct}>{a.pct}%</Text>
                  </Text>
                </View>
              ))}
            </View>
          )}

          {/* SUB-TAB 3: UNIFIED TRANSACTIONS (SWAPS + TRANSFERS) */}
          {subTab === 'txs' && (
            <View style={styles.listSection}>
              {report.recentTrades.length > 0 ? (
                report.recentTrades.map((tr, i) => {
                  const isPos = tr.kind === 'BUY' || tr.kind === 'IN'
                  const desc =
                    tr.kind === 'IN' || tr.kind === 'OUT'
                      ? `${tr.kind === 'IN' ? '+' : '-'}${formatTokenQty(tr.amount || tr.toAmount || tr.fromAmount || 0)} ${tr.symbol || tr.toSymbol || ''}`
                      : `${formatTokenQty(tr.fromAmount || 0)} ${tr.fromSymbol || ''} → ${formatTokenQty(tr.toAmount || 0)} ${tr.toSymbol || ''}`
                  return (
                    <View key={`${tr.txHash}-${i}`} style={styles.tradeRow}>
                      <Text
                        style={[styles.tradeKind, { color: isPos ? Theme.pos : Theme.neg }]}
                      >
                        {tr.kind}
                      </Text>
                      <Text style={styles.tradeDesc} numberOfLines={1}>
                        {desc}
                      </Text>
                      <Text style={styles.tradeDate}>{fmtShortDate(tr.timestamp)}</Text>
                      {tr.volumeUsd > 0 && (
                        <Text style={styles.tradeVol}>${tr.volumeUsd.toFixed(2)}</Text>
                      )}
                      {tr.solscanTxUrl && (
                        <Pressable onPress={() => WebBrowser.openBrowserAsync(tr.solscanTxUrl!)}>
                          <Text style={styles.linkText}>Tx ↗</Text>
                        </Pressable>
                      )}
                    </View>
                  )
                })
              ) : (
                <Text style={styles.emptyText}>No recent swaps or transfers indexed.</Text>
              )}
            </View>
          )}
        </View>
      )}
    </View>
  )
}

function HoldingItem({
  holding,
  amount,
  onAudit,
  onBuyJupiter,
}: {
  holding: KamiWalletHolding
  amount: number
  onAudit: () => void
  onBuyJupiter: () => void
}) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null)
  const imgErr = Boolean(holding.imageUrl && failedUrl === holding.imageUrl)
  const tagColor =
    holding.liquidityTag === 'LIQUID'
      ? Theme.pos
      : holding.liquidityTag === 'THIN'
        ? Theme.warn
        : Theme.neg
  const chgColor = holding.change24hPct >= 0 ? Theme.pos : Theme.neg

  return (
    <View style={styles.holdingCard}>
      <View style={styles.holdingTop}>
        <View style={styles.holdingLeft}>
          {holding.imageUrl && !imgErr ? (
            <Image
              source={{ uri: holding.imageUrl }}
              style={styles.holdingIcon}
              contentFit="cover"
              onError={() => setFailedUrl(holding.imageUrl)}
            />
          ) : (
            <View style={styles.holdingFallback}>
              <Text style={styles.holdingFallbackText}>
                {holding.symbol.slice(0, 2).toUpperCase()}
              </Text>
            </View>
          )}
          <View style={styles.holdingMeta}>
            <View style={styles.holdingSymRow}>
              <Text style={styles.holdingSym}>{holding.symbol}</Text>
              <View style={[styles.liqTag, { borderColor: tagColor }]}>
                <Text style={[styles.liqTagText, { color: tagColor }]}>{holding.liquidityTag}</Text>
              </View>
            </View>
            <Text style={styles.holdingSub} numberOfLines={1}>
              {formatTokenQty(holding.balance)} · {formatTokenPrice(holding.priceUsd)}{' '}
              <Text style={{ color: chgColor }}>
                ({holding.change24hPct >= 0 ? '+' : ''}
                {holding.change24hPct}%)
              </Text>
            </Text>
          </View>
        </View>

        <View style={{ alignItems: 'flex-end' }}>
          <Text style={styles.holdingVal}>${holding.valueUsd.toFixed(2)}</Text>
          {holding.unrealizedPnlUsd != null ? (
            <Text
              style={[
                styles.holdingUpnl,
                { color: holding.unrealizedPnlUsd >= 0 ? Theme.pos : Theme.neg },
              ]}
            >
              uPnL {formatSignedUsd(holding.unrealizedPnlUsd)}
            </Text>
          ) : (
            <Text style={styles.holdingUpnl}>Exit ${holding.netExitUsd.toFixed(2)}</Text>
          )}
        </View>
      </View>

      <View style={styles.holdingActions}>
        <Text style={styles.holdingShare}>
          {holding.allocationPct}% · Exit ${holding.netExitUsd.toFixed(2)}
        </Text>
        <View style={{ flexDirection: 'row', gap: 6 }}>
          <Pressable onPress={onAudit} style={styles.miniBtn}>
            <Text style={styles.miniBtnText}>Audit ${amount}</Text>
          </Pressable>
          <Pressable onPress={onBuyJupiter} style={[styles.miniBtn, styles.miniBtnJup]}>
            <Text style={[styles.miniBtnText, { color: Theme.pos }]}>
              Buy ${amount} Jupiter ↗
            </Text>
          </Pressable>
        </View>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  wrap: { gap: 11 },
  searchCard: {
    backgroundColor: Theme.bgSurface,
    borderWidth: 1,
    borderColor: Theme.borderSubtle,
    borderRadius: 12,
    padding: 12,
    gap: 9,
  },
  input: {
    backgroundColor: Theme.bgElevated,
    borderWidth: 1,
    borderColor: Theme.borderStrong,
    borderRadius: 8,
    paddingHorizontal: 11,
    paddingVertical: 10,
    color: Theme.textPrimary,
    fontSize: 12.5,
  },
  btnRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  primaryBtn: {
    flex: 1,
    minWidth: 105,
    backgroundColor: Theme.textPrimary,
    borderRadius: 8,
    paddingVertical: 10,
    alignItems: 'center',
  },
  primaryBtnText: { color: Theme.bgCanvas, fontSize: 12, fontWeight: '800' },
  secondaryBtn: {
    backgroundColor: Theme.bgElevated,
    borderWidth: 1,
    borderColor: Theme.borderStrong,
    borderRadius: 8,
    paddingHorizontal: 11,
    paddingVertical: 10,
    alignItems: 'center',
  },
  secondaryBtnText: { color: Theme.textPrimary, fontSize: 11.5, fontWeight: '700' },
  stateBox: {
    backgroundColor: Theme.bgSurface,
    borderWidth: 1,
    borderColor: Theme.borderSubtle,
    borderRadius: 12,
    padding: 20,
    alignItems: 'center',
    gap: 10,
  },
  stateText: { color: Theme.textSecondary, fontSize: 12.5, textAlign: 'center' },
  errorBox: {
    backgroundColor: Theme.bgSurface,
    borderWidth: 1,
    borderColor: Theme.neg,
    borderRadius: 10,
    padding: 11,
  },
  errorText: { color: Theme.neg, fontSize: 12.5, fontWeight: '600' },
  card: {
    backgroundColor: Theme.bgSurface,
    borderWidth: 1,
    borderColor: Theme.borderSubtle,
    borderRadius: 12,
    padding: 14,
    gap: 12,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  walletLabel: { color: Theme.pos, fontSize: 9.5, fontWeight: '800', letterSpacing: 0.8 },
  walletAddr: { color: Theme.textPrimary, fontSize: 15, fontWeight: '800', marginTop: 2 },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  healthBadge: {
    borderWidth: 1,
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  healthText: { fontSize: 11, fontWeight: '800' },
  linkText: {
    color: Theme.textSecondary,
    fontSize: 11.5,
    fontWeight: '700',
    textDecorationLine: 'underline',
  },
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  kpiCell: {
    flexBasis: '46%',
    flexGrow: 1,
    minWidth: 135,
    backgroundColor: Theme.bgElevated,
    borderWidth: 1,
    borderColor: Theme.borderSubtle,
    borderRadius: 9,
    padding: 10,
    gap: 2,
  },
  kpiLabel: { color: Theme.textSecondary, fontSize: 10, fontWeight: '600' },
  kpiValue: { color: Theme.textPrimary, fontSize: 15, fontWeight: '800' },
  kpiSub: { color: Theme.textMuted, fontSize: 10 },
  subTabs: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderColor: Theme.borderSubtle,
  },
  subTab: {
    flex: 1,
    paddingVertical: 8,
    alignItems: 'center',
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  subTabActive: { borderBottomColor: Theme.pos },
  subTabText: { color: Theme.textSecondary, fontSize: 11.5, fontWeight: '700' },
  subTabTextActive: { color: Theme.textPrimary },
  listSection: { gap: 8 },
  buySizeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  buySizeLabel: { color: Theme.textSecondary, fontSize: 11, fontWeight: '600' },
  buySizeInputWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Theme.bgCanvas,
    borderWidth: 1,
    borderColor: Theme.borderStrong,
    borderRadius: 7,
    paddingHorizontal: 8,
    height: 32,
  },
  buySizePrefix: { color: Theme.textSecondary, fontSize: 12, fontWeight: '700', marginRight: 3 },
  buySizeInput: {
    flex: 1,
    color: Theme.textPrimary,
    fontSize: 12,
    fontWeight: '700',
    paddingVertical: 0,
  },
  amountErrorText: {
    color: Theme.neg,
    fontSize: 11,
    fontWeight: '600',
  },
  holdingCard: {
    backgroundColor: Theme.bgElevated,
    borderWidth: 1,
    borderColor: Theme.borderSubtle,
    borderRadius: 9,
    padding: 10,
    gap: 8,
  },
  holdingTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  holdingLeft: { flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1, minWidth: 0 },
  holdingMeta: { flex: 1, minWidth: 0 },
  holdingIcon: { width: 30, height: 30, borderRadius: 15, backgroundColor: Theme.bgSurface },
  holdingFallback: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: Theme.bgSurface,
    borderWidth: 1,
    borderColor: Theme.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  holdingFallbackText: { color: Theme.textPrimary, fontSize: 10, fontWeight: '800' },
  holdingSymRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  holdingSym: { color: Theme.textPrimary, fontSize: 13, fontWeight: '800' },
  liqTag: { borderWidth: 1, borderRadius: 4, paddingHorizontal: 4, paddingVertical: 1 },
  liqTagText: { fontSize: 8.5, fontWeight: '800' },
  holdingSub: { color: Theme.textSecondary, fontSize: 10.5, marginTop: 2 },
  holdingVal: { color: Theme.textPrimary, fontSize: 13, fontWeight: '800' },
  holdingUpnl: { color: Theme.textSecondary, fontSize: 10, marginTop: 2 },
  holdingActions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    paddingTop: 6,
    borderTopWidth: 1,
    borderColor: Theme.borderSubtle,
  },
  holdingShare: { color: Theme.textMuted, fontSize: 10 },
  miniBtn: {
    backgroundColor: Theme.bgSurface,
    borderWidth: 1,
    borderColor: Theme.borderStrong,
    borderRadius: 6,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  miniBtnJup: { borderColor: Theme.pos },
  miniBtnText: { color: Theme.textPrimary, fontSize: 10.5, fontWeight: '700' },
  allocBar: {
    height: 12,
    borderRadius: 6,
    overflow: 'hidden',
    flexDirection: 'row',
    backgroundColor: Theme.bgElevated,
  },
  warnBox: {
    borderWidth: 1,
    borderColor: Theme.warn,
    borderRadius: 8,
    padding: 9,
  },
  warnText: { color: Theme.warn, fontSize: 11, fontWeight: '600' },
  allocRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: Theme.bgElevated,
    borderWidth: 1,
    borderColor: Theme.borderSubtle,
    borderRadius: 7,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  allocLeft: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  allocDot: { width: 8, height: 8, borderRadius: 4 },
  allocSym: { color: Theme.textPrimary, fontSize: 12, fontWeight: '700' },
  allocRight: { color: Theme.textSecondary, fontSize: 11.5 },
  allocPct: { color: Theme.textPrimary, fontWeight: '800' },
  tradeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Theme.bgElevated,
    borderWidth: 1,
    borderColor: Theme.borderSubtle,
    borderRadius: 7,
    paddingHorizontal: 9,
    paddingVertical: 7,
  },
  tradeKind: { fontSize: 11, fontWeight: '800', width: 36 },
  tradeDesc: { color: Theme.textPrimary, fontSize: 11, flex: 1 },
  tradeDate: { color: Theme.textMuted, fontSize: 10 },
  tradeVol: { color: Theme.textPrimary, fontSize: 11, fontWeight: '700' },
  emptyText: { color: Theme.textSecondary, fontSize: 12, lineHeight: 18 },
})
