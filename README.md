# KAMI

**Scan-before-you-buy mobile safety scanner for Solana Seeker — a native Android app that turns live CoinGecko Onchain security, liquidity, holder, and trade telemetry into a 0–100 human safety verdict in 2 seconds, backed by haptic risk feedback, a 3-second physical Anti-Impulse Lock, and Mobile Wallet Adapter on-chain audit stamps before you buy.**

| | |
| --- | --- |
| **Track** | Long Tail: Seeker Mobile Apps with CoinGecko Data |
| **Installable APK** | **[Download KAMI v1.0.0 APK (GitHub Release)](https://github.com/Abrahavv/KAMI-Seekers/releases)** *(attach `.apk` once EAS build completes)* |
| **Demo Video** | **[Watch 2:30 Demo Video](#)** *(add YouTube / Loom / X link before submission)* |
| **Live Proxy API** | **https://kami-seekers.vercel.app/** *(server-side CoinGecko proxy — zero keys in APK)* |
| **Built by** | **TargetsFi** (`targetsfi`) · *Simple targets, efficient returns.* |
| **Coverage** | **Any Solana SPL / Token-2022 Contract Address (CA)**, pasted/shared links (Pump.fun, DexScreener, Solscan, Birdeye, WhatsApp, X), QR codes, human keywords (`"gold"`, `"dollar"`, `"SKR"`), plus **4 Instant Judge Presets** (`USDC`, `Gold GLDx`, `SKR`, live `Risk Demo`) |
| **CoinGecko Layer** | **CoinGecko Analyst Pro Onchain API** (strictly server-side in Vercel proxy): Token Security Info, Token Top Pools, Top Holders Concentration, Recent Trades Buy/Sell Pressure, Pool `OHLCV`, Universal Solana Pool Search, `new_pools` Live Risk Feed & `simple/price` |
| **Mobile-Only UX** | **Native Android APK** (`npx solana-mobile@latest create` · `expo-web3js-minimal`): **QR Camera Scanner** (`expo-camera`), **Differentiated Haptics** (`expo-haptics`), **3-Second Anti-Impulse Hold Lock** on Red tokens, **Safe Alternative Card**, and `$20 / $100 / $500` exit-liquidity tester |
| **Solana Mobile Layer** | **Mobile Wallet Adapter (`@wallet-ui/react-native-web3js`)** on **Devnet** (Fake Wallet) & **Mainnet** (Seeker / Seed Vault) + **On-Chain Audit Stamp (`@solana/spl-memo`)** + **Seeker Genesis Token (`SGT`)** Token-2022 detection + live **`SKR`** preset |
| **Data Attribution** | **Data powered by CoinGecko API** · Solscan · GeckoTerminal |
| **License** | Apache-2.0 |

> ### `Native Android APK (Zero WebView/PWA) · Official Solana Mobile Template · QR Camera + Haptics · 3s Anti-Impulse Lock · Safe Alternative Card · MWA + SGT + SKR · 0 API Keys in APK`
>
> Everyday mobile users on Solana do not want candlestick terminals — they want to know in 2 seconds whether a token sent on WhatsApp, X, or a QR code is **real or a trap**, whether they can **withdraw `$20`, `$100`, or `$500` without getting stuck**, and whether **today's price is fair**.
>
> **KAMI** is a single-screen native Android app built specifically for **Solana Seeker**. Scan a QR code, paste a link, type `"gold"` / `"dollar"` / `"SKR"`, or tap one of the **4 Instant Live Checks**. KAMI queries **6+ CoinGecko Onchain endpoints** through a zero-key-leak Vercel proxy, renders a deterministic **0–100 traffic-light verdict** (`GREEN` / `YELLOW` / `RED`), vibrates the phone according to risk, physically locks high-risk signing behind a **3-second Anti-Impulse Hold**, recommends a verified **Safe Alternative** (`USDC`, `GLDx`, `SKR`), and signs a verifiable **KAMI Audit Stamp** on Solana via **Mobile Wallet Adapter**.

---

## For Judges: Verify in 60 Seconds

### Option A — Test the Installable Android APK (Recommended)
1. Download and install the `.apk` from **[GitHub Releases](https://github.com/Abrahavv/KAMI-Seekers/releases)** on a **Solana Seeker**, physical Android phone, or Android emulator with **Fake Wallet**.
2. Tap **`Risk Demo`** → feel the heavy double-pulse warning haptic, inspect the **Red (`<45/100`)** 3-question breakdown, see the **Safe Alternative (`USDC`)** card, and test the **3-second Anti-Impulse Hold Lock**.
3. Tap **`Gold (GLDx)`** or **`SKR`** → toggle exit liquidity between **`$20` / `$100` / `$500`** → tap **`Scan QR`** or paste any Solana CA.
4. Tap **`Connect Wallet & Sign Audit Stamp`** (Devnet default works out of the box with Fake Wallet; tap the network pill to switch to Mainnet on Seeker) → sign via **MWA** and open the confirmed Solana Explorer link.

### Option B — Verify the Live Proxy & TypeScript Build Locally

```bash
# 1. Verify the live Vercel CoinGecko proxy (zero API keys in mobile/)
curl "https://kami-seekers.vercel.app/api/audit?q=gold&amount=100"
curl "https://kami-seekers.vercel.app/api/audit?q=skr&amount=100"
curl "https://kami-seekers.vercel.app/api/audit?q=risk-demo&amount=100"

# 2. Verify native mobile TypeScript compilation (0 errors)
cd mobile
npm install
npx tsc --noEmit
```

### Live Mobile App Screenshots

> *Add 2–4 screenshots from your Android device / Seeker in `docs/screenshots/` before final submission:*
> - `docs/screenshots/01-home-presets.png` — Single-screen obsidian UI, QR scanner button & 4 instant live checks
> - `docs/screenshots/02-red-anti-impulse.png` — Red risk verdict (`<45/100`), 3-second Anti-Impulse Lock & Safe Alternative card
> - `docs/screenshots/03-green-gldx-skr.png` — Green verdict (`GLDx` / `SKR`), `$20/$100/$500` exit test & CoinGecko attribution
> - `docs/screenshots/04-mwa-confirmed.png` — Mobile Wallet Adapter sign flow & confirmed on-chain KAMI Memo Stamp

### Before vs. After (Browser Tabs & Raw DEX Tools vs. KAMI)

| Dimension | Generic DEX / Browser Tabs | KAMI (Native Solana Seeker App) |
| :--- | :--- | :--- |
| **Input Friction** | Copy 44-char contract addresses across browser tabs | **Native QR camera**, 1-tap **Paste** (auto-extracts CA from any URL), human search (`"gold"`, `"dollar"`, `"SKR"`), & **4 instant chips** |
| **Risk Clarity** | Raw jargon (*mint authority, freeze authority, top-10 %, reserves*) | **0–100 Traffic-Light Score** + **3 plain-English answers** (*Real or trap? Can I withdraw `$100`? Fair price today?*) |
| **Impulse Protection** | Users ignore tiny red banners and sign anyway | **Differentiated native haptics** + **physical 3-second hold lock** on Red tokens before opening the wallet |
| **Actionable Guidance** | Leaves beginners stranded on a scam token | **1-Tap Safe Alternative card** (`USDC`, `GLDx`, `SKR`) surfaced automatically whenever score `< 60` |
| **Security & Wallet Flow** | Web wrappers or leaked client keys | **Official `solana-mobile` native Expo app**, **MWA + SGT detection + Memo proof**, and **0 API keys in APK** |

---

## 1. What It Is

**In one sentence:** A single-screen native Android pre-buy safety scanner for Solana Seeker that audits any SPL, Token-2022, or RWA token via CoinGecko Onchain API in 2 seconds and protects users with haptic alerts, a 3-second Anti-Impulse Lock, and MWA on-chain audit stamps.

### Core Capabilities

1. **Universal Solana Token Input (Any CA, Link, QR, or Keyword):**
   - Paste any Solana Base58 Contract Address, share/paste a URL from **Pump.fun, DexScreener, Solscan, Birdeye, WhatsApp, or X** (auto-parsed by [`mobile/features/kami/api.ts`](mobile/features/kami/api.ts)), scan a **QR code** via `expo-camera`, or search any token name (`"gold"`, `"dollar"`, `"SKR"`, `"BONK"`, `"JUP"`).
   - **4 Instant Judge Presets:** `USDC` (Digital Dollar), `Gold (GLDx)` (Tokenized RWA), `SKR` (Solana Mobile Seeker Token), and `Risk Demo` (live low-liquidity Solana pool fetched from CoinGecko `new_pools`).
2. **Deterministic 0–100 Safety Engine & 3 Human Answers (`lib/verdict.mjs`):**
   - Evaluates honeypot flags, mint/freeze authority, pool depth vs. user exit size (`$20`, `$100`, `$500`), top-10 holder concentration, pool age, and recent buy/sell pressure.
   - Outputs `GREEN` (`75–100`), `YELLOW` (`45–74`), or `RED` (`5–44`) plus expandable raw CoinGecko Onchain metrics and direct `Solscan` / `GeckoTerminal` links.
3. **Automatic Safe Alternative Card (`SafeAlternativeCard.tsx`):**
   - Automatically surfaces when `score < 60`, offering a 1-tap switch to a verified, deeply liquid Solana alternative (`USDC`, `GLDx` tokenized gold, or `SKR`).
4. **Phone-Only Tactile Protection (`AntiImpulseButton.tsx`):**
   - Triggers distinct `expo-haptics` feedback on verdict load (crisp success tap on Green, warning pulse on Yellow, heavy double-pulse alert on Red).
   - On `RED` tokens, physically locks the wallet signing button until the user holds it for **3 full seconds** while haptic pulses fire — releasing early resets the lock.
5. **Solana Mobile Native (`MWA` + `SGT` + `Memo`):**
   - Connects and disconnects via **Mobile Wallet Adapter** (`@wallet-ui/react-native-web3js`) with a 1-tap `Devnet` / `Mainnet` switcher.
   - Verifies **Seeker Genesis Token (`SGT`)** membership on-chain (Token-2022 group `GT22s89nU4iWFkNXj1Bw6uYhJJWDRPpShHt4Bk8f99Te`) to display a **Seeker Verified** badge with extended concentration and flow telemetry.
   - Signs and confirms a real Solana Memo transaction (`KAMI|v1|<SYMBOL>|<SCORE>/100|<TIER>|$<AMOUNT>|<MINT>`) viewable directly on Solana Explorer.

---

## 2. Deterministic Audit & Mobile Pipeline

```mermaid
flowchart LR
    A["QR Camera / Paste URL / Human Search / 4 Presets"] --> B["KAMI Native Android (mobile/)"]
    B -->|"HTTPS (Zero API Keys)"| C["Vercel Serverless Proxy (api/audit.js)"]
    C -->|"x-cg-pro-api-key (Server Env)"| D["CoinGecko Analyst Onchain API (6+ Endpoints)"]
    D --> E["Deterministic 0-100 Verdict + 3 Answers + Safe Alt (lib/verdict.mjs)"]
    E --> B
    B -->|"Haptics + 3s Anti-Impulse Lock"| F["Mobile Wallet Adapter (Fake Wallet / Seeker Seed Vault)"]
    F --> G["Solana Memo Audit Stamp + SGT Verification"]
```

### Deterministic Score Deductions (`lib/verdict.mjs`)

| Signal | Source Endpoint | Deterministic Impact |
| :--- | :--- | :--- |
| **Honeypot Flag** | `/tokens/{mint}/info` | `-65` pts · Immediate `RED` trap warning |
| **Active Mint / Freeze Authority** | `/tokens/{mint}/info` | `-22` pts (Mint) / `-25` pts (Freeze) on unverified tokens |
| **Thin Liquidity / Exit Slippage** | `/tokens/{mint}/pools` | `-35` pts (`<$10K`), `-20` pts (`<$100K`), `-15` pts if exit `$20/$100/$500` exceeds `5%` of half-pool depth |
| **Holder Concentration** | `/tokens/{mint}/top_holders` | `-22` pts (`Top 10 >= 65%`) / `-12` pts (`Top 10 >= 45%`) |
| **Pool Age & Sell Pressure** | `/tokens/{mint}/pools` + `/trades` | `-18` pts (`<3d` old pool) / `-8` pts (`>=72%` recent sells) |

---

## 3. How CoinGecko API is Used

All CoinGecko calls execute strictly server-side inside [`lib/coingecko.mjs`](lib/coingecko.mjs), [`lib/preSwapCheck.mjs`](lib/preSwapCheck.mjs), and [`lib/verdict.mjs`](lib/verdict.mjs) hosted on Vercel (`https://kami-seekers.vercel.app`). `COINGECKO_API_KEY` is stored exclusively in Vercel Environment Variables — **never bundled in the APK and never committed to Git**.

1. **Token Security & Metadata (`/onchain/networks/solana/tokens/{mint}/info`):** Fetches `mint_authority`, `freeze_authority`, `is_honeypot`, `gt_score`, `gt_verified`, and holder count.
2. **Liquidity & Pool Age (`/onchain/networks/solana/tokens/{mint}/pools?page=1`):** Aggregates top pool reserves in USD, 24h volume, oldest pool creation date, and handles both `base_token` and `quote_token` pool orientation.
3. **Holder Concentration (`/onchain/networks/solana/tokens/{mint}/top_holders`):** Computes top-10 wallet supply concentration percentage.
4. **Recent Order Flow (`/onchain/networks/solana/tokens/{mint}/trades`):** Calculates live buy vs. sell volume and trade pressure (correctly inverting trade sides when the audited token is the pool's `quote_token`).
5. **7D / 24H Price Trajectory (`/onchain/networks/solana/pools/{pool}/ohlcv/hour?aggregate=4&limit=42`):** Provides accurate 24h price deltas even on quote-side pools.
6. **Universal Search & Live Risk Feed (`/onchain/search/pools?network=solana`, `/onchain/networks/solana/new_pools`, `/simple/price`):** Resolves arbitrary human token searches, powers the live low-liquidity `Risk Demo`, and aligns canonical USD spot prices for RWAs and `USDC`.

Every request is protected by singleflight promise coalescing, bounded LRU caching, exponential backoff on `429`/`5xx`, a `45 req/min` per-IP rate limiter, and `20s` Vercel edge caching (`s-maxage=20, stale-while-revalidate=60`).

Attribution (**"Data powered by CoinGecko API"**) is displayed permanently on the home screen, on every verdict card, and in every API JSON response.

---

## 4. How Solana Mobile is Used

- **Official Template Foundation:** Scaffolded directly via `npx solana-mobile@latest create mobile -t expo-web3js-minimal`, keeping native Android architecture (zero WebView, zero PWA/Bubblewrap).
- **Mobile Wallet Adapter (`@wallet-ui/react-native-web3js`):** Configured in [`mobile/components/app-providers.tsx`](mobile/components/app-providers.tsx) with a live `Devnet` / `Mainnet` switcher so judges can test immediately with **Fake Wallet** on Devnet or **Seed Vault** on a Seeker device.
- **On-Chain Audit Stamp (`@solana/spl-memo`):** [`mobile/features/kami/components/AntiImpulseButton.tsx`](mobile/features/kami/components/AntiImpulseButton.tsx) builds a `VersionedTransaction` with `createMemoInstruction`, signs and submits it via `signAndSendTransactions`, confirms on-chain, and links directly to Solana Explorer.
- **Seeker Genesis Token (`SGT`) & `SKR` Integration:** [`mobile/features/kami/seeker.ts`](mobile/features/kami/seeker.ts) inspects Token-2022 accounts for official SGT group membership (`GT22s89nU4iWFkNXj1Bw6uYhJJWDRPpShHt4Bk8f99Te`) to unlock the **Seeker Verified** badge, while `SKR` (`SKRbvo6Gf7GondiT3BbTfuRDPqLWei4j2Qy2NPGZhW3`) is featured as a 1-tap live preset and safe alternative.

---

## 5. Built vs. Roadmap

`●` = built & verified · `—` = not claimed.

| Capability | Built & Verified | Roadmap | Status Today |
| :--- | :---: | :---: | :--- |
| **Vercel CoinGecko Proxy (`/api/audit`, `/api/presets`, 6+ Onchain Endpoints)** | ● | — | ✅ Live at `https://kami-seekers.vercel.app/` (`USDC`, `GLDx`, `SKR`, live `Risk Demo` + any CA) |
| **Native Android App from Official Solana Mobile Template (`expo-web3js-minimal`)** | ● | — | ✅ `npx tsc --noEmit` passes with `0` errors; EAS APK build configured in `mobile/eas.json` |
| **QR Camera Scanner (`expo-camera`), Haptics & 3-Second Anti-Impulse Lock** | ● | — | ✅ Built in `QrScannerModal.tsx` & `AntiImpulseButton.tsx` |
| **Mobile Wallet Adapter Connect + On-Chain Memo Audit Stamp + SGT Detection** | ● | — | ✅ Built with `@wallet-ui/react-native-web3js` & `@solana/spl-memo` |
| **Direct In-App Jupiter Swap Execution & Android System Share Sheet Plugin** | — | ● | Planned post-hackathon for 1-tap safe-alternative swaps directly from the verdict card |

---

## 6. Stack & Repository Layout

```text
KAMI-Seekers/
├── server.mjs                       # Local Node 18+ dev server for the CoinGecko proxy
├── vercel.json                      # Vercel CORS, security & 20s edge cache headers
├── package.json                     # Proxy scripts (`npm start`)
├── .env.example                     # Server-only COINGECKO_API_KEY template
├── api/
│   ├── audit.js                     # GET /api/audit?q=<ca|url|keyword>&amount=100
│   └── presets.js                   # GET /api/presets -> 4 instant judge presets
├── lib/
│   ├── catalog.mjs                  # Verified Solana catalog (USDC, GLDx, SKR, AAPLx, NVDAx, cbBTC, SOL)
│   ├── coingecko.mjs                # CoinGecko Analyst client, singleflight LRU cache & backoff
│   ├── preSwapCheck.mjs             # Parallel 5-endpoint onchain security, liquidity & flow analyzer
│   ├── verdict.mjs                  # Deterministic 0-100 score, 3 human answers & Safe Alternative
│   └── rateLimit.mjs                # Per-IP FIFO rate limiter
└── mobile/                          # Official `npx solana-mobile@latest create` Expo/RN Android app
    ├── app.json                     # KAMI Android config (`com.kami.seeker`, camera permission, EAS link)
    ├── eas.json                     # Expo EAS cloud APK build profiles (`preview` & `production`)
    ├── .env.example                 # EXPO_PUBLIC_API_URL=https://kami-seekers.vercel.app
    ├── app/
    │   ├── _layout.tsx              # Root Stack + dark StatusBar + AppProviders
    │   └── index.tsx                # Single-screen KAMI UI, deep links, QR, presets & wallet bar
    ├── constants/
    │   ├── app-config.ts            # API proxy URL + Devnet/Mainnet Solana clusters
    │   └── theme.ts                 # Aevo obsidian dark tokens (#07080A) & semantic traffic colors
    └── features/kami/
        ├── types.ts                 # Strict TypeScript contracts for verdicts & presets
        ├── api.ts                   # Proxy client + Solana CA extractor from shared URLs
        ├── seeker.ts                # On-chain Seeker Genesis Token (SGT) check + Memo builder
        └── components/
            ├── VerdictCard.tsx      # 0-100 score, $20/$100/$500 pills, 3 answers & CoinGecko badge
            ├── SafeAlternativeCard.tsx # Verified safe alternative card surfaced when score < 60
            ├── AntiImpulseButton.tsx   # 3s haptic hold lock on Red + MWA Memo signing
            └── QrScannerModal.tsx      # Native `expo-camera` QR scanner modal
```

---

## 7. Local Setup & Build Commands

### 1. Proxy Backend (Vercel / Local)

```bash
cp .env.example .env
# Add COINGECKO_API_KEY to .env (never commit .env)
npm start
# Or deploy to Vercel:
npx vercel --prod
```

### 2. Native Android APK (Expo EAS)

```bash
cd mobile
cp .env.example .env
npm install
npx tsc --noEmit
npx eas-cli build -p android --profile preview
```

---

## 8. What This Repository Will Not Do

- **No API keys in the APK or repository:** `COINGECKO_API_KEY` stays strictly on the Vercel proxy backend; verified clean across `mobile/` and Git history.
- **No wrapped web apps or PWAs:** Built strictly as a native Android Expo/React Native app from the official `solana-mobile` template.
- **No custody of user funds:** All signing happens locally inside the user's Solana Mobile wallet (Fake Wallet / Seed Vault) via Mobile Wallet Adapter.
- **No financial advice:** Deterministic pre-buy safety screening powered by CoinGecko API.
