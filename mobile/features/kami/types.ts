export type VerdictTier = 'GREEN' | 'YELLOW' | 'RED'
export type AnswerStatus = 'GOOD' | 'WARN' | 'RISK'
export type AuditAmount = 20 | 100 | 500

export interface KamiAnswer {
  id: string
  question: string
  status: AnswerStatus
  text: string
}

export interface SafeAlternative {
  mint: string
  symbol: string
  name: string
  score: number
  reason: string
}

export interface KamiMetrics {
  liquidityUsd: number
  volume24hUsd: number
  poolAgeLabel: string
  mintAuthority: string
  freezeAuthority: string
  isHoneypot: boolean
  holdersCount: number | null
  top10Pct: number | null
  buyPct: number
  sellPct: number
  gtScore: number | null
}

export interface KamiVerdict {
  asOfTs: number
  resolvedFrom: string
  amountUsd: number
  mint: string
  symbol: string
  name: string
  categoryBadge: string
  imageUrl: string | null
  priceUsd: number | null
  change24hPct: number
  score: number
  tier: VerdictTier
  answers: KamiAnswer[]
  safeAlternative: SafeAlternative | null
  metrics: KamiMetrics
  links: {
    solscan: string
    geckoTerminal: string
    coingecko: string | null
  }
  attribution: string
}

export interface JudgePreset {
  id: string
  label: string
  subtitle: string
  query: string
  expectedTier: VerdictTier
}
