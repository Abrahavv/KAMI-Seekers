export type VerdictTier = 'GREEN' | 'YELLOW' | 'RED'
export type AnswerStatus = 'GOOD' | 'WARN' | 'RISK'
export type AuditAmount = number
export type KamiTabMode = 'scanner' | 'wallet'
export type WalletSubTab = 'coins' | 'allocation' | 'txs'
export type KamiTimeframeKey = '24H' | '72H' | '7D'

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
  jupiterUrl?: string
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

export interface KamiSlippageRow extends KamiExecutionCost {
  status: 'SAFE' | 'WARN' | 'OVER_CAP' | 'VETO'
}

export interface KamiSparkline7d {
  prices: number[]
  low: number
  high: number
  change7dPct: number
  change24hFromOhlcv: number | null
}

export interface KamiTimeframeHorizon {
  timeframe: KamiTimeframeKey
  hours: number
  barsCount: number
  sqrtScaleVs24h: number
  volBps: number
  volPct: number
  changePct: number
  low: number
  high: number
  prices: number[]
}

export interface KamiDexTrade {
  kind: 'BUY' | 'SELL'
  volumeUsd: number
  timestamp: string | null
  makerShort: string | null
  txHash: string
  solscanTxUrl: string | null
}

export interface KamiMetrics {
  executableReserveUsd: number
  liquidityUsd: number
  volume24hUsd: number
  poolAgeLabel: string
  mintAuthority: string
  freezeAuthority: string
  isHoneypot: boolean
  honeypotLabel?: string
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
  sparkline7d: KamiSparkline7d | null
  timeframes?: Record<KamiTimeframeKey, KamiTimeframeHorizon> | null
  score: number
  tier: VerdictTier
  veto: boolean
  vetoCode: string | null
  answers: KamiAnswer[]
  safeAlternative: SafeAlternative | null
  safeCapUsd: number
  slippageLadder: KamiSlippageRow[]
  recentTrades: KamiDexTrade[]
  execution: KamiExecutionCost
  attestation: {
    digest: string
    memoText: string
    holdChallenge?: string
    minHoldMs?: number
  }
  metrics: KamiMetrics
  links: {
    jupiter: string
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
  imageUrl?: string | null
  priceUsd?: number | null
  change24hPct?: number | null
  reserveUsd?: number | null
}

export interface KamiWalletHolding {
  mint: string
  symbol: string
  name: string
  imageUrl: string | null
  tokenType: string
  balance: number
  priceUsd: number
  valueUsd: number
  netExitUsd: number
  exitLossBps: number
  change24hPct: number
  reserveUsd: number
  liquidityTag: 'LIQUID' | 'THIN' | 'TRAP'
  avgBuyPriceUsd: number | null
  unrealizedPnlUsd: number | null
  realizedPnlUsd: number | null
  allocationPct: number
  jupiterUrl: string
  solscanUrl: string
}

export interface KamiWalletAllocation {
  symbol: string
  mint: string | null
  valueUsd: number
  pct: number
  liquidityTag: string
}

export interface KamiWalletTrade {
  txHash: string
  kind: 'BUY' | 'SELL' | 'IN' | 'OUT'
  dex: string
  fromSymbol?: string
  toSymbol?: string
  fromAmount?: number
  toAmount?: number
  amount?: number
  symbol?: string
  volumeUsd: number
  timestamp: string | null
  targetMint: string | null
  solscanTxUrl: string | null
}

export interface KamiWalletReport {
  asOfTs: number
  walletAddress: string
  isLiveDemo: boolean
  demoProfile: string | null
  summary: {
    currentBalanceUsd: number
    realLiquidExitUsd: number
    illiquidHaircutUsd: number
    holdingsCount: number
    change24hUsd: number
    change24hPct: number
    realizedPnlUsd: number
    unrealizedPnlUsd: number
    netPnlUsd: number
    walletHealthScore: number
    walletHealthTier: VerdictTier
    totalTokensTraded: number
    topHoldingSymbol: string | null
    topHoldingSharePct: number
  }
  holdings: KamiWalletHolding[]
  allocations: KamiWalletAllocation[]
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

export interface RecentScanItem {
  mint: string
  symbol: string
  score: number
  tier: VerdictTier
}
