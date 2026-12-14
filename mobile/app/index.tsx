import React, { useCallback, useEffect, useRef, useState } from 'react'
import {
  ActivityIndicator,
  Keyboard,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import * as Haptics from 'expo-haptics'
import * as Linking from 'expo-linking'
import * as WebBrowser from 'expo-web-browser'
import Clipboard from '@react-native-clipboard/clipboard'
import { useMobileWallet } from '@wallet-ui/react-native-web3js'
import { useNetwork } from '@/features/network/use-network'
import { Theme } from '@/constants/theme'
import { AuditAmount, KamiTabMode, KamiVerdict } from '@/features/kami/types'
import {
  COINGECKO_API_URL,
  DEFAULT_PRESETS,
  fetchKamiAudit,
  parseSharedInput,
} from '@/features/kami/api'
import { checkSeekerGenesisToken } from '@/features/kami/seeker'
import { VerdictCard } from '@/features/kami/components/VerdictCard'
import { SafeAlternativeCard } from '@/features/kami/components/SafeAlternativeCard'
import { AntiImpulseButton } from '@/features/kami/components/AntiImpulseButton'
import { QrScannerModal } from '@/features/kami/components/QrScannerModal'
import { WalletPnlView } from '@/features/kami/components/WalletPnlView'

function shortPubkey(pk: string): string {
  return `${pk.slice(0, 4)}...${pk.slice(-4)}`
}

export default function KamiHomeScreen() {
  const { account, connect, disconnect } = useMobileWallet()
  const { networks, selectedNetwork, setSelectedNetwork } = useNetwork()

  const [tabMode, setTabMode] = useState<KamiTabMode>('scanner')
  const [query, setQuery] = useState('')
  const [amount, setAmount] = useState<AuditAmount>(100)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [verdict, setVerdict] = useState<KamiVerdict | null>(null)
  const [qrVisible, setQrVisible] = useState(false)
  const [seekerVerified, setSeekerVerified] = useState(false)
  const [walletBusy, setWalletBusy] = useState(false)

  const abortRef = useRef<AbortController | null>(null)
  const reqSeqRef = useRef(0)

  // Cleanup any in-flight audit request on unmount
  useEffect(() => {
    return () => abortRef.current?.abort()
  }, [])

  // Check Seeker Genesis Token (SGT) whenever wallet connects
  useEffect(() => {
    let active = true
    if (!account?.publicKey) {
      setSeekerVerified(false)
      return
    }
    checkSeekerGenesisToken(account.publicKey).then((hasSgt) => {
      if (active) setSeekerVerified(hasSgt)
    })
    return () => {
      active = false
    }
  }, [account?.publicKey])

  const runAudit = useCallback(
    async (rawInput: string, targetAmount: AuditAmount = amount) => {
      const cleaned = parseSharedInput(rawInput)
      if (!cleaned) {
        setError('Type a token name ("gold", "dollar", "SKR"), paste a link, or scan a QR.')
        return
      }
      Keyboard.dismiss()
      setTabMode('scanner')
      setQuery(rawInput)
      setError(null)

      // Cancel previous in-flight request to prevent race-condition overwrites
      abortRef.current?.abort()
      const controller = new AbortController()
      abortRef.current = controller
      const seq = ++reqSeqRef.current
      setLoading(true)

      try {
        const res = await fetchKamiAudit(cleaned, targetAmount, controller.signal)
        if (seq !== reqSeqRef.current) return
        setVerdict(res)

        if (res.tier === 'RED') {
          await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error)
          setTimeout(() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => {})
          }, 180)
        } else if (res.tier === 'YELLOW') {
          await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning)
        } else {
          await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
        }
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') return
        if (seq !== reqSeqRef.current) return
        setError(err instanceof Error ? err.message : 'Unable to audit token right now.')
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {})
      } finally {
        if (seq === reqSeqRef.current) {
          setLoading(false)
        }
      }
    },
    [amount],
  )

  // Listen for incoming deep links (kami://audit?q=...) or shared URLs
  useEffect(() => {
    function handleIncomingUrl(url: string | null) {
      if (!url) return
      const parsed = Linking.parse(url)
      const qParam = typeof parsed.queryParams?.q === 'string' ? parsed.queryParams.q : null
      const target = qParam || parseSharedInput(url)
      if (target && target !== 'kami') {
        runAudit(target, amount)
      }
    }

    Linking.getInitialURL().then(handleIncomingUrl).catch(() => {})
    const sub = Linking.addEventListener('url', (event) => handleIncomingUrl(event.url))
    return () => sub.remove()
  }, [amount, runAudit])

  async function handleWalletToggle() {
    if (walletBusy) return
    setWalletBusy(true)
    try {
      if (account) {
        await disconnect()
      } else {
        await connect()
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {})
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Wallet connection failed')
    } finally {
      setWalletBusy(false)
    }
  }

  function handleCycleNetwork() {
    const idx = networks.findIndex((n) => n.id === selectedNetwork.id)
    const next = networks[(idx + 1) % networks.length]
    if (next) {
      setSelectedNetwork(next)
      Haptics.selectionAsync().catch(() => {})
    }
  }

  async function handlePasteClipboard() {
    try {
      const text = await Clipboard.getString()
      if (!text?.trim()) {
        setError('Clipboard is empty. Copy any Solana address or link first.')
        return
      }
      runAudit(text.trim(), amount)
    } catch {
      setError('Could not read clipboard.')
    }
  }

  function handleChangeAmount(nextAmount: AuditAmount) {
    setAmount(nextAmount)
    Haptics.selectionAsync().catch(() => {})
    if (verdict) {
      runAudit(verdict.mint, nextAmount)
    }
  }

  const connectedPubkey = account ? account.publicKey.toBase58() : null

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        {/* Top Bar: Brand + Network + MWA Wallet */}
        <View style={styles.header}>
          <View>
            <View style={styles.brandRow}>
              <Text style={styles.brand}>KAMI</Text>
              {seekerVerified && (
                <View style={styles.sgtBadge}>
                  <Text style={styles.sgtBadgeText}>Seeker Verified</Text>
                </View>
              )}
            </View>
            <Text style={styles.tagline}>Scan before you buy on Solana</Text>
          </View>

          <View style={styles.headerActions}>
            <Pressable onPress={handleCycleNetwork} style={styles.netPill}>
              <Text style={styles.netPillText}>{selectedNetwork.label}</Text>
            </Pressable>
            <Pressable onPress={handleWalletToggle} disabled={walletBusy} style={styles.walletPill}>
              <Text style={styles.walletPillText}>
                {walletBusy ? '...' : connectedPubkey ? shortPubkey(connectedPubkey) : 'Connect'}
              </Text>
            </Pressable>
          </View>
        </View>

        {/* Minimal 2-Mode Switch: Token Scanner | Wallet PnL */}
        <View style={styles.modeSwitch}>
          <Pressable
            onPress={() => setTabMode('scanner')}
            style={[styles.modeTab, tabMode === 'scanner' && styles.modeTabActive]}
          >
            <Text style={[styles.modeTabText, tabMode === 'scanner' && styles.modeTabTextActive]}>
              Token Scanner
            </Text>
          </Pressable>
          <Pressable
            onPress={() => setTabMode('wallet')}
            style={[styles.modeTab, tabMode === 'wallet' && styles.modeTabActive]}
          >
            <Text style={[styles.modeTabText, tabMode === 'wallet' && styles.modeTabTextActive]}>
              Wallet PnL
            </Text>
          </Pressable>
        </View>

        {tabMode === 'wallet' ? (
          <WalletPnlView
            connectedWallet={connectedPubkey}
            onAuditToken={(mint) => runAudit(mint, amount)}
          />
        ) : (
          <>
            {/* Single Search Input + Native Mobile Actions (QR & Paste) */}
            <View style={styles.searchCard}>
              <TextInput
                value={query}
                onChangeText={setQuery}
                onSubmitEditing={() => runAudit(query, amount)}
                placeholder='Try "gold", "dollar", "SKR" or paste link...'
                placeholderTextColor={Theme.textMuted}
                autoCapitalize="none"
                autoCorrect={false}
                returnKeyType="search"
                style={styles.input}
              />
              <View style={styles.actionRow}>
                <Pressable onPress={() => runAudit(query, amount)} style={styles.auditBtn}>
                  <Text style={styles.auditBtnText}>Check Token</Text>
                </Pressable>
                <Pressable onPress={() => setQrVisible(true)} style={styles.iconBtn}>
                  <Text style={styles.iconBtnText}>Scan QR</Text>
                </Pressable>
                <Pressable onPress={handlePasteClipboard} style={styles.iconBtn}>
                  <Text style={styles.iconBtnText}>Paste</Text>
                </Pressable>
              </View>
            </View>

            {/* 4 Instant 1-Tap Presets */}
            <View style={styles.presetsSection}>
              <Text style={styles.sectionLabel}>INSTANT LIVE CHECKS</Text>
              <View style={styles.presetsGrid}>
                {DEFAULT_PRESETS.map((preset) => (
                  <Pressable
                    key={preset.id}
                    onPress={() => runAudit(preset.query, amount)}
                    style={styles.presetChip}
                  >
                    <View style={styles.presetTop}>
                      <View
                        style={[
                          styles.presetDot,
                          { backgroundColor: preset.expectedTier === 'RED' ? Theme.neg : Theme.pos },
                        ]}
                      />
                      <Text style={styles.presetLabel}>{preset.label}</Text>
                    </View>
                    <Text style={styles.presetSub}>{preset.subtitle}</Text>
                  </Pressable>
                ))}
              </View>
            </View>

            {/* Loading / Error */}
            {loading && (
              <View style={styles.stateBox}>
                <ActivityIndicator color={Theme.textPrimary} />
                <Text style={styles.stateText}>
                  Auditing live liquidity, holders & security via CoinGecko...
                </Text>
              </View>
            )}

            {error && !loading && (
              <View style={styles.errorBox}>
                <Text style={styles.errorText}>{error}</Text>
              </View>
            )}

            {/* Live Verdict + Safe Alternative + Anti-Impulse MWA Sign */}
            {verdict && !loading && (
              <View style={styles.verdictStack}>
                <VerdictCard
                  verdict={verdict}
                  amount={amount}
                  onChangeAmount={handleChangeAmount}
                  seekerVerified={seekerVerified}
                />
                {verdict.safeAlternative && (
                  <SafeAlternativeCard
                    alternative={verdict.safeAlternative}
                    onSelect={(mint) => runAudit(mint, amount)}
                  />
                )}
                <AntiImpulseButton verdict={verdict} />
              </View>
            )}
          </>
        )}

        {/* Clickable Official CoinGecko Attribution Footer */}
        <Pressable
          onPress={() => WebBrowser.openBrowserAsync(COINGECKO_API_URL)}
          style={styles.footer}
        >
          <View style={styles.footerDot} />
          <Text style={styles.footerText}>
            Data powered by CoinGecko API ↗ · Built for Solana Seeker
          </Text>
        </Pressable>
      </ScrollView>

      <QrScannerModal
        visible={qrVisible}
        onClose={() => setQrVisible(false)}
        onScanned={(data) => {
          setQrVisible(false)
          runAudit(data, amount)
        }}
      />
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: Theme.bgCanvas,
  },
  scroll: {
    padding: 16,
    gap: 14,
    paddingBottom: 40,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  brand: {
    color: Theme.textPrimary,
    fontSize: 24,
    fontWeight: '900',
    letterSpacing: 1.5,
  },
  sgtBadge: {
    borderWidth: 1,
    borderColor: Theme.pos,
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  sgtBadgeText: {
    color: Theme.pos,
    fontSize: 10,
    fontWeight: '700',
  },
  tagline: {
    color: Theme.textSecondary,
    fontSize: 12,
    marginTop: 2,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  netPill: {
    borderWidth: 1,
    borderColor: Theme.borderStrong,
    backgroundColor: Theme.bgSurface,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  netPillText: {
    color: Theme.textSecondary,
    fontSize: 12,
    fontWeight: '600',
  },
  walletPill: {
    backgroundColor: Theme.textPrimary,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  walletPillText: {
    color: Theme.bgCanvas,
    fontSize: 12,
    fontWeight: '800',
  },
  modeSwitch: {
    flexDirection: 'row',
    backgroundColor: Theme.bgSurface,
    borderWidth: 1,
    borderColor: Theme.borderSubtle,
    borderRadius: 10,
    padding: 4,
    gap: 4,
  },
  modeTab: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 7,
    alignItems: 'center',
  },
  modeTabActive: {
    backgroundColor: Theme.bgElevated,
    borderWidth: 1,
    borderColor: Theme.borderStrong,
  },
  modeTabText: {
    color: Theme.textSecondary,
    fontSize: 12,
    fontWeight: '700',
  },
  modeTabTextActive: {
    color: Theme.textPrimary,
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
    fontSize: 14,
  },
  actionRow: {
    flexDirection: 'row',
    gap: 8,
  },
  auditBtn: {
    flex: 1,
    backgroundColor: Theme.textPrimary,
    borderRadius: 8,
    paddingVertical: 11,
    alignItems: 'center',
  },
  auditBtnText: {
    color: Theme.bgCanvas,
    fontSize: 13,
    fontWeight: '800',
  },
  iconBtn: {
    backgroundColor: Theme.bgElevated,
    borderWidth: 1,
    borderColor: Theme.borderStrong,
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 11,
    alignItems: 'center',
  },
  iconBtnText: {
    color: Theme.textPrimary,
    fontSize: 13,
    fontWeight: '700',
  },
  presetsSection: {
    gap: 8,
  },
  sectionLabel: {
    color: Theme.textMuted,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1,
  },
  presetsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  presetChip: {
    width: '48.5%',
    backgroundColor: Theme.bgSurface,
    borderWidth: 1,
    borderColor: Theme.borderSubtle,
    borderRadius: 10,
    padding: 11,
    gap: 3,
  },
  presetTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  presetDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  presetLabel: {
    color: Theme.textPrimary,
    fontSize: 14,
    fontWeight: '700',
  },
  presetSub: {
    color: Theme.textSecondary,
    fontSize: 11,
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
  verdictStack: {
    gap: 12,
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
    paddingTop: 10,
  },
  footerDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: Theme.pos,
  },
  footerText: {
    color: Theme.textSecondary,
    fontSize: 11,
    fontWeight: '600',
    textDecorationLine: 'underline',
  },
})
