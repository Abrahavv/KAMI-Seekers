# KAMI — Scan Before You Buy on Solana

**Long Tail Hackathon · Seeker Mobile Apps with CoinGecko Data**

KAMI is a native Android app for Solana Seeker that turns live CoinGecko Onchain security, liquidity, holder, and trade data into a **0–100 human safety score** in 2 seconds — before you sign a transaction.

- **Installable APK (GitHub Release):** `[Add GitHub Release APK link here]`
- **Demo Video (≤ 3 min):** `[Add YouTube / Loom / X demo link here]`
- **Data Attribution:** *Data powered by CoinGecko API*

---

## Why KAMI Only Makes Sense on a Phone

1. **QR Camera Scanner (`expo-camera`):** Point your phone at any Solana token QR code or paste/share a link from WhatsApp, X, or Telegram.
2. **Haptic Risk Feedback (`expo-haptics`):** Distinct tactile patterns — crisp success tap on Green, warning pulse on Yellow, heavy double-pulse alert on Red.
3. **3-Second Anti-Impulse Lock:** On high-risk (`RED`) tokens, KAMI physically locks the Solana signing button until you press and hold for 3 seconds while your phone vibrates — preventing impulse FOMO buys.
4. **Yuka-Style Safe Alternative:** Whenever a token scores below 60/100, KAMI surfaces a verified safe alternative (`USDC`, tokenized gold `GLDx`, or `SKR`) one tap away.
5. **Seeker Native (`MWA` + `SGT` + `SKR`):** Connects via Mobile Wallet Adapter / Seed Vault, detects the **Seeker Genesis Token (SGT)** on-chain, includes a 1-tap live **SKR** preset, and signs a verifiable on-chain **KAMI Audit Stamp** via the Solana Memo Program.

---

## How CoinGecko API is Used

All CoinGecko requests run exclusively through our Vercel serverless proxy (`/api/audit` and `/api/presets`). **No CoinGecko API key is bundled in the APK or committed to this repository.**

For every token audit, the proxy queries CoinGecko Analyst / Onchain endpoints in parallel with 20s edge caching and singleflight deduplication:

- `/onchain/networks/solana/tokens/{mint}/info` — mint authority, freeze authority, honeypot flag, GT score, holder count
- `/onchain/networks/solana/tokens/{mint}/pools` — pool reserves, 24h volume, pool creation age, base/quote price resolution
- `/onchain/networks/solana/tokens/{mint}/top_holders` — top-10 holder concentration percentage
- `/onchain/networks/solana/tokens/{mint}/trades` — recent buy vs. sell pressure
- `/onchain/networks/solana/pools/{pool}/ohlcv/hour` — 7d / 24h price trajectory
- `/onchain/search/pools` & `/onchain/networks/solana/new_pools` — human keyword search (`"gold"`, `"dollar"`, `"SKR"`) and live low-liquidity risk demo
- `/simple/price` — canonical USD spot reference for RWA/stablecoin fair-price checks

Attribution (*"Data powered by CoinGecko API"*) is displayed on both the home screen and every verdict card.

---

## How Solana Mobile is Used

- Scaffolded directly from the official Solana Mobile template: `npx solana-mobile@latest create mobile -t expo-web3js-minimal`
- **Mobile Wallet Adapter (`@wallet-ui/react-native-web3js`):** Connect, disconnect, and sign transactions on **Devnet** (works out of the box with Fake Wallet) or **Mainnet** (Seeker / Seed Vault).
- **On-Chain Audit Stamp (`@solana/spl-memo`):** Signs and confirms a real `VersionedTransaction` recording `KAMI|v1|<SYMBOL>|<SCORE>/100|<TIER>|$<AMOUNT>|<MINT>` on Solana, with a direct Explorer link.
- **Seeker Genesis Token (SGT) Detection:** Checks the connected wallet's Token-2022 accounts for membership in the official SGT group (`GT22s89nU4iWFkNXj1Bw6uYhJJWDRPpShHt4Bk8f99Te`) and displays a **Seeker Verified** badge with extended holder/flow metrics.

---

## Architecture

```text
KAMI Native Android (mobile/)
  ├── Expo / React Native + Mobile Wallet Adapter
  ├── QR Scanner (expo-camera) + Haptics + 3s Anti-Impulse Lock
  └── HTTPS (Zero API Keys) ──► Vercel Proxy (api/audit.js, api/presets.js)
                                  └── COINGECKO_API_KEY (server env only) ──► CoinGecko API
```

---

## Setup & Build Steps

### 1. Run / Deploy the CoinGecko Proxy Backend

```bash
cp .env.example .env
# Add your COINGECKO_API_KEY to .env (never commit .env)
npm start
# Or deploy to Vercel:
npx vercel --prod
```

### 2. Run & Build the Native Android APK

```bash
cd mobile
cp .env.example .env
# Set EXPO_PUBLIC_API_URL to your deployed Vercel proxy URL
npm install
npx tsc --noEmit
# Build installable Android APK via Expo EAS:
npx eas-cli build -p android --profile preview
```

---

## Screenshots

> Add 2–4 screenshots or GIFs from your Android device / Seeker here before final submission:
> 1. Home screen with 4 instant live checks & QR scanner
> 2. Red high-risk verdict with 3-second Anti-Impulse Lock & Safe Alternative card
> 3. Green verdict (`USDC` / `GLDx` / `SKR`) with MWA wallet connected
> 4. Confirmed on-chain KAMI Audit Stamp transaction via Fake Wallet / Seeker
