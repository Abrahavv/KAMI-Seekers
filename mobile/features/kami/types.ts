export type VerdictTier = 'GREEN' | 'YELLOW' | 'RED'
export type AnswerStatus = 'GOOD' | 'WARN' | 'RISK'
export type AuditAmount = 20 | 100 | 500
export type KamiTabMode = 'scanner' | 'wallet'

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
  tier?: VerdictTier
  priceUsd?: number | null
  netOutUsd?: number
  reason: string
}

export interface KamiExecutionCost {
  inUsd: number
  netOutUsd: number
  lpFeeUsd: number
  slippageUsd: number
  totalCostUsd: number
  lpFeeBps: number
  slippageBps: number
  totalCostBps: number
}

export interface KamiMetrics {
  executableReserveUsd: number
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
  veto: boolean
  vetoCode: string | null
  answers: KamiAnswer[]
  safeAlternative: SafeAlternative | null
  execution: KamiExecutionCost
  attestation: {
    digest: string
    memoText: string
  }
  metrics: KamiMetrics
  links: {
    solscan: string
    geckoTerminal: string
    coingecko: string | null
    coingeckoApi: string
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

export interface KamiWalletToken {
  mint: string
  symbol: string
  name: string
  realizedPnlUsd: number
  unrealizedPnlUsd: number
  netPnlUsd: number
  totalBuyUsd: number
  totalSellUsd: number
  volumeUsd: number
  tradeCount: number
  solscanUrl: string
}

export interface KamiWalletTrade {
  txHash: string
  kind: 'BUY' | 'SELL'
  dex: string
  volumeUsd: number
  timestamp: string | null
  targetMint: string | null
  solscanTxUrl: string | null
}

export interface KamiWalletReport {
  asOfTs: number
  walletAddress: string
  isLiveDemo: boolean
  summary: {
    realizedPnlUsd: number
    unrealizedPnlUsd: number
    netPnlUsd: number
    totalTokensTraded: number
    topTokenSymbol: string | null
    topTokenSharePct: number
  }
  tokens: KamiWalletToken[]
  recentTrades: KamiWalletTrade[]
  links: {
    solscanWallet: string
    coingeckoApi: string
  }
  attribution: string
}

export interface KamiAttestationResponse {
  allowed: boolean
  code?: string
  error?: string
  digest?: string
  memoText?: string
  score: number
  tier: VerdictTier
}
