import { clusterApiUrl } from '@solana/web3.js'
import { SolanaCluster } from '@wallet-ui/react-native-web3js'

export class AppConfig {
  static name = 'KAMI'
  static uri = 'https://kami-seekers.vercel.app'
  static apiUrl = (process.env.EXPO_PUBLIC_API_URL || 'https://kami-seekers.vercel.app').replace(/\/+$/, '')
  static networks: SolanaCluster[] = [
    {
      id: 'solana:devnet',
      label: 'Devnet',
      url: clusterApiUrl('devnet'),
    },
    {
      id: 'solana:mainnet',
      label: 'Mainnet',
      url: clusterApiUrl('mainnet-beta'),
    },
  ]
}
