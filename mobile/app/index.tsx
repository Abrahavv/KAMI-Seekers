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
import { Image } from 'expo-image'
import AsyncStorage from '@react-native-async-storage/async-storage'
import * as Haptics from 'expo-haptics'
import * as Linking from 'expo-linking'
import * as WebBrowser from 'expo-web-browser'
import Clipboard from '@react-native-clipboard/clipboard'
import { useMobileWallet } from '@wallet-ui/react-native-web3js'
import { useNetwork } from '@/features/network/use-network'
import { Theme, tierColor } from '@/constants/theme'
import {
  AuditAmount,
  JudgePreset,
  KamiTabMode,
  KamiVerdict,
  RecentScanItem,
} from '@/features/kami/types'
import {
  COINGECKO_API_URL,
  DEFAULT_PRESETS,
  fetchKamiAudit,
  fetchKamiPresets,
  formatTokenPrice,
  formatUsdCompact,
  parseSharedInput,
} from '@/features/kami/api'
import { checkSeekerGenesisToken } from '@/features/kami/seeker'
import { VerdictCard } from '@/features/kami/components/VerdictCard'
import { SafeAlternativeCard } from '@/features/kami/components/SafeAlternativeCard'
import { AntiImpulseButton } from '@/features/kami/components/AntiImpulseButton'
import { QrScannerModal } from '@/features/kami/components/QrScannerModal'
import { WalletPnlView } from '@/features/kami/components/WalletPnlView'

const RECENT_SCANS_KEY = 'kami:recent-scans:v1'

const TARGETSFI_LOGO = require('@/assets/images/targetsfi-logo.png')
const COINGECKO_LOGO = require('@/assets/images/coingecko-logo.svg')
const SOLANA_LOGO = require('@/assets/images/solana-logo.svg')

function shortPubkey(pk: string): string {
  return `${pk.slice(0, 4)}...${pk.slice(-4)}`
}

