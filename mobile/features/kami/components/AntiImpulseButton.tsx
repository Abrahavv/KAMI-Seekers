import React, { useEffect, useRef, useState } from 'react'
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native'
import * as Haptics from 'expo-haptics'
import * as WebBrowser from 'expo-web-browser'
import { LAMPORTS_PER_SOL, TransactionMessage, VersionedTransaction } from '@solana/web3.js'
import { createMemoInstruction } from '@solana/spl-memo'
import { useMobileWallet } from '@wallet-ui/react-native-web3js'
import { useNetwork } from '@/features/network/use-network'
import { withRpcRetry, withRpcTimeout } from '@/constants/app-config'
import { Theme } from '@/constants/theme'
import { KamiVerdict } from '../types'
import { buildJupiterSwapUrl, formatTokenQty, requestKamiAttestation } from '../api'
import { buildKamiMemoText } from '../seeker'

interface Props {
  verdict: KamiVerdict
}

const HOLD_MS = 3000
const TICK_MS = 100
const MIN_DEVNET_LAMPORTS = 50_000

function normalizeWalletError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err || '')
  if (/reject|cancel|declin|denied/i.test(raw)) {
    return 'Signature cancelled in wallet.'
  }
  if (/BlockheightExceeded|expired|blockhash not found/i.test(raw)) {
    return 'Transaction blockhash expired before confirmation. Please tap Sign again.'
  }
  if (/disconnect|authorization/i.test(raw)) {
    return 'Wallet session disconnected. Reconnect wallet and retry.'
  }
  return raw || 'Wallet signing cancelled or failed'
}

