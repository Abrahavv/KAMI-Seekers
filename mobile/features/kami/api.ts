import { PublicKey } from '@solana/web3.js'
import { AppConfig } from '@/constants/app-config'
import {
  AuditAmount,
  JudgePreset,
  KamiAttestationResponse,
  KamiVerdict,
  KamiWalletReport,
} from './types'

const BASE58_ANYWHERE_RE = /[1-9A-HJ-NP-Za-km-z]{32,44}/g
const POOL_URL_HINT_RE = /(?:dexscreener\.com\/solana\/|geckoterminal\.com\/solana\/pools\/)/i
const WALLET_PRESET_ALIASES = new Set(['demo', 'skr', 'defi', 'rwa'])

export const COINGECKO_API_URL = 'https://www.coingecko.com/en/api'
export const USDC_MINT = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'
export const SOL_MINT = 'So11111111111111111111111111111111111111112'

export const DEFAULT_PRESETS: JudgePreset[] = [
  {
    id: 'usdc',
    label: 'USDC',
    subtitle: 'Digital Dollar',
    query: USDC_MINT,
    expectedTier: 'GREEN',
    imageUrl: 'https://coin-images.coingecko.com/coins/images/6319/large/usdc.png',
  },
  {
    id: 'gldx',
    label: 'GLDx',
    subtitle: 'Tokenized Gold',
    query: 'Xsv9hRk1z5ystj9MhnA7Lq4vjSsLwzL2nxrwmwtD3re',
    expectedTier: 'GREEN',
    imageUrl:
      'https://coin-images.coingecko.com/coins/images/66699/large/Ticker_GLD__Company_Name_Gold__size_200x200_2x.png?1750267259',
  },
  {
    id: 'skr',
    label: 'SKR',
    subtitle: 'Seeker Token',
    query: 'SKRbvo6Gf7GondiT3BbTfuRDPqLWei4j2Qy2NPGZhW3',
    expectedTier: 'GREEN',
    imageUrl: 'https://coin-images.coingecko.com/coins/images/70974/large/seeker-logo.jpg?1764922774',
  },
  {
    id: 'risk',
    label: 'Risk Demo',
    subtitle: 'Live Thin Pool',
    query: 'risk-demo',
    expectedTier: 'RED',
    imageUrl: null,
  },
]

/**
 * Validates a Solana Base58 string using real `@solana/web3.js` PublicKey decoding (32 bytes).
 */
export function isValidSolanaPublicKey(candidate: string): boolean {
  const trimmed = candidate.trim()
  if (trimmed.length < 32 || trimmed.length > 44) return false
  try {
    const pk = new PublicKey(trimmed)
    return pk.toBytes().byteLength === 32
  } catch {
    return false
  }
}

export function buildJupiterSwapUrl(mint: string, amountUsd = 100): string {
  const safeAmt = sanitizeUsdAmount(amountUsd, 100)
  if (mint === USDC_MINT) {
    return `https://jup.ag/swap/${SOL_MINT}-${USDC_MINT}`
  }
  const usdcAtomic = (BigInt(safeAmt) * 1_000_000n).toString()
  return `https://jup.ag/swap/${USDC_MINT}-${mint}?inAmount=${usdcAtomic}`
}

export function sanitizeUsdAmount(raw: number | string, fallback = 100): number {
  const n = Math.round(Number(raw))
  if (!Number.isFinite(n) || n < 1 || n > 100_000) return fallback
  return n
}

export function parseStrictUsdInput(raw: string): { valid: true; value: number } | { valid: false; error: string } {
  const trimmed = raw.trim()
  if (!/^\d+$/.test(trimmed)) {
    return { valid: false, error: 'Enter a whole USD amount between $1 and $100,000.' }
  }
  const parsed = Number(trimmed)
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > 100_000) {
    return { valid: false, error: 'Amount must be between $1 and $100,000.' }
  }
  return { valid: true, value: parsed }
}

export function parseSharedInput(raw: string): string {
  const trimmed = raw.trim()
  if (!trimmed) return ''
  if (POOL_URL_HINT_RE.test(trimmed)) {
    return trimmed.slice(0, 512)
  }
  if (isValidSolanaPublicKey(trimmed)) {
    return trimmed
  }
  const matches = trimmed.match(BASE58_ANYWHERE_RE)
  if (matches) {
    for (const candidate of matches) {
      if (isValidSolanaPublicKey(candidate)) {
        return candidate
      }
    }
  }
  return trimmed.slice(0, 512)
}

export async function fetchKamiPresets(): Promise<JudgePreset[]> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 10_000)
  try {
    const res = await fetch(`${AppConfig.apiUrl}/api/presets`, {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    })
    if (!res.ok) return DEFAULT_PRESETS
    const data = await res.json()
    return Array.isArray(data?.presets) && data.presets.length > 0 ? data.presets : DEFAULT_PRESETS
  } catch {
    return DEFAULT_PRESETS
  } finally {
    clearTimeout(timer)
  }
}

