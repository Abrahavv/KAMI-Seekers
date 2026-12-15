import { clusterApiUrl } from '@solana/web3.js'
import { SolanaCluster } from '@wallet-ui/react-native-web3js'

const devnetRpcUrl = (
  process.env.EXPO_PUBLIC_SOLANA_DEVNET_RPC_URL || clusterApiUrl('devnet')
).trim()

const mainnetRpcUrl = (
  process.env.EXPO_PUBLIC_SOLANA_MAINNET_RPC_URL || clusterApiUrl('mainnet-beta')
).trim()

export class AppConfig {
  static name = 'KAMI'
  static uri = 'https://kami-seekers.vercel.app'
  static apiUrl = (process.env.EXPO_PUBLIC_API_URL || 'https://kami-seekers.vercel.app').replace(
    /\/+$/,
    '',
  )
  static devnetRpcUrl = devnetRpcUrl
  static mainnetRpcUrl = mainnetRpcUrl
  static rpcTimeoutMs = 20_000
  static networks: SolanaCluster[] = [
    {
      id: 'solana:devnet',
      label: 'Devnet',
      url: devnetRpcUrl,
    },
    {
      id: 'solana:mainnet',
      label: 'Mainnet',
      url: mainnetRpcUrl,
    },
  ]
}

export async function withRpcTimeout<T>(
  promise: Promise<T>,
  timeoutMs = AppConfig.rpcTimeoutMs,
  label = 'Solana RPC request',
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | null = null
  try {
    return await Promise.race([
      promise,
      new Promise<T>((_, reject) => {
        timer = setTimeout(() => {
          reject(new Error(`${label} timed out after ${Math.round(timeoutMs / 1000)}s. Please retry.`))
        }, timeoutMs)
      }),
    ])
  } finally {
    if (timer) clearTimeout(timer)
  }
}

export async function withRpcRetry<T>(
  loader: () => Promise<T>,
  retries = 1,
  baseDelayMs = 450,
): Promise<T> {
  let lastErr: unknown
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await loader()
    } catch (err) {
      lastErr = err
      if (attempt < retries) {
        await new Promise((resolve) => setTimeout(resolve, baseDelayMs * 2 ** attempt))
      }
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error('Solana RPC call failed')
}
