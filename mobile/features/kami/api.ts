import { AppConfig } from '@/constants/app-config'
import { AuditAmount, JudgePreset, KamiVerdict } from './types'

const BASE58_ANYWHERE_RE = /[1-9A-HJ-NP-Za-km-z]{32,44}/g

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
  // Extract Solana mint if shared from DexScreener, Pump.fun, Birdeye, Solscan, X, or WhatsApp
  const matches = trimmed.match(BASE58_ANYWHERE_RE)
  if (matches) {
    for (const candidate of matches) {
      if (candidate.length >= 32 && candidate.length <= 44) {
        return candidate
      }
    }
  }
  return trimmed
}

export async function fetchKamiAudit(query: string, amount: AuditAmount = 100): Promise<KamiVerdict> {
  const cleaned = parseSharedInput(query)
  if (!cleaned) {
    throw new Error('Enter a token name, paste a link, or scan a QR code')
  }

  const url = `${AppConfig.apiUrl}/api/audit?q=${encodeURIComponent(cleaned)}&amount=${amount}`
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 15_000)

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
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error('Request timed out. Check your connection and try again.')
    }
    throw err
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

export function formatTokenPrice(price: number | null): string {
  if (price == null || !Number.isFinite(price)) return '—'
  if (price >= 1) return `$${price.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 4 })}`
  if (price >= 0.0001) return `$${price.toFixed(6)}`
  return `$${price.toExponential(3)}`
}