export function AntiImpulseButton({ verdict }: Props) {
  const { account, connect, connection, signAndSendTransactions } = useMobileWallet()
  const { selectedNetwork, getExplorerUrl } = useNetwork()

  const isRed = verdict.tier === 'RED'
  const isVeto = Boolean(verdict.veto)
  const [holdProgress, setHoldProgress] = useState(0)
  const [unlocked, setUnlocked] = useState(!isRed && !isVeto)
  const [signing, setSigning] = useState(false)
  const [signature, setSignature] = useState<string | null>(null)
  const [gateNotice, setGateNotice] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const elapsedRef = useRef(0)

  const jupUrl =
    verdict.links?.jupiter || buildJupiterSwapUrl(verdict.mint, verdict.amountUsd)
  const estTokens =
    verdict.priceUsd && verdict.priceUsd > 0 && verdict.execution
      ? formatTokenQty(verdict.execution.netOutUsd / verdict.priceUsd)
      : null

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current)
    }
  }, [])

  function startHold() {
    if (unlocked || signing || isVeto) return
    elapsedRef.current = 0
    setHoldProgress(0)
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {})

    timerRef.current = setInterval(() => {
      elapsedRef.current += TICK_MS
      const pct = Math.min(1, elapsedRef.current / HOLD_MS)
      setHoldProgress(pct)

      if (elapsedRef.current % 700 === 0 && pct < 1) {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => {})
      }

      if (pct >= 1) {
        if (timerRef.current) clearInterval(timerRef.current)
        timerRef.current = null
        setUnlocked(true)
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {})
      }
    }, TICK_MS)
  }

  function cancelHold() {
    if (timerRef.current) {
      clearInterval(timerRef.current)
      timerRef.current = null
    }
    if (!unlocked) {
      elapsedRef.current = 0
      setHoldProgress(0)
    }
  }

  async function handleTest403Gate() {
    setError(null)
    setGateNotice(null)
    try {
      const res = await requestKamiAttestation(
        verdict.mint,
        verdict.amountUsd,
        false,
        verdict.attestation?.holdChallenge,
      )
      if (res.status === 403) {
        setGateNotice(`HTTP 403 Enforced: ${res.data.error || 'Server blocked unsafe signing'}`)
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {})
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gate check failed')
    }
  }

  async function handleSignStamp() {
    if (signing) return
    setError(null)
    setSignature(null)
    setGateNotice(null)
    setSigning(true)

    try {
      const attest = await requestKamiAttestation(
        verdict.mint,
        verdict.amountUsd,
        unlocked,
        verdict.attestation?.holdChallenge,
      )
      if (attest.status === 403 || !attest.data.allowed) {
        throw new Error(attest.data.error || 'Blocked by KAMI HTTP 403 Risk Gate')
      }

      const activeAccount = account ?? (await connect())
      if (!activeAccount?.publicKey) {
        throw new Error('Wallet connection returned no public key.')
      }
      const payerKey = activeAccount.publicKey

      if (selectedNetwork.id === 'solana:devnet') {
        try {
          const bal = await withRpcTimeout(
            connection.getBalance(payerKey, 'confirmed'),
            8_000,
            'Devnet balance check',
          )
          if (bal < MIN_DEVNET_LAMPORTS) {
            const dropSig = await withRpcTimeout(
              connection.requestAirdrop(payerKey, Math.round(0.1 * LAMPORTS_PER_SOL)),
              10_000,
              'Devnet airdrop',
            )
            const bh = await withRpcTimeout(
              connection.getLatestBlockhash('confirmed'),
              8_000,
              'Devnet blockhash',
            )
            await withRpcTimeout(
              connection.confirmTransaction({ signature: dropSig, ...bh }, 'confirmed'),
              15_000,
              'Devnet airdrop confirmation',
            )
          }
        } catch {
          // Non-fatal if public Devnet faucet is rate-limited
        }
      }

      const {
        context: { slot: minContextSlot },
        value: latestBlockhash,
      } = await withRpcRetry(
        () =>
          withRpcTimeout(
            connection.getLatestBlockhashAndContext('confirmed'),
            12_000,
            'Solana latest blockhash',
          ),
        1,
      )

      const memoText = attest.data.memoText || buildKamiMemoText(verdict)
      const message = new TransactionMessage({
        payerKey,
        recentBlockhash: latestBlockhash.blockhash,
        instructions: [createMemoInstruction(memoText, [payerKey])],
      }).compileToLegacyMessage()

      const tx = new VersionedTransaction(message)
      const sig = await signAndSendTransactions(tx, minContextSlot)

      const confirmation = await withRpcTimeout(
        connection.confirmTransaction({ signature: sig, ...latestBlockhash }, 'confirmed'),
        22_000,
        'Transaction confirmation',
      )
      if (confirmation.value?.err) {
        throw new Error('On-chain transaction failed execution.')
      }

      setSignature(sig)
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {})
    } catch (err) {
      setError(normalizeWalletError(err))
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {})
    } finally {
      setSigning(false)
    }
  }

  if (isVeto) {
    return (
      <View style={styles.wrap}>
        <View style={styles.vetoBox}>
          <Text style={styles.vetoTitle}>FAIL-CLOSED VETO · EXECUTION BLOCKED</Text>
          <Text style={styles.vetoSub}>
            Server gate ({verdict.vetoCode || 'VETO'}) blocks dead or unverified pools.
          </Text>
          <Pressable onPress={handleTest403Gate} style={styles.testGateBtn}>
            <Text style={styles.testGateText}>Verify Server HTTP 403 Gate →</Text>
          </Pressable>
        </View>
        {gateNotice && <Text style={styles.gateNoticeText}>{gateNotice}</Text>}
        {error && <Text style={styles.errorText}>{error}</Text>}
      </View>
    )
  }

  if (!unlocked) {
    return (
      <View style={styles.wrap}>
        <Pressable onPressIn={startHold} onPressOut={cancelHold} style={styles.lockBtn}>
          <View style={[styles.lockFill, { width: `${Math.round(holdProgress * 100)}%` }]} />
          <Text style={styles.lockBtnText}>
            {holdProgress > 0
              ? `Anti-Impulse Lock: Hold (${Math.ceil((HOLD_MS - holdProgress * HOLD_MS) / 1000)}s)...`
              : 'HIGH RISK · Hold 3s to Unlock Jupiter & Stamp'}
          </Text>
        </Pressable>
        <View style={styles.lockFooter}>
          <Text style={styles.helper}>Physical 3s hold + HMAC server HTTP 403 gate active.</Text>
          <Pressable onPress={handleTest403Gate}>
            <Text style={styles.testLink}>Test 403 Gate</Text>
          </Pressable>
        </View>
        {gateNotice && <Text style={styles.gateNoticeText}>{gateNotice}</Text>}
      </View>
    )
  }

  return (
    <View style={styles.wrap}>
      {/* Direct Jupiter Swap Button with User's Exact USD Amount */}
      <Pressable
        onPress={() => WebBrowser.openBrowserAsync(jupUrl)}
        style={[styles.jupBtn, isRed && styles.jupBtnRisk]}
      >
        <Text style={[styles.jupBtnText, isRed && { color: Theme.textSecondary }]}>
          Buy ${verdict.amountUsd} {verdict.symbol} on Jupiter
          {estTokens ? ` (~${estTokens} ${verdict.symbol})` : ''} ↗
        </Text>
      </Pressable>

      {/* On-Chain MWA Attested Memo Stamp */}
      <Pressable onPress={handleSignStamp} disabled={signing} style={styles.signBtn}>
        {signing ? (
          <ActivityIndicator color={Theme.bgCanvas} />
        ) : (
          <Text style={styles.signBtnText}>
            {account
              ? `Sign $${verdict.amountUsd} KAMI Audit Stamp on Solana`
              : `Connect Wallet & Sign $${verdict.amountUsd} Audit Stamp`}
          </Text>
        )}
      </Pressable>

      {signature && (
        <Pressable
          onPress={() => WebBrowser.openBrowserAsync(getExplorerUrl(`tx/${signature}`))}
          style={styles.receiptBox}
        >
          <Text style={styles.receiptTitle}>On-chain KAMI Stamp Confirmed ✓</Text>
          <Text style={styles.receiptSig} numberOfLines={1}>
            {signature}
          </Text>
          <Text style={styles.receiptLink}>View on Solana Explorer →</Text>
        </Pressable>
      )}

      {error && <Text style={styles.errorText}>{error}</Text>}
    </View>
  )
}

