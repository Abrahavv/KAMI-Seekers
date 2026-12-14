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

export const COINGECKO_API_URL = 'https://www.coingecko.com/en/api'

export const DEFAULT_PRESETS: JudgePreset[] = [
  {
    id: 'usdc',
    label: 'USDC',
    subtitle: 'Digital Dollar',
    query: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
    expectedTier: 'GREEN',
  },
  {
    id: 'gldx',
    label: 'Gold (GLDx)',
    subtitle: 'Tokenized RWA',
    query: 'Xsv9hRk1z5ystj9MhnA7Lq4vjSsLwzL2nxrwmwtD3re',
    expectedTier: 'GREEN',
  },
  {
    id: 'skr',
    label: 'SKR',
    subtitle: 'Seeker Token',
    query: 'SKRbvo6Gf7GondiT3BbTfuRDPqLWei4j2Qy2NPGZhW3',
    expectedTier: 'GREEN',
  },
  {
    id: 'risk',
    label: 'Risk Demo',
    subtitle: 'Low-Liq Trap',
    query: 'risk-demo',
    expectedTier: 'RED',
  },
]

export function parseSharedInput(raw: string): string {
  const trimmed = raw.trim()
  if (!trimmed) return ''
  // Preserve pool URLs intact so the server resolves the pool's underlying token mint
  if (POOL_URL_HINT_RE.test(trimmed)) {
    return trimmed.slice(0, 512)
  }
  const matches = trimmed.match(BASE58_ANYWHERE_RE)
  if (matches) {
    for (const candidate of matches) {
      if (candidate.length >= 32 && candidate.length <= 44) {
        return candidate
      }
    }
  }
  return trimmed.slice(0, 512)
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

  const url = `${AppConfig.apiUrl}/api/audit?q=${encodeURIComponent(cleaned)}&amount=${amount}`
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 15_000)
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
    throw new Error('Enter a Solana wallet address or tap Live SKR Trader Demo')
  }

  const url = `${AppConfig.apiUrl}/api/wallet?address=${encodeURIComponent(cleaned)}`
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 15_000)
  const onExternalAbort = () => controller.abort()
  externalSignal?.addEventListener('abort', onExternalAbort)

  try {
    const res = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    })
    const payload = await res.json().catch(() => ({}))
    if (!res.ok) {
      throw new Error(payload?.error || `Wallet PnL lookup failed (HTTP ${res.status})`)
    }
    return payload as KamiWalletReport
  } catch (err) {
    if (externalSignal?.aborted) {
      const abortErr = new Error('ABORTED')
      abortErr.name = 'AbortError'
      throw abortErr
    }
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error('Wallet PnL request timed out. Please try again.')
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
): Promise<{ status: number; data: KamiAttestationResponse }> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 12_000)
  try {
    const res = await fetch(`${AppConfig.apiUrl}/api/attest`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ mint, amount, antiImpulseUnlocked }),
      signal: controller.signal,
    })
    const data = (await res.json().catch(() => ({}))) as KamiAttestationResponse
    return { status: res.status, data }
  } finally {
    clearTimeout(timer)
  }
}

export function formatUsdCompact(n: number): string {
  if (!Number.isFinite(n) || n <= 0) return '$0'
  if (n >= 1_000_000_000) return `$${(n / 1_000_000_000).toFixed(2)}B`
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(2)}M`
  if (n >= 1_000) return `$${(n / 1_000).toFixed(1)}K`
  return `$${Math.round(n)}`
}

export function formatSignedUsd(n: number): string {
  if (!Number.isFinite(n)) return '$0.00'
  const sign = n > 0 ? '+' : n < 0 ? '-' : ''
  const abs = Math.abs(n)
  if (abs >= 1_000_000) return `${sign}$${(abs / 1_000_000).toFixed(2)}M`
  if (abs >= 10_000) return `${sign}$${(abs / 1_000).toFixed(1)}K`
  return `${sign}$${abs.toFixed(2)}`
}

export function formatTokenPrice(price: number | null): string {
  if (price == null || !Number.isFinite(price) || price <= 0) return '—'
  if (price >= 1) return `$${price.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 4 })}`
  if (price >= 0.0001) return `$${price.toFixed(6)}`
  return `$${price.toExponential(3)}`
}