export async function fetchKamiAudit(
  query: string,
  amount: AuditAmount = 100,
  externalSignal?: AbortSignal,
): Promise<KamiVerdict> {
  const cleaned = parseSharedInput(query)
  if (!cleaned) {
    throw new Error('Enter a token name, paste a link, or scan a QR code')
  }
  const safeAmt = sanitizeUsdAmount(amount, 100)
  const url = `${AppConfig.apiUrl}/api/audit?q=${encodeURIComponent(cleaned)}&amount=${safeAmt}`
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 20_000)
  const onExternalAbort = () => controller.abort()
  externalSignal?.addEventListener('abort', onExternalAbort)

  try {
    const res = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    })
    const payload = await res.json().catch(() => ({}))
    if (!res.ok) {
      throw new Error(payload?.error || `Audit failed (HTTP ${res.status})`)
    }
    return payload as KamiVerdict
  } catch (err) {
    if (externalSignal?.aborted) {
      const abortErr = new Error('ABORTED')
      abortErr.name = 'AbortError'
      throw abortErr
    }
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error('Request timed out. Check your connection and try again.')
    }
    throw err
  } finally {
    clearTimeout(timer)
    externalSignal?.removeEventListener('abort', onExternalAbort)
  }
}

export async function fetchKamiWallet(
  address: string,
  externalSignal?: AbortSignal,
): Promise<KamiWalletReport> {
  const cleaned = address.trim()
  if (!cleaned) {
    throw new Error('Enter a Solana wallet address or tap SKR Holder')
  }
  if (!WALLET_PRESET_ALIASES.has(cleaned.toLowerCase()) && !isValidSolanaPublicKey(cleaned)) {
    throw new Error('Invalid Solana wallet address (expected valid Base58 PublicKey).')
  }

  const url = `${AppConfig.apiUrl}/api/wallet?address=${encodeURIComponent(cleaned)}`
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 20_000)
  const onExternalAbort = () => controller.abort()
  externalSignal?.addEventListener('abort', onExternalAbort)

  try {
    const res = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    })
    const payload = await res.json().catch(() => ({}))
    if (!res.ok) {
      throw new Error(payload?.error || `Wallet portfolio lookup failed (HTTP ${res.status})`)
    }
    return payload as KamiWalletReport
  } catch (err) {
    if (externalSignal?.aborted) {
      const abortErr = new Error('ABORTED')
      abortErr.name = 'AbortError'
      throw abortErr
    }
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error('Wallet portfolio request timed out. Please try again.')
    }
    throw err
  } finally {
    clearTimeout(timer)
    externalSignal?.removeEventListener('abort', onExternalAbort)
  }
}

export async function requestKamiAttestation(
  mint: string,
  amount: number,
  antiImpulseUnlocked: boolean,
  holdChallenge?: string,
): Promise<{ status: number; data: KamiAttestationResponse }> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 14_000)
  try {
    const res = await fetch(`${AppConfig.apiUrl}/api/attest`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        mint,
        amount: sanitizeUsdAmount(amount, 100),
        antiImpulseUnlocked,
        holdChallenge: holdChallenge || undefined,
      }),
      signal: controller.signal,
    })
    const data = (await res.json().catch(() => ({}))) as KamiAttestationResponse
    return { status: res.status, data }
  } finally {
    clearTimeout(timer)
  }
}

export function formatUsdCompact(n: number): string {
  if (!Number.isFinite(n) || n <= 0) return '$0.00'
  if (n >= 1_000_000_000) return `$${(n / 1_000_000_000).toFixed(2)}B`
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(2)}M`
  if (n >= 1_000) return `$${(n / 1_000).toFixed(1)}K`
  return `$${n.toFixed(2)}`
}

export function formatTokenQty(n: number): string {
  if (!Number.isFinite(n) || n <= 0) return '0'
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`
  if (n >= 1_000) return `${(n / 1_000).toFixed(2)}K`
  if (n >= 1) return n.toFixed(2)
  return n.toFixed(4)
}

export function formatSignedUsd(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return '—'
  const sign = n > 0 ? '+' : n < 0 ? '-' : ''
  const abs = Math.abs(n)
  if (abs >= 1_000_000) return `${sign}$${(abs / 1_000_000).toFixed(2)}M`
  if (abs >= 10_000) return `${sign}$${(abs / 1_000).toFixed(1)}K`
  return `${sign}$${abs.toFixed(2)}`
}

export function formatTokenPrice(price: number | null | undefined): string {
  if (price == null || !Number.isFinite(price) || price <= 0) return '—'
  if (price >= 1)
    return `$${price.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 4 })}`
  if (price >= 0.0001) return `$${price.toFixed(6).replace(/0+$/, '').replace(/\.$/, '')}`
  if (price >= 0.00000001) return `$${price.toFixed(8).replace(/0+$/, '')}`
  return `$${price.toExponential(2)}`
}
