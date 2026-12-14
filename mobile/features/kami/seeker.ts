import { Connection, PublicKey, clusterApiUrl } from '@solana/web3.js'
import { KamiVerdict } from './types'

const TOKEN_2022_PROGRAM_ID = new PublicKey('TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb')
const SGT_GROUP_ADDRESS = 'GT22s89nU4iWFkNXj1Bw6uYhJJWDRPpShHt4Bk8f99Te'

/**
 * Checks on-chain if a connected wallet holds a Solana Mobile Seeker Genesis Token (SGT).
 * Uses Mainnet Token-2022 accounts and safely falls back to false on RPC errors.
 */
export async function checkSeekerGenesisToken(owner: PublicKey): Promise<boolean> {
  try {
    const mainnetConn = new Connection(clusterApiUrl('mainnet-beta'), 'confirmed')
    const accounts = await mainnetConn.getParsedTokenAccountsByOwner(owner, {
      programId: TOKEN_2022_PROGRAM_ID,
    })

    for (const acc of accounts.value) {
      const info = acc.account.data.parsed?.info
      const amount = Number(info?.tokenAmount?.uiAmount || 0)
      if (amount < 1) continue
      const rawJson = JSON.stringify(info || {})
      if (rawJson.includes(SGT_GROUP_ADDRESS)) {
        return true
      }
    }
    return false
  } catch {
    return false
  }
}

export function buildKamiMemoText(verdict: KamiVerdict): string {
  return `KAMI|v1|${verdict.symbol}|${verdict.score}/100|${verdict.tier}|$${verdict.amountUsd}|${verdict.mint.slice(0, 12)}`
}