export default function KamiHomeScreen() {
  const { account, connect, disconnect } = useMobileWallet()
  const { networks, selectedNetwork, setSelectedNetwork } = useNetwork()

  const [tabMode, setTabMode] = useState<KamiTabMode>('scanner')
  const [query, setQuery] = useState('')
  const [amount, setAmount] = useState<AuditAmount>(100)
  const [presets, setPresets] = useState<JudgePreset[]>(DEFAULT_PRESETS)
  const [recentScans, setRecentScans] = useState<RecentScanItem[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [verdict, setVerdict] = useState<KamiVerdict | null>(null)
  const [qrVisible, setQrVisible] = useState(false)
  const [verifiedSgtPubkey, setVerifiedSgtPubkey] = useState<string | null>(null)
  const [walletBusy, setWalletBusy] = useState(false)

  const abortRef = useRef<AbortController | null>(null)
  const reqSeqRef = useRef(0)
  const initialUrlHandledRef = useRef(false)

  // Boot live presets & persisted recent scans
  useEffect(() => {
    fetchKamiPresets().then(setPresets).catch(() => {})
    AsyncStorage.getItem(RECENT_SCANS_KEY)
      .then((raw) => {
        if (raw) {
          const parsed = JSON.parse(raw)
          if (Array.isArray(parsed)) setRecentScans(parsed.slice(0, 5))
        }
      })
      .catch(() => {})

    return () => abortRef.current?.abort()
  }, [])

  // Check Seeker Genesis Token (SGT) whenever wallet connects
  useEffect(() => {
    let active = true
    if (!account?.publicKey) return
    const pkStr = account.publicKey.toBase58()
    checkSeekerGenesisToken(account.publicKey).then((hasSgt) => {
      if (active) setVerifiedSgtPubkey(hasSgt ? pkStr : null)
    })
    return () => {
      active = false
    }
  }, [account?.publicKey])

  const persistRecentScan = useCallback((v: KamiVerdict) => {
    setRecentScans((prev) => {
      const next: RecentScanItem[] = [
        { mint: v.mint, symbol: v.symbol, score: v.score, tier: v.tier },
        ...prev.filter((item) => item.mint !== v.mint),
      ].slice(0, 5)
      AsyncStorage.setItem(RECENT_SCANS_KEY, JSON.stringify(next)).catch(() => {})
      return next
    })
  }, [])

  const runAudit = useCallback(
    async (rawInput: string, targetAmount: AuditAmount = amount) => {
      const cleaned = parseSharedInput(rawInput)
      if (!cleaned) {
        setError('Type a token name ("gold", "dollar", "SKR"), paste a link, or scan a QR.')
        return
      }
      Keyboard.dismiss()
      setTabMode('scanner')
      if (cleaned.length < 28) setQuery(rawInput)
      setError(null)

      abortRef.current?.abort()
      const controller = new AbortController()
      abortRef.current = controller
      const seq = ++reqSeqRef.current
      setLoading(true)

      try {
        const res = await fetchKamiAudit(cleaned, targetAmount, controller.signal)
        if (seq !== reqSeqRef.current) return
        setVerdict(res)
        setQuery(`${res.symbol} (${res.mint.slice(0, 4)}...${res.mint.slice(-4)})`)
        persistRecentScan(res)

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
    [amount, persistRecentScan],
  )

  // Listen for incoming deep links (kami://audit?q=...) or shared URLs
  useEffect(() => {
    function handleIncomingUrl(url: string | null) {
      if (!url) return
      const parsed = Linking.parse(url)
      const qParam = typeof parsed.queryParams?.q === 'string' ? parsed.queryParams.q : null
      const target = qParam || parseSharedInput(url)
      if (target && target !== 'kami' && !/^https?:\/\/localhost/i.test(url)) {
        runAudit(target, amount)
      }
    }

    if (!initialUrlHandledRef.current) {
      initialUrlHandledRef.current = true
      Linking.getInitialURL().then(handleIncomingUrl).catch(() => {})
    }
    const sub = Linking.addEventListener('url', (event) => handleIncomingUrl(event.url))
    return () => sub.remove()
  }, [amount, runAudit])

  async function handleWalletToggle() {
    if (walletBusy) return
    setWalletBusy(true)
    try {
      if (account) {
        await disconnect()
        setVerifiedSgtPubkey(null)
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
    if (nextAmount === amount && verdict?.amountUsd === nextAmount) return
    setAmount(nextAmount)
    Haptics.selectionAsync().catch(() => {})
    if (verdict) {
      runAudit(verdict.mint, nextAmount)
    }
  }

  function handleCheckSubmit() {
    const trimmed = query.trim()
    if (verdict && trimmed.startsWith(`${verdict.symbol} (`)) {
      runAudit(verdict.mint, amount)
      return
    }
    runAudit(trimmed, amount)
  }

  const connectedPubkey = account ? account.publicKey.toBase58() : null
  const seekerVerified = Boolean(connectedPubkey && verifiedSgtPubkey === connectedPubkey)

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        {/* Clean Single-Logo Header: TargetsFi + KAMI + Wallet */}
        <View style={styles.header}>
          <View style={styles.brandLeft}>
            <View style={styles.logoWrap}>
              <Image source={TARGETSFI_LOGO} style={styles.brandLogo} contentFit="contain" />
            </View>
            <View style={styles.brandTextWrap}>
              <View style={styles.brandRow}>
                <Text style={styles.brand}>KAMI</Text>
                {seekerVerified && (
                  <View style={styles.sgtBadge}>
                    <Text style={styles.sgtBadgeText}>Seeker Verified</Text>
                  </View>
                )}
              </View>
              <Text style={styles.tagline} numberOfLines={1}>
                by TargetsFi · Pre-Trade & Wallet Firewall
              </Text>
            </View>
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

        {/* 2-Mode Switch: Token Scanner | Wallet Portfolio */}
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
              Wallet Portfolio
            </Text>
          </Pressable>
        </View>

        {tabMode === 'wallet' ? (
          <WalletPnlView
            key={connectedPubkey ?? 'demo'}
            connectedWallet={connectedPubkey}
            amount={amount}
            onChangeAmount={(nextAmt) => setAmount(nextAmt)}
            onAuditToken={(mint, auditAmt) => {
              const targetAmt = auditAmt ?? amount
              if (targetAmt !== amount) setAmount(targetAmt)
              runAudit(mint, targetAmt)
            }}
          />
        ) : (
          <>
            {/* Search Input + Native Mobile Actions + Recent Scans */}
            <View style={styles.searchCard}>
              <TextInput
                value={query}
                onChangeText={setQuery}
                onSubmitEditing={handleCheckSubmit}
                placeholder='Paste Solana CA, DexScreener link, or "gold", "SKR"...'
                placeholderTextColor={Theme.textMuted}
                autoCapitalize="none"
                autoCorrect={false}
                returnKeyType="search"
                style={styles.input}
              />
              <View style={styles.actionRow}>
                <Pressable onPress={handleCheckSubmit} style={styles.auditBtn}>
                  <Text style={styles.auditBtnText}>Audit Token</Text>
                </Pressable>
                <Pressable onPress={() => setQrVisible(true)} style={styles.iconBtn}>
                  <Text style={styles.iconBtnText}>Scan QR</Text>
                </Pressable>
                <Pressable onPress={handlePasteClipboard} style={styles.iconBtn}>
                  <Text style={styles.iconBtnText}>Paste</Text>
                </Pressable>
              </View>

              {recentScans.length > 0 && (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.recentStrip}
                >
                  {recentScans.map((item) => (
                    <Pressable
                      key={item.mint}
                      onPress={() => runAudit(item.mint, amount)}
                      style={styles.recentPill}
                    >
                      <View
                        style={[styles.recentDot, { backgroundColor: tierColor(item.tier) }]}
                      />
                      <Text style={styles.recentText}>
                        {item.symbol} · {item.score}
                      </Text>
                    </Pressable>
                  ))}
                </ScrollView>
              )}
            </View>

            {/* 4 Live Market Intelligence Presets */}
            <View style={styles.presetsSection}>
              <View style={styles.sectionHeaderRow}>
                <Text style={styles.sectionLabel}>LIVE MARKET INTELLIGENCE</Text>
                <Text style={styles.sectionHint}>Tap to audit</Text>
              </View>
              <View style={styles.presetsGrid}>
                {presets.map((preset) => (
                  <PresetCard
                    key={preset.id}
                    preset={preset}
                    onPress={() => runAudit(preset.query, amount)}
                  />
                ))}
              </View>
            </View>

            {loading && (
              <View style={styles.stateBox}>
                <ActivityIndicator color={Theme.textPrimary} />
                <Text style={styles.stateText}>
                  Auditing live CoinGecko liquidity, S_max ladder, σ√Δt volatility & DEX tape...
                </Text>
              </View>
            )}

            {error && !loading && (
              <View style={styles.errorBox}>
                <Text style={styles.errorText}>{error}</Text>
              </View>
            )}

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
                    amount={verdict.amountUsd}
                    onSelect={(mint) => runAudit(mint, verdict.amountUsd)}
                  />
                )}
                <AntiImpulseButton
                  key={`${verdict.mint}:${verdict.amountUsd}:${verdict.score}`}
                  verdict={verdict}
                />
              </View>
            )}
          </>
        )}

        {/* Official Clickable CoinGecko API Attribution + Solana Brand Footer */}
        <View style={styles.unifiedFooter}>
          <Pressable
            onPress={() => WebBrowser.openBrowserAsync(COINGECKO_API_URL)}
            style={styles.footerBrand}
          >
            <Image source={COINGECKO_LOGO} style={styles.cgLogo} contentFit="contain" />
            <Text style={styles.footerLabel}>Data powered by CoinGecko API ↗</Text>
          </Pressable>

          <View style={styles.footerBrand}>
            <Text style={styles.footerLabel}>Built on</Text>
            <Image source={SOLANA_LOGO} style={styles.solLogo} contentFit="contain" />
          </View>
        </View>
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

function PresetCard({ preset, onPress }: { preset: JudgePreset; onPress: () => void }) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null)
  const imgErr = Boolean(preset.imageUrl && failedUrl === preset.imageUrl)
  const isRed = preset.expectedTier === 'RED'
  const subText =
    preset.priceUsd != null
      ? `${formatTokenPrice(preset.priceUsd)} · TVL ${formatUsdCompact(preset.reserveUsd || 0)}`
      : preset.subtitle

  return (
    <Pressable onPress={onPress} style={styles.presetChip}>
      {preset.imageUrl && !imgErr ? (
        <Image
          source={{ uri: preset.imageUrl }}
          style={styles.presetIcon}
          contentFit="cover"
          onError={() => setFailedUrl(preset.imageUrl ?? null)}
        />
      ) : (
        <View
          style={[
            styles.presetFallback,
            { borderColor: isRed ? Theme.neg : Theme.borderStrong },
          ]}
        >
          <Text
            style={[styles.presetFallbackText, { color: isRed ? Theme.neg : Theme.textPrimary }]}
          >
            {isRed ? '!' : preset.label.slice(0, 2)}
          </Text>
        </View>
      )}

      <View style={styles.presetBody}>
        <View style={styles.presetTop}>
          <View style={styles.presetNameWrap}>
            <View
              style={[styles.presetDot, { backgroundColor: isRed ? Theme.neg : Theme.pos }]}
            />
            <Text style={styles.presetLabel} numberOfLines={1}>
              {preset.label}
            </Text>
          </View>
          {preset.change24hPct != null && (
            <Text
              style={[
                styles.presetChg,
                { color: preset.change24hPct >= 0 ? Theme.pos : Theme.neg },
              ]}
            >
              {preset.change24hPct >= 0 ? '+' : ''}
              {preset.change24hPct}%
            </Text>
          )}
        </View>
        <Text style={styles.presetSub} numberOfLines={1}>
          {subText}
        </Text>
      </View>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Theme.bgCanvas },
  scroll: { padding: 14, gap: 12, paddingBottom: 36 },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  brandLeft: { flexDirection: 'row', alignItems: 'center', gap: 9, flex: 1, minWidth: 0 },
  brandTextWrap: { flex: 1, minWidth: 0 },
  logoWrap: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: Theme.bgElevated,
    borderWidth: 1,
    borderColor: Theme.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandLogo: { width: 24, height: 24, borderRadius: 5 },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  brand: { color: Theme.textPrimary, fontSize: 20, fontWeight: '900', letterSpacing: 1.4 },
  sgtBadge: {
    borderWidth: 1,
    borderColor: Theme.pos,
    borderRadius: 5,
    paddingHorizontal: 5,
    paddingVertical: 1,
  },
  sgtBadgeText: { color: Theme.pos, fontSize: 9.5, fontWeight: '800' },
  tagline: { color: Theme.textSecondary, fontSize: 10.5, marginTop: 2 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  netPill: {
    borderWidth: 1,
    borderColor: Theme.borderStrong,
    backgroundColor: Theme.bgSurface,
    borderRadius: 8,
    paddingHorizontal: 9,
    paddingVertical: 7,
  },
  netPillText: { color: Theme.textSecondary, fontSize: 11.5, fontWeight: '700' },
  walletPill: {
    backgroundColor: Theme.textPrimary,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  walletPillText: { color: Theme.bgCanvas, fontSize: 11.5, fontWeight: '800' },
  modeSwitch: {
    flexDirection: 'row',
    backgroundColor: Theme.bgSurface,
    borderWidth: 1,
    borderColor: Theme.borderSubtle,
    borderRadius: 10,
    padding: 3,
    gap: 4,
  },
  modeTab: { flex: 1, paddingVertical: 8, borderRadius: 7, alignItems: 'center' },
  modeTabActive: {
    backgroundColor: Theme.bgElevated,
    borderWidth: 1,
    borderColor: Theme.borderStrong,
  },
  modeTabText: { color: Theme.textSecondary, fontSize: 12, fontWeight: '700' },
  modeTabTextActive: { color: Theme.textPrimary },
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
    fontSize: 13,
  },
  actionRow: { flexDirection: 'row', gap: 7 },
  auditBtn: {
    flex: 1,
    backgroundColor: Theme.textPrimary,
    borderRadius: 8,
    paddingVertical: 10,
    alignItems: 'center',
  },
  auditBtnText: { color: Theme.bgCanvas, fontSize: 12.5, fontWeight: '800' },
  iconBtn: {
    backgroundColor: Theme.bgElevated,
    borderWidth: 1,
    borderColor: Theme.borderStrong,
    borderRadius: 8,
    paddingHorizontal: 11,
    paddingVertical: 10,
    alignItems: 'center',
  },
  iconBtnText: { color: Theme.textPrimary, fontSize: 12, fontWeight: '700' },
  recentStrip: { flexDirection: 'row', gap: 6, paddingTop: 2 },
  recentPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: Theme.bgElevated,
    borderWidth: 1,
    borderColor: Theme.borderSubtle,
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  recentDot: { width: 6, height: 6, borderRadius: 3 },
  recentText: { color: Theme.textSecondary, fontSize: 10.5, fontWeight: '700' },
  presetsSection: { gap: 7 },
  sectionHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  sectionLabel: { color: Theme.textMuted, fontSize: 10, fontWeight: '700', letterSpacing: 0.9 },
  sectionHint: { color: Theme.textMuted, fontSize: 10 },
  presetsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  presetChip: {
    flexBasis: '46%',
    flexGrow: 1,
    minWidth: 138,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Theme.bgSurface,
    borderWidth: 1,
    borderColor: Theme.borderSubtle,
    borderRadius: 10,
    padding: 10,
  },
  presetBody: { flex: 1, minWidth: 0 },
  presetIcon: { width: 28, height: 28, borderRadius: 14, backgroundColor: Theme.bgElevated },
  presetFallback: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: Theme.bgElevated,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  presetFallbackText: { fontSize: 11, fontWeight: '800' },
  presetTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 4 },
  presetNameWrap: { flexDirection: 'row', alignItems: 'center', gap: 5, flex: 1, minWidth: 0 },
  presetDot: { width: 6, height: 6, borderRadius: 3 },
  presetLabel: { color: Theme.textPrimary, fontSize: 12, fontWeight: '800' },
  presetChg: { fontSize: 10, fontWeight: '700' },
  presetSub: { color: Theme.textSecondary, fontSize: 10, marginTop: 2 },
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
  verdictStack: { gap: 11 },
  unifiedFooter: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
    paddingTop: 10,
    marginTop: 4,
    borderTopWidth: 1,
    borderColor: Theme.borderSubtle,
  },
  footerBrand: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 4 },
  footerLabel: { color: Theme.textSecondary, fontSize: 10.5, fontWeight: '600' },
  cgLogo: { width: 68, height: 15 },
  solLogo: { width: 54, height: 11 },
})
