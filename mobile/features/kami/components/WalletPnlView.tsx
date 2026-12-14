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
import * as WebBrowser from 'expo-web-browser'
import * as Haptics from 'expo-haptics'
import { Theme } from '@/constants/theme'
import { KamiWalletReport } from '../types'
import { COINGECKO_API_URL, fetchKamiWallet, formatSignedUsd, formatUsdCompact } from '../api'

interface Props {
  connectedWallet: string | null
  onAuditToken: (mint: string) => void
}

function shortAddr(addr: string): string {
  return `${addr.slice(0, 4)}...${addr.slice(-4)}`
}

export function WalletPnlView({ connectedWallet, onAuditToken }: Props) {
  const [addressInput, setAddressInput] = useState(connectedWallet || '')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [report, setReport] = useState<KamiWalletReport | null>(null)

  const abortRef = useRef<AbortController | null>(null)

  const loadWallet = useCallback(async (target: string) => {
    const cleaned = target.trim()
    if (!cleaned) {
      setError('Enter a Solana wallet address or tap Live SKR Trader Demo.')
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
      if (!res.isLiveDemo) {
        setAddressInput(res.walletAddress)
      }
      Haptics.selectionAsync().catch(() => {})
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return
      setError(err instanceof Error ? err.message : 'Unable to fetch CoinGecko Wallet PnL.')
    } finally {
      if (abortRef.current === controller) {
        setLoading(false)
      }
    }
  }, [])

  useEffect(() => {
    if (connectedWallet) {
      setAddressInput(connectedWallet)
      loadWallet(connectedWallet)
    }
    return () => abortRef.current?.abort()
  }, [connectedWallet, loadWallet])

  return (
    <View style={styles.wrap}>
      {/* Wallet Input + Live Demo Trader Shortcut */}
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
            <Text style={styles.primaryBtnText}>Load Wallet PnL</Text>
          </Pressable>
          <Pressable onPress={() => loadWallet('demo')} style={styles.secondaryBtn}>
            <Text style={styles.secondaryBtnText}>Live SKR Trader</Text>
          </Pressable>
        </View>
      </View>

      {loading && (
        <View style={styles.stateBox}>
          <ActivityIndicator color={Theme.textPrimary} />
          <Text style={styles.stateText}>Fetching Solana Wallet PnL & DEX trades via CoinGecko API...</Text>
        </View>
      )}

      {error && !loading && (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>{error}</Text>
        </View>
      )}

      {report && !loading && (
        <View style={styles.card}>
          <View style={styles.headerRow}>
            <View>
              <Text style={styles.walletLabel}>
                {report.isLiveDemo ? 'LIVE SOLANA TRADER (SKR FEED)' : 'SOLANA WALLET PNL'}
              </Text>
              <Text style={styles.walletAddr}>{shortAddr(report.walletAddress)}</Text>
            </View>
            <Pressable onPress={() => WebBrowser.openBrowserAsync(report.links.solscanWallet)}>
              <Text style={styles.linkText}>Solscan ↗</Text>
            </Pressable>
          </View>

          {/* PnL Metrics Grid */}
          <View style={styles.pnlGrid}>
            <View style={styles.pnlCell}>
              <Text style={styles.pnlLabel}>Net PnL</Text>
              <Text
                style={[
                  styles.pnlValue,
                  { color: report.summary.netPnlUsd >= 0 ? Theme.pos : Theme.neg },
                ]}
              >
                {formatSignedUsd(report.summary.netPnlUsd)}
              </Text>
            </View>
            <View style={styles.pnlCell}>
              <Text style={styles.pnlLabel}>Realized PnL</Text>
              <Text
                style={[
                  styles.pnlValue,
                  { color: report.summary.realizedPnlUsd >= 0 ? Theme.pos : Theme.neg },
                ]}
              >
                {formatSignedUsd(report.summary.realizedPnlUsd)}
              </Text>
            </View>
            <View style={styles.pnlCell}>
              <Text style={styles.pnlLabel}>Unrealized</Text>
              <Text
                style={[
                  styles.pnlValue,
                  { color: report.summary.unrealizedPnlUsd >= 0 ? Theme.pos : Theme.neg },
                ]}
              >
                {formatSignedUsd(report.summary.unrealizedPnlUsd)}
              </Text>
            </View>
            <View style={styles.pnlCell}>
              <Text style={styles.pnlLabel}>Tokens Traded</Text>
              <Text style={styles.pnlValue}>{report.summary.totalTokensTraded}</Text>
            </View>
          </View>

          {/* Top Traded Tokens — 1-Tap KAMI Risk Audit */}
          {report.tokens.length > 0 ? (
            <View style={styles.listSection}>
              <Text style={styles.sectionTitle}>TOP TRADED TOKENS · TAP TO AUDIT RISK</Text>
              {report.tokens.slice(0, 6).map((tok) => (
                <Pressable
                  key={tok.mint}
                  onPress={() => onAuditToken(tok.mint)}
                  style={styles.tokenRow}
                >
                  <View style={styles.tokenLeft}>
                    <Text style={styles.tokenSym}>{tok.symbol}</Text>
                    <Text style={styles.tokenMeta}>
                      Vol {formatUsdCompact(tok.volumeUsd)} · {tok.tradeCount} trades
                    </Text>
                  </View>
                  <View style={styles.tokenRight}>
                    <Text
                      style={[
                        styles.tokenPnl,
                        { color: tok.netPnlUsd >= 0 ? Theme.pos : Theme.neg },
                      ]}
                    >
                      {formatSignedUsd(tok.netPnlUsd)}
                    </Text>
                    <Text style={styles.auditCta}>Audit →</Text>
                  </View>
                </Pressable>
              ))}
            </View>
          ) : (
            <Text style={styles.emptyText}>
              No indexed DEX trades for this wallet yet (e.g. fresh Devnet Fake Wallet). Tap &quot;Live SKR Trader&quot; above to inspect an active Solana trader.
            </Text>
          )}

          {/* Recent DEX Trades */}
          {report.recentTrades.length > 0 && (
            <View style={styles.listSection}>
              <Text style={styles.sectionTitle}>RECENT SOLANA DEX TRADES</Text>
              {report.recentTrades.slice(0, 4).map((tr, i) => (
                <View key={`${tr.txHash}-${i}`} style={styles.tradeRow}>
                  <Text
                    style={[
                      styles.tradeKind,
                      { color: tr.kind === 'BUY' ? Theme.pos : Theme.neg },
                    ]}
                  >
                    {tr.kind}
                  </Text>
                  <Text style={styles.tradeDex}>{tr.dex}</Text>
                  <Text style={styles.tradeVol}>${tr.volumeUsd.toFixed(2)}</Text>
                  {tr.solscanTxUrl && (
                    <Pressable onPress={() => WebBrowser.openBrowserAsync(tr.solscanTxUrl!)}>
                      <Text style={styles.linkText}>Tx ↗</Text>
                    </Pressable>
                  )}
                </View>
              ))}
            </View>
          )}

          <Pressable
            onPress={() => WebBrowser.openBrowserAsync(report.links.coingeckoApi || COINGECKO_API_URL)}
            style={styles.cgRow}
          >
            <View style={styles.cgDot} />
            <Text style={styles.cgText}>{report.attribution} (Zero-RPC Wallet API) ↗</Text>
          </Pressable>
        </View>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  wrap: {
    gap: 12,
  },
  searchCard: {
    backgroundColor: Theme.bgSurface,
    borderWidth: 1,
    borderColor: Theme.borderSubtle,
    borderRadius: 12,
    padding: 12,
    gap: 10,
  },
  input: {
    backgroundColor: Theme.bgElevated,
    borderWidth: 1,
    borderColor: Theme.borderStrong,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 11,
    color: Theme.textPrimary,
    fontSize: 13,
  },
  btnRow: {
    flexDirection: 'row',
    gap: 8,
  },
  primaryBtn: {
    flex: 1,
    backgroundColor: Theme.textPrimary,
    borderRadius: 8,
    paddingVertical: 11,
    alignItems: 'center',
  },
  primaryBtnText: {
    color: Theme.bgCanvas,
    fontSize: 13,
    fontWeight: '800',
  },
  secondaryBtn: {
    backgroundColor: Theme.bgElevated,
    borderWidth: 1,
    borderColor: Theme.borderStrong,
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 11,
    alignItems: 'center',
  },
  secondaryBtnText: {
    color: Theme.textPrimary,
    fontSize: 12,
    fontWeight: '700',
  },
  stateBox: {
    backgroundColor: Theme.bgSurface,
    borderWidth: 1,
    borderColor: Theme.borderSubtle,
    borderRadius: 12,
    padding: 20,
    alignItems: 'center',
    gap: 10,
  },
  stateText: {
    color: Theme.textSecondary,
    fontSize: 13,
    textAlign: 'center',
  },
  errorBox: {
    backgroundColor: Theme.bgSurface,
    borderWidth: 1,
    borderColor: Theme.neg,
    borderRadius: 10,
    padding: 12,
  },
  errorText: {
    color: Theme.neg,
    fontSize: 13,
    fontWeight: '600',
  },
  card: {
    backgroundColor: Theme.bgSurface,
    borderWidth: 1,
    borderColor: Theme.borderSubtle,
    borderRadius: 12,
    padding: 16,
    gap: 14,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  walletLabel: {
    color: Theme.textMuted,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.8,
  },
  walletAddr: {
    color: Theme.textPrimary,
    fontSize: 17,
    fontWeight: '800',
    marginTop: 2,
  },
  linkText: {
    color: Theme.textSecondary,
    fontSize: 12,
    fontWeight: '600',
    textDecorationLine: 'underline',
  },
  pnlGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  pnlCell: {
    width: '48%',
    backgroundColor: Theme.bgElevated,
    borderWidth: 1,
    borderColor: Theme.borderSubtle,
    borderRadius: 8,
    padding: 10,
  },
  pnlLabel: {
    color: Theme.textMuted,
    fontSize: 11,
  },
  pnlValue: {
    color: Theme.textPrimary,
    fontSize: 15,
    fontWeight: '800',
    marginTop: 2,
  },
  listSection: {
    gap: 8,
  },
  sectionTitle: {
    color: Theme.textMuted,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.8,
  },
  tokenRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: Theme.bgElevated,
    borderWidth: 1,
    borderColor: Theme.borderSubtle,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  tokenLeft: {
    gap: 2,
  },
  tokenSym: {
    color: Theme.textPrimary,
    fontSize: 14,
    fontWeight: '700',
  },
  tokenMeta: {
    color: Theme.textMuted,
    fontSize: 11,
  },
  tokenRight: {
    alignItems: 'flex-end',
    gap: 2,
  },
  tokenPnl: {
    fontSize: 13,
    fontWeight: '700',
  },
  auditCta: {
    color: Theme.textSecondary,
    fontSize: 11,
    fontWeight: '700',
  },
  emptyText: {
    color: Theme.textSecondary,
    fontSize: 12,
    lineHeight: 18,
  },
  tradeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderColor: Theme.borderSubtle,
  },
  tradeKind: {
    fontSize: 12,
    fontWeight: '800',
    width: 44,
  },
  tradeDex: {
    color: Theme.textSecondary,
    fontSize: 12,
    flex: 1,
  },
  tradeVol: {
    color: Theme.textPrimary,
    fontSize: 12,
    fontWeight: '700',
    marginRight: 10,
  },
  cgRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingTop: 6,
  },
  cgDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: Theme.pos,
  },
  cgText: {
    color: Theme.textSecondary,
    fontSize: 11,
    fontWeight: '600',
    textDecorationLine: 'underline',
  },
})