const styles = StyleSheet.create({
  wrap: {
    gap: 8,
  },
  vetoBox: {
    backgroundColor: Theme.bgSurface,
    borderWidth: 1.5,
    borderColor: Theme.neg,
    borderRadius: 10,
    padding: 14,
    gap: 6,
    alignItems: 'center',
  },
  vetoTitle: {
    color: Theme.neg,
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  vetoSub: {
    color: Theme.textSecondary,
    fontSize: 12,
    textAlign: 'center',
  },
  testGateBtn: {
    marginTop: 4,
    borderWidth: 1,
    borderColor: Theme.borderStrong,
    backgroundColor: Theme.bgElevated,
    borderRadius: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  testGateText: {
    color: Theme.textPrimary,
    fontSize: 11,
    fontWeight: '700',
  },
  lockBtn: {
    position: 'relative',
    overflow: 'hidden',
    backgroundColor: Theme.bgSurface,
    borderWidth: 1.5,
    borderColor: Theme.neg,
    borderRadius: 10,
    paddingVertical: 15,
    paddingHorizontal: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  lockFill: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    backgroundColor: 'rgba(239, 68, 68, 0.28)',
  },
  lockBtnText: {
    color: Theme.neg,
    fontSize: 13,
    fontWeight: '800',
    textAlign: 'center',
  },
  lockFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    paddingHorizontal: 2,
  },
  helper: {
    color: Theme.textMuted,
    fontSize: 11,
  },
  testLink: {
    color: Theme.textSecondary,
    fontSize: 11,
    fontWeight: '700',
    textDecorationLine: 'underline',
  },
  gateNoticeText: {
    color: Theme.warn,
    fontSize: 11,
    fontWeight: '600',
    textAlign: 'center',
  },
  jupBtn: {
    backgroundColor: Theme.bgElevated,
    borderWidth: 1,
    borderColor: Theme.pos,
    borderRadius: 10,
    paddingVertical: 13,
    paddingHorizontal: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  jupBtnRisk: {
    borderColor: Theme.borderStrong,
  },
  jupBtnText: {
    color: Theme.textPrimary,
    fontSize: 13,
    fontWeight: '800',
    textAlign: 'center',
  },
  signBtn: {
    backgroundColor: Theme.textPrimary,
    borderRadius: 10,
    paddingVertical: 14,
    paddingHorizontal: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  signBtnText: {
    color: Theme.bgCanvas,
    fontSize: 13.5,
    fontWeight: '800',
    textAlign: 'center',
  },
  receiptBox: {
    backgroundColor: Theme.bgSurface,
    borderWidth: 1,
    borderColor: Theme.pos,
    borderRadius: 10,
    padding: 12,
    gap: 4,
  },
  receiptTitle: {
    color: Theme.pos,
    fontSize: 13,
    fontWeight: '700',
  },
  receiptSig: {
    color: Theme.textSecondary,
    fontSize: 11,
  },
  receiptLink: {
    color: Theme.textPrimary,
    fontSize: 12,
    fontWeight: '700',
    marginTop: 2,
  },
  errorText: {
    color: Theme.neg,
    fontSize: 12,
    textAlign: 'center',
  },
})
