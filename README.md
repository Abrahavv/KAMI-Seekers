# KAMI

**Scan-before-you-buy mobile safety scanner & Solana Wallet Portfolio/PnL Firewall for Solana Seeker — a native Android app that turns live CoinGecko Onchain security, liquidity, holder, trade, and Wallet PnL telemetry into a deterministic 0–100 safety verdict with exact `BigInt` AMM fee + slippage math, $\sigma\sqrt{\Delta t}$ multi-horizon volatility (`24H / 72H / 7D`), haptic risk alerts, a 3-second physical + HMAC-enforced Anti-Impulse Lock (`HTTP 403`), and Mobile Wallet Adapter on-chain audit stamps.**

| | |
| --- | --- |
| **Track** | Long Tail: Seeker Mobile Apps with CoinGecko Data |
| **Installable APK** | **[GitHub Releases — KAMI v1.0.0 Android APK (`kami.apk`)](https://github.com/Abrahavv/KAMI-Seekers/releases)** |
| **Live Proxy API** | **https://kami-seekers.vercel.app/** *(server-side CoinGecko proxy — zero keys in APK)* |
| **Built by** | **TargetsFi** (`targetsfi`) · *Simple targets, efficient returns.* |
| **Coverage** | **Any 32-byte Solana SPL / Token-2022 Contract Address (CA)**, DEX & explorer links (DexScreener, GeckoTerminal, Solscan, Birdeye, Jupiter, X), QR codes, human keywords (`"gold"`, `"dollar"`, `"SKR"`), **4 Live Market Presets** (`USDC`, `GLDx`, `SKR`, live `Risk Demo`) + **Solana Wallet Portfolio & PnL Tracker** |
| **CoinGecko Layer** | **CoinGecko Analyst Pro Onchain API** (14 server-side routes, chunked `<= 30`, singleflight LRU + `429` backoff): Token Security Info, Token Top Pools, Pool-to-Mint Resolver, Top Holders, Per-Trade Direction Order Flow, Base & Quote `OHLCV`, Universal Pool Search, `new_pools`, `simple/price`, **Wallet Current Balances (`/onchain/wallets/{address}/balances`)**, **Wallet PnL (`/wallets/{address}/pnl`)**, **Wallet Swaps (`/wallets/{address}/trades`)** & **Wallet Transfers (`/wallets/{address}/transfers`)** |
| **Quant & Safety Engine** | **Exact Decimal-Parsed `BigInt` Cents & Basis Points** (`0` IEEE-754 drift · `1,000` fuzz invariants · Mandatory Safe Cap $S_{\max} = 1.00\%$ pool reserve · `4`-step `$20–$2,500` Slippage Ladder · $\sigma_T = \sigma_{4\text{h}}\sqrt{\Delta t}$ Volatility across `24H / 72H / 7D` · Fail-Closed `VETO` & Uncertainty Deductions · `$0.00` Audit ↔ Portfolio Exit Parity · Cryptographic HMAC `HTTP 403` Gate) |
| **Mobile-Only UX** | **Native Android APK** (`npx solana-mobile@latest create` · `expo-web3js-minimal`): **QR Camera Scanner** (`expo-camera`), **Differentiated Haptics** (`expo-haptics`), **3-Second Anti-Impulse Hold Lock** (cryptographically verified on server via HMAC), **Amount-Parameterized 1-Tap Buy on Jupiter**, and **Paper Balance vs. Real Liquid Exit** |
| **Solana Mobile Layer** | **Mobile Wallet Adapter (`@wallet-ui/react-native-web3js`)** on **Devnet** (Fake Wallet with auto-airdrop fallback) & **Mainnet** (Seeker / Seed Vault) + **32-Byte `PublicKey` Validation & Bounded RPC Timeouts** + **SHA-256 Attested Memo Stamp (`@solana/spl-memo`)** + **Seeker Genesis Token (`SGT`)** Token-2022 `tokenGroupMember` detection + live **`SKR`** preset |
| **Data Attribution** | **[Data powered by CoinGecko API](https://www.coingecko.com/en/api)** *(official clickable logo + text across all views)* · Solscan · GeckoTerminal |
| **License** | Apache-2.0 |

> ### `Native Android APK (Zero WebView/PWA) · Exact BigInt Fee + Slippage · σ√Δt Volatility (24H/72H/7D) · HMAC HTTP 403 Gate · Wallet Portfolio & Real Liquid Exit · QR Camera + Haptics · MWA + SGT + SKR · 0 Leaked Keys`
>
> Everyday mobile users on Solana do not want candlestick terminals — they want to know in 2 seconds whether a token shared on X, Telegram, or via a QR code is **real or a trap**, **how many exact dollars they get back after `30 bps` CPMM LP fees and $x \cdot y = k$ slippage** for any buy size (`$1–$100,000`), and **what their Solana wallet portfolio is truly worth after exit slippage**.
>
> **KAMI** is a single-screen native Android app built for **Solana Seeker**. Scan a QR code, paste any CA or DexScreener/GeckoTerminal/Solscan link, type `"gold"` / `"dollar"` / `"SKR"`, or switch to the **Wallet Portfolio** tracker powered by **CoinGecko API**. KAMI computes a fail-closed **0–100 verdict** (`SAFE` `75–100` / `WARN` `45–74` / `NO TRADE` `<45` or `VETO`), scales realized volatility by $\sqrt{\Delta t}$ across `24H / 72H / 7D`, vibrates the phone by risk tier, locks high-risk tokens behind both a **3-second physical hold** and an **HMAC-verified server `HTTP 403` gate**, surfaces a live-scored **Safe Alternative** (`$0.00` divergence) with amount-parameterized **Buy on Jupiter**, and seals a SHA-256 attested **KAMI Audit Stamp** on Solana via **Mobile Wallet Adapter**.

---

## For Judges: Verify in 60 Seconds

### Option A — Run the 8-Stage Automated Verification Suite Locally

```bash
# 1. Configure server-only COINGECKO_API_KEY
cp .env.example .env

# 2. Run the 8-stage Principal Judge verification suite:
#    [1/8] Exact string-parsed BigInt cents, 32-byte Base58 validation & 1,000 AMM fuzz invariants
#    [2/8] Realized volatility sqrt(Delta t) scaling across 24H / 72H / 7D
#    [3/8] Fail-closed VETO + Unknown-honeypot/missing-holder penalties + HMAC 3s hold challenge
#    [4/8] HTTP 405/400/413, 32-byte Base58 rejection & CSP/nosniff/DENY headers
#    [5/8] Live CoinGecko 24H/72H/7D volatility, inAmount Jupiter URL & 0-diff SafeAlternative
#    [6/8] DexScreener pool URL -> token mint resolver & anti-bypass server HTTP 403 gate
#    [7/8] CoinGecko Wallet Portfolio + $0.00 single-pool exit parity with /api/audit
#    [8/8] Repository-wide anti-leak secret scan & official clickable CoinGecko attribution check
npm test

# 3. Verify native mobile TypeScript & ESLint checks (0 errors)
cd mobile && npx tsc --noEmit && npm run lint:check
```

### Option B — Test the Installable Android APK
1. Install [`kami.apk`](https://github.com/Abrahavv/KAMI-Seekers/releases) on a **Solana Seeker**, Android phone, or Android emulator with **Fake Wallet**.
2. Tap **`Risk Demo`** → feel the double-pulse warning haptic, inspect the `NO TRADE` verdict and exact `BigInt` net exit & slippage loss, tap **`Verify Server HTTP 403 Gate →`** to inspect live `HTTP 403` enforcement, hold 3 seconds to test the **Anti-Impulse Lock**, or audit/buy the live **Safe Alternative (`USDC`)**.
3. Tap **`GLDx`** or **`SKR`** → switch horizons between **`24H` / `72H` / `7D`** ($\sigma\sqrt{\Delta t}$), enter any custom USD amount (`$1 – $100,000`) or tap **`$20` / `$100` / `$500` / `$2,500`**, tap **`Buy on Jupiter ↗`**, or test **`Scan QR`**.
4. Switch to **`Wallet Portfolio`** → auto-track your connected MWA wallet, paste any 32-byte Solana wallet address, or tap **`SKR Holder`** / **`RWA Wallet`** to inspect `Current Balance` vs. `Real Liquid Exit` (`$0.00` single-pool parity with Token Scanner), `Allocation`, and unified `Transactions` (swaps + transfers).
5. Tap **`Connect Wallet & Sign $100 Audit Stamp`** → MWA connects (auto-airdropping Devnet SOL if your Fake Wallet has `0 SOL`), signs the SHA-256 attested Memo transaction with bounded RPC timeouts, and opens Solana Explorer.

### Live KAMI Interface Captures (Live CoinGecko Telemetry)

| 1. Token Scanner & Live Market Presets | 2. `100 SAFE` Verdict, $\sigma\sqrt{\Delta t}$ Timeframes & Slippage Ladder |
| :---: | :---: |
| ![KAMI Token Scanner & Live Presets](docs/screenshots/01-scanner-home.png) | ![KAMI Safe Verdict, S_max, Volatility & Slippage Ladder](docs/screenshots/02-safe-audit-ladder.png) |

| 3. `NO TRADE` Fail-Closed `HTTP 403` Gate & Live Safe Alternative | 4. Wallet Portfolio, Real Liquid Exit & Unified Holdings |
| :---: | :---: |
| ![KAMI Fail-Closed Veto, HTTP 403 Gate & Safe Alternative](docs/screenshots/03-no-trade-gate.png) | ![KAMI Wallet Portfolio & Real Liquid Exit](docs/screenshots/04-wallet-portfolio.png) |

---

## 1. Core Capabilities

1. **Pre-Buy Token Safety Terminal & Multi-Horizon Quant Calculator (`Token Scanner` Mode):**
   - Audits **any valid 32-byte Solana CA** (SPL, Token-2022, RWA, memecoin), pasted/shared links (DexScreener, GeckoTerminal, Solscan, Birdeye, Jupiter, X), scanned **QR codes** (`expo-camera`), or human keywords (`"gold"`, `"dollar"`, `"SKR"`), backed by **4 Live Market Intelligence Presets** (`USDC`, `GLDx`, `SKR`, live `Risk Demo`).
   - Features a **Custom USD Buy Calculator (`$1 – $100,000`)**, **Mandatory Safe Single-Order Cap ($S_{\max} = 1.00\%$ of executable pool reserve)**, **4-Step `BigInt` Slippage & `30 bps` CPMM LP Fee Ladder (`$20 · $100 · $500 · $2,500`)**, **`24H / 72H / 7D` Price Trajectory & $\sigma\sqrt{\Delta t}$ Realized Volatility**, **Per-Trade Quote-Aware `BUY/SELL` Order Flow Bar**, **6-Cell Security Radar**, **Live DEX Swaps Tape**, and amount-parameterized **`Buy $<amount> on Jupiter ↗`** links.
2. **Solana Wallet Portfolio, Current Coins & Real Liquid Exit (`Wallet Portfolio` Mode — Powered by CoinGecko API):**
   - Queries **4 CoinGecko Wallet endpoints + chunked (`<= 30`) `tokens/multi?include=top_pools`** in parallel: **Current Balances** (`/onchain/wallets/{address}/balances?networks=solana`), **Wallet PnL** (`/onchain/wallets/{address}/pnl?networks=solana`), **DEX Swaps** (`/wallets/{address}/trades`), and **On-Chain Transfers** (`/wallets/{address}/transfers`).
   - Computes **Current Balance (Paper USD)** alongside **Real Liquid Exit (exact `BigInt` net cash after `30 bps` CPMM LP fee + $x \cdot y = k$ slippage against each holding's single-pool executable reserve — `$0.00` divergence from `/api/audit` and zero synthetic liquidity floors)**, **Weighted 24h Portfolio Change**, **Unrealized/Realized PnL**, and **Wallet Health Score (`0–100`)**.
3. **Phone-Only Tactile Protection & Cryptographic Server-Enforced MWA Attestation:**
   - **Differentiated Haptics (`expo-haptics`)** + **3-Second Physical Anti-Impulse Hold Lock** on `NO TRADE` (`RED`) tokens, enforced on the backend via HMAC-SHA256 signed challenge timestamps (`>= 3,000 ms` elapsed required on `POST /api/attest`, returning `HTTP 403 Forbidden` against premature or forged client requests) and verifiable **Solana Memo Program** audit stamps with **Seeker Genesis Token (`SGT`)** Token-2022 `tokenGroupMember` verification.

---

## 2. Deterministic Audit, Math & Mobile Pipeline

```mermaid
flowchart LR
    A["QR Camera / Paste CA or Pool URL / Keyword / Wallet Portfolio"] --> B["KAMI Native Android (mobile/)"]
    B -->|"HTTPS (Zero API Keys)"| C["Vercel Serverless Proxy (api/audit, api/wallet, api/attest)"]
    C -->|"x-cg-pro-api-key (Server Env)"| D["CoinGecko Analyst Onchain API (14 Routes)"]
    D --> E["Exact BigInt AMM + σ√Δt Volatility + Fail-Closed Veto (lib/riskMath, verdict & walletPnl)"]
    E --> B
    B -->|"3s Physical Hold + HMAC Challenge -> POST /api/attest (HTTP 403)"| F["Mobile Wallet Adapter (Fake Wallet / Seeker Seed Vault)"]
    F --> G["SHA-256 Attested Solana Memo Stamp + SGT Token-2022 Check"]
```

### Exact `BigInt` AMM, $\sigma\sqrt{\Delta t}$ Volatility & Fail-Closed Invariants (`lib/riskMath.mjs`, `lib/verdict.mjs`)

| Invariant | Exact Formulation (`10,000 bps = 100%`) | Guarantee |
| :--- | :--- | :--- |
| **`cents_conservation`** | $\Delta x_{\text{after}} = \lfloor 9970 \cdot \Delta x / 10000 \rfloor,\quad \Delta y_{\text{net}} = \lfloor (R_q \cdot \Delta x_{\text{after}}) / (R_q + \Delta x_{\text{after}}) \rfloor$ | Decimal-string parsed `BigInt` cents (`netOut + lpFee + slippage === inCents`), `0` IEEE-754 drift across 1,000 fuzz cases. |
| **`executable_reserve_parity`** | $L_{\text{exec}} = \min(L_{\text{topPool}}, L_{\text{tokenTotal}}),\quad R_q = \lfloor L_{\text{exec}} / 2 \rfloor$ | Identical single-pool executable reserve used in both `/api/audit` and `/api/wallet` (`$0.00` divergence, zero synthetic floors). |
| **`sqrt_dt_volatility`** | $\sigma_T = \sigma_{4\text{h}} \cdot \sqrt{N_T},\quad N_{24\text{H}}=6,\; N_{72\text{H}}=18,\; N_{7\text{D}}=42$ | Realized log-return volatility scales strictly by $\sqrt{3}$ (`72H`) and $\sqrt{7}$ (`7D`) relative to `24H`. |
| **`fail_closed_hmac_gate`** | $(\neg\text{info} \lor p \le 0 \lor L_{\text{exec}} < \$1\text{K} \lor \text{honeypot}) \Rightarrow \text{VETO};\; \text{RED} \land \Delta t_{\text{HMAC}} < 3\text{s} \Rightarrow \text{HTTP } 403$ | Missing feeds, dead pools, or premature/forged RED unlock requests fail closed on the server; unknown honeypot or missing holders incur explicit fail-closed deductions. |
| **`live_alternative_parity`** | $\text{SafeAlt.score}(m, A) \equiv \text{Audit.score}(m, A)$ | Safe Alternative cards run the exact same live engine (`0` points and `$0.00` divergence). |

---

## 3. How CoinGecko API is Used

All requests run strictly server-side in [`lib/coingecko.mjs`](lib/coingecko.mjs), [`lib/preSwapCheck.mjs`](lib/preSwapCheck.mjs), [`lib/verdict.mjs`](lib/verdict.mjs), and [`lib/walletPnl.mjs`](lib/walletPnl.mjs). `COINGECKO_API_KEY` never leaves server environment variables:

1. **Token Security & Distribution (`/onchain/networks/solana/tokens/{mint}/info`):** Fetches `mint_authority`, `freeze_authority`, `is_honeypot`, `gt_score`, `gt_verified`, holder counts, and `https://`-validated token icons (vetoing if `/info` is missing and deducting fail-closed penalties if honeypot scan is `Unknown`).
2. **Pool Reserves, Age & Orientation (`/onchain/networks/solana/tokens/{mint}/pools?page=1`):** Resolves top pool executable reserve, 24h volume, seasoned pool age, and `base_token` vs. `quote_token` orientation.
3. **Pool-to-Mint Resolver (`/onchain/networks/solana/pools/{poolAddress}`):** Translates pasted DexScreener / GeckoTerminal pool URLs into their underlying 32-byte Solana token mint.
4. **Top Holders Concentration (`/onchain/networks/solana/tokens/{mint}/top_holders`):** Computes top-10 wallet supply share (applying a `-15` fail-closed uncertainty deduction if unavailable on unregulated tokens).
5. **Per-Trade Quote-Aware Order Flow (`/onchain/networks/solana/tokens/{mint}/trades`):** Resolves exact buy vs. sell trade direction per transaction (`to_token_address === mint` vs. `from_token_address === mint`, handling multi-pool base/quote trades accurately) and discovers live active Solana buyers.
6. **Quote-Aware Pool OHLCV & $\sigma\sqrt{\Delta t}$ Horizons (`/onchain/networks/solana/pools/{pool}/ohlcv/hour?aggregate=4&limit=43&token={base|quote}`):** Computes `24H`, `72H`, and `7D` returns, ranges, and $\sqrt{\Delta t}$-scaled realized volatility bound directly to the active top pool.
7. **Chunked Multi-Token & Spot Reference (`/onchain/networks/solana/tokens/multi/{mints}?include=top_pools` chunked `<= 30`, `/simple/price`, `/onchain/search/pools`, `/onchain/networks/solana/new_pools`):** Powers keyword search, live thin-pool risk discovery, and single-pool portfolio exit parity.
8. **Wallet Balances, PnL, DEX Swaps & Transfers (`/onchain/wallets/{address}/balances?networks=solana`, `/onchain/wallets/{address}/pnl?networks=solana`, `/onchain/networks/solana/wallets/{address}/trades`, `/onchain/networks/solana/wallets/{address}/transfers`):** Powers **Wallet Portfolio** with `Paper Balance` vs. `Real Liquid Exit`, `BigInt` PnL aggregation, allocation breakdown, and unified swap + transfer history.

Official clickable attribution (**"Data powered by CoinGecko API"** + `coingecko-logo.svg` → `https://www.coingecko.com/en/api`) is permanently displayed in the unified brand footer across every screen.

---

## 4. How Solana Mobile is Used

- **Official Native Template:** Created with `npx solana-mobile@latest create mobile -t expo-web3js-minimal` (`com.kami.seeker`, 100% native Android Expo/React Native, zero WebView/PWA).
- **Real 32-Byte Base58 `PublicKey` Validation & Bounded RPC Timeouts:** Validates every Solana address via `@solana/web3.js` `new PublicKey` (`byteLength === 32`) on mobile and exact 32-byte Base58 decoding on backend, wrapping all RPC calls and `confirmTransaction` in explicit timeouts (`8s–22s`) + retry backoff with configurable RPC endpoints (`EXPO_PUBLIC_SOLANA_DEVNET_RPC_URL` / `EXPO_PUBLIC_SOLANA_MAINNET_RPC_URL`).
- **Mobile Wallet Adapter (`@wallet-ui/react-native-web3js`):** Connect, disconnect, and `Devnet` / `Mainnet` switching for **Fake Wallet** and **Seeker Seed Vault**.
- **HMAC-Gated On-Chain Memo Stamp (`@solana/spl-memo`):** Verifies `POST /api/attest` (`HTTP 403` enforced on vetoed or unlocked `< 3s` `RED` tokens), auto-checks Devnet SOL balance (requesting a Devnet airdrop if `< 0.00005 SOL`), signs `KAMI|v1|<SYM>|<SCORE>/100|<TIER>|$<AMT>|<MINT8>|<SHA12>`, and links to Solana Explorer.
- **Seeker Genesis Token (`SGT`) & `SKR`:** Inspects Token-2022 `tokenGroupMember` extension (`GT22s89nU4iWFkNXj1Bw6uYhJJWDRPpShHt4Bk8f99Te`) and raw `BigInt` atomic balances (dynamic decimals) to unlock the **Seeker Verified** badge.

---

## 5. Environment Configuration & Setup

### Root Backend (`.env.example`)
```ini
COINGECKO_API_KEY=your_analyst_key_here
# Optional: custom HMAC secret for server-enforced 3-second Anti-Impulse Hold tokens
# KAMI_ATTEST_SECRET=replace_with_32_byte_random_hex
```

### Mobile Client (`mobile/.env.example`)
```ini
EXPO_PUBLIC_API_URL=https://kami-seekers.vercel.app
EXPO_PUBLIC_SOLANA_DEVNET_RPC_URL=https://api.devnet.solana.com
EXPO_PUBLIC_SOLANA_MAINNET_RPC_URL=https://api.mainnet-beta.solana.com
```

---

## 6. Stack & Repository Layout

```text
KAMI-Seekers/
├── server.mjs                       # Node 18+ HTTP listener for local dev & proxy serving
├── vercel.json                      # Root rewrite + CSP, nosniff, DENY & CORS headers
├── package.json                     # Backend scripts (`npm start`, `npm test`)
├── .env.example                     # Server-only COINGECKO_API_KEY & optional KAMI_ATTEST_SECRET
├── api/
│   ├── health.js                    # GET / -> service health, endpoints & CoinGecko attribution
│   ├── audit.js                     # GET /api/audit?q=<ca|poolUrl|keyword>&amount=<1..100000>
│   ├── attest.js                    # POST /api/attest -> VETO + HMAC 3s hold HTTP 403 gate & Memo
│   ├── wallet.js                    # GET /api/wallet?address=<pubkey|demo|defi> -> Wallet Portfolio
│   └── presets.js                   # GET /api/presets -> 4 live-hydrated market presets
├── lib/
│   ├── appServer.mjs                # Shared HTTP router powering server.mjs and tests/verify.mjs
│   ├── riskMath.mjs                 # String-parsed BigInt AMM math, 32-byte Base58, σ√Δt & HMAC 3s gate
│   ├── catalog.mjs                  # Verified Solana reference metadata (zero synthetic score floors)
│   ├── coingecko.mjs                # Chunked (<=30) CoinGecko client, pool resolver, memoized env & LRU
│   ├── preSwapCheck.mjs             # Parallel security, single-pool reserve, per-trade flow & quote OHLCV
│   ├── verdict.mjs                  # Fail-closed 0-100 engine, 3 human answers & live Safe Alternative
│   ├── walletPnl.mjs                # BigInt Wallet Portfolio, $0.00 single-pool exit parity & transfers
│   ├── httpSecurity.mjs             # CSP/security headers, 16KB body cap, https icon guard & sanitizer
│   └── rateLimit.mjs                # Anti-eviction bounded LRU per-IP rate limiter
├── docs/
│   └── screenshots/                 # 4 live KAMI UI captures (Scanner, SAFE, NO TRADE 403, Portfolio)
├── tests/
│   └── verify.mjs                   # 8-stage Principal Judge verification suite (1,000 fuzz, live parity)
└── mobile/                          # Official `npx solana-mobile@latest create` native Android app
    ├── .env.example                 # Public proxy URL & configurable Devnet/Mainnet Solana RPC URLs
    ├── app.json                     # Android package `com.kami.seeker`, camera permission & EAS projectId
    ├── eas.json                     # Node 22.14.0 pinned cloud APK build profiles
    ├── eslint.config.js             # Expo flat ESLint config
    ├── metro.config.js              # Project-scoped Metro transform cache
    ├── package.json                 # Native Expo, MWA, @solana/web3.js & @solana/spl-memo dependencies
    ├── index.js                     # Entry point loading crypto polyfill + Expo Router
    ├── polyfill.js                  # Native `react-native-quick-crypto` installer
    ├── tsconfig.json                # Strict TypeScript configuration (`strict: true`)
    ├── assets/images/               # App icons + official brand marks (targetsfi, coingecko, solana)
    ├── app/
    │   ├── _layout.tsx              # Root Stack + dark StatusBar + AppProviders
    │   └── index.tsx                # 1-screen UI, AbortController, Scanner/Portfolio & CoinGecko footer
    ├── components/
    │   └── app-providers.tsx        # React Query + NetworkProvider + MobileWalletProvider
    ├── constants/
    │   ├── app-config.ts            # Proxy/RPC URLs + bounded `withRpcTimeout` & `withRpcRetry`
    │   └── theme.ts                 # Aevo obsidian dark palette (#07080A) & SAFE/WARN/NO TRADE tokens
    └── features/
        ├── network/
        │   ├── network-provider.tsx # Devnet/Mainnet cluster context & Solana Explorer URL builder
        │   └── use-network.tsx      # Hook for active Solana cluster
        └── kami/
            ├── types.ts             # Strict TypeScript contracts for verdicts, timeframes & portfolios
            ├── api.ts               # Real PublicKey validator, abortable client & amount-aware Jupiter URL
            ├── seeker.ts            # Token-2022 `tokenGroupMember` SGT detector & sanitized Memo builder
            └── components/
                ├── VerdictCard.tsx          # Score ring, synced USD input, 24H/72H/7D σ√Δt bars & ladder
                ├── SafeAlternativeCard.tsx  # Live 0-divergence safe alternative card + Jupiter buy CTA
                ├── AntiImpulseButton.tsx    # Veto lock, 3s haptic hold, HMAC 403 test, airdrop & MWA Memo
                ├── WalletPnlView.tsx        # Current coins, Real Liquid Exit, Allocation & Swaps+Transfers
                └── QrScannerModal.tsx       # Synchronous-locked native `expo-camera` QR modal
```

---

## 7. What This Repository Will Not Do

- **No exposed API keys:** `COINGECKO_API_KEY` never enters `mobile/` or Git history — verified automatically by stage `[8/8]` of `npm test`.
- **No synthetic liquidity floors or silent fail-opens:** Every score, Safe Alternative, and Wallet Real Liquid Exit is computed live from CoinGecko Onchain feeds; missing feeds, unknown honeypot scans, or dead pools (`<$1K`) incur deterministic fail-closed penalties or `VETO` (`HTTP 403`).
- **No wrapped web apps or PWAs:** Strictly native Android built from the official Solana Mobile template.
- **No custody of user funds & no financial advice:** Stateless pre-buy risk verification with local MWA signing powered by CoinGecko API.
