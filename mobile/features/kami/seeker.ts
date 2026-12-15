import { Connection, PublicKey } from '@solana/web3.js'
import { AppConfig, withRpcRetry, withRpcTimeout } from '@/constants/app-config'
import { KamiVerdict } from './types'

const TOKEN_2022_PROGRAM_ID = new PublicKey('TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb')
const SGT_GROUP_ADDRESS = 'GT22s89nU4iWFkNXj1Bw6uYhJJWDRPpShHt4Bk8f99Te'

let sharedMainnetConnection: Connection | null = null

function getMainnetConnection(): Connection {
  if (!sharedMainnetConnection) {
    sharedMainnetConnection = new Connection(AppConfig.mainnetRpcUrl, 'confirmed')
  }
  return sharedMainnetConnection
}

interface ParsedExtension {
  extension?: string
  state?: {
    group?: string
    memberAddress?: string
  }
}

/**
 * Checks on-chain if a connected wallet holds a Solana Mobile Seeker Genesis Token (SGT).
 * Inspects Token-2022 `tokenGroupMember` extension and raw BigInt atomic amount (dynamic decimals),
 * bounded by explicit RPC timeout + backoff retry.
 */
export async function checkSeekerGenesisToken(owner: PublicKey): Promise<boolean> {
  try {
    const conn = getMainnetConnection()
    const accounts = await withRpcRetry(
      () =>
        withRpcTimeout(
          conn.getParsedTokenAccountsByOwner(owner, {
            programId: TOKEN_2022_PROGRAM_ID,
          }),
          10_000,
          'Seeker SGT RPC check',
        ),
      1,
      400,
    )

    for (const acc of accounts.value) {
      const info = acc.account.data.parsed?.info
      const rawAtomic = String(info?.tokenAmount?.amount || '0')
      if (!/^\d+$/.test(rawAtomic) || BigInt(rawAtomic) <= 0n) continue

      const extensions: ParsedExtension[] = Array.isArray(info?.extensions) ? info.extensions : []
      for (const ext of extensions) {
        if (ext?.extension === 'tokenGroupMember' && ext?.state?.group === SGT_GROUP_ADDRESS) {
          return true
        }
      }
    }
    return false
  } catch {
    return false
  }
}

export function buildKamiMemoText(verdict: KamiVerdict): string {
  if (verdict.attestation?.memoText) {
    return verdict.attestation.memoText
  }
  const safeSymbol =
    String(verdict.symbol || 'TOKEN')
      .replace(/[^A-Za-z0-9._-]/g, '')
      .slice(0, 10) || 'TOKEN'
  const safeMint = String(verdict.mint || '')
    .replace(/[^1-9A-HJ-NP-Za-km-z]/g, '')
    .slice(0, 8)
  return `KAMI|v1|${safeSymbol}|${verdict.score}/100|${verdict.tier}|$${verdict.amountUsd}|${safeMint}`
}
