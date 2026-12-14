import React, { useEffect, useRef, useState } from 'react'
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native'
import * as Haptics from 'expo-haptics'
import * as WebBrowser from 'expo-web-browser'
import { TransactionMessage, VersionedTransaction } from '@solana/web3.js'
import { createMemoInstruction } from '@solana/spl-memo'
import { useMobileWallet } from '@wallet-ui/react-native-web3js'
import { useNetwork } from '@/features/network/use-network'
import { Theme } from '@/constants/theme'
import { KamiVerdict } from '../types'
import { buildKamiMemoText } from '../seeker'

interface Props {
  verdict: KamiVerdict
}

const HOLD_MS = 3000
const TICK_MS = 100

export function AntiImpulseButton({ verdict }: Props) {
  const { account, connect, connection, signAndSendTransactions } = useMobileWallet()
  const { getExplorerUrl } = useNetwork()

  const isRed = verdict.tier === 'RED'
  const [holdProgress, setHoldProgress] = useState(0)
  const [unlocked, setUnlocked] = useState(!isRed)
  const [signing, setSigning] = useState(false)
  const [signature, setSignature] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const elapsedRef = useRef(0)

  useEffect(() => {
    setUnlocked(!isRed)
    setHoldProgress(0)
    setSignature(null)
    setError(null)
    elapsedRef.current = 0
    return () => {
      if (timerRef.current) clearInterval(timerRef.current)
    }
  }, [verdict.mint, verdict.score, isRed])

  function startHold() {
    if (unlocked || signing) return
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

  async function handleSignStamp() {
    if (signing) return
    setError(null)
    setSignature(null)
    setSigning(true)

    try {
      const activeAccount = account ?? (await connect())
      const payerKey = activeAccount.publicKey

      const {
        context: { slot: minContextSlot },
        value: latestBlockhash,
      } = await connection.getLatestBlockhashAndContext()

      const memoText = buildKamiMemoText(verdict)
      const message = new TransactionMessage({
        payerKey,
        recentBlockhash: latestBlockhash.blockhash,
        instructions: [createMemoInstruction(memoText, [payerKey])],
      }).compileToLegacyMessage()

      const tx = new VersionedTransaction(message)
      const sig = await signAndSendTransactions(tx, minContextSlot)
      await connection.confirmTransaction({ signature: sig, ...latestBlockhash }, 'confirmed')

      setSignature(sig)
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {})
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Wallet signing cancelled or failed'
      setError(msg)
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {})
    } finally {
      setSigning(false)
    }
  }

  if (!unlocked) {
    return (
      <View style={styles.wrap}>
        <Pressable onPressIn={startHold} onPressOut={cancelHold} style={styles.lockBtn}>
          <View style={[styles.lockFill, { width: `${Math.round(holdProgress * 100)}%` }]} />
          <Text style={styles.lockBtnText}>
            {holdProgress > 0
              ? `Anti-Impulse Lock: Hold (${Math.ceil((HOLD_MS - holdProgress * HOLD_MS) / 1000)}s)...`
              : 'HIGH RISK · Hold 3s to Unlock Signing'}
          </Text>
        </Pressable>
        <Text style={styles.helper}>
          KAMI physically slows down high-risk tokens before opening your Solana wallet.
        </Text>
      </View>
    )
  }

  return (
    <View style={styles.wrap}>
      <Pressable onPress={handleSignStamp} disabled={signing} style={styles.signBtn}>
        {signing ? (
          <ActivityIndicator color={Theme.bgCanvas} />
        ) : (
          <Text style={styles.signBtnText}>
            {account ? 'Sign KAMI Audit Stamp on Solana' : 'Connect Wallet & Sign Audit Stamp'}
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
  lockBtn: {
    position: 'relative',
    overflow: 'hidden',
    backgroundColor: Theme.bgSurface,
    borderWidth: 1.5,
    borderColor: Theme.neg,
    borderRadius: 10,
    paddingVertical: 15,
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
    fontSize: 14,
    fontWeight: '800',
  },
  helper: {
    color: Theme.textMuted,
    fontSize: 11,
    textAlign: 'center',
  },
  signBtn: {
    backgroundColor: Theme.textPrimary,
    borderRadius: 10,
    paddingVertical: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  signBtnText: {
    color: Theme.bgCanvas,
    fontSize: 14,
    fontWeight: '800',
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
