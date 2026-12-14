# KAMI Mobile (`mobile/`)

Native Android Expo / React Native client for **KAMI**, scaffolded from the official Solana Mobile template (`npx solana-mobile@latest create mobile -t expo-web3js-minimal`).

- **Zero API Keys:** Calls only `EXPO_PUBLIC_API_URL` (`https://kami-seekers.vercel.app`).
- **Solana Mobile:** Mobile Wallet Adapter (`@wallet-ui/react-native-web3js`), On-Chain Memo Audit Stamp (`@solana/spl-memo`), Seeker Genesis Token (`SGT`) Token-2022 detection, and Devnet auto-airdrop fallback for fresh Fake Wallets.
- **Native Capabilities:** `expo-camera` (QR token scanner), `expo-haptics` (risk feedback & 3-second Anti-Impulse Hold Lock), and clickable CoinGecko API attribution.

## Commands

```bash
npm install
npx tsc --noEmit
npx eas-cli build -p android --profile preview
```
