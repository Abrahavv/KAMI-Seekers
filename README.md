# KAMI

**Scan-before-you-buy mobile safety scanner & Solana Wallet Portfolio/PnL Tracker for Solana Seeker — a native Android app that turns live CoinGecko Onchain security, liquidity, holder, trade, and Wallet PnL telemetry into a deterministic 0–100 safety verdict with exact `BigInt` AMM fee + slippage math, haptic risk alerts, a 3-second physical Anti-Impulse Lock, server-enforced `HTTP 403` pre-sign gating, and Mobile Wallet Adapter on-chain audit stamps.**

| | |
| --- | --- |
| **Track** | Long Tail: Seeker Mobile Apps with CoinGecko Data |
| **Installable APK** | **[GitHub Releases — KAMI Android APK](https://github.com/Abrahavv/KAMI-Seekers/releases)** |
| **Live Proxy API** | **https://kami-seekers.vercel.app/** *(server-side CoinGecko proxy — zero keys in APK)* |
| **Built by** | **TargetsFi** (`targetsfi`) · *Simple targets, efficient returns.* |
| **Coverage** | **Any Solana SPL / Token-2022 Contract Address (CA)**, DEX & explorer links (DexScreener, GeckoTerminal, Solscan, Birdeye, Jupiter, X), QR codes, human keywords (`"gold"`, `"dollar"`, `"SKR"`), **4 Live Market Presets** (`USDC`, `GLDx`, `SKR`, live `Risk Demo`) + **Solana Wallet Portfolio & PnL Tracker** |
| **CoinGecko Layer** | **CoinGecko Analyst Pro Onchain API** (strictly server-side): Token Security Info, Token Top Pools, Pool-to-Mint Resolver, Top Holders, Recent Trades, Base & Quote `OHLCV`, Universal Pool Search, `new_pools`, `simple/price`, **Wallet Current Balances (`/onchain/wallets/{address}/balances`)**, **Wallet PnL (`/wallets/{address}/pnl`)**, **Wallet Swaps (`/wallets/{address}/trades`)** & **Wallet Transfers (`/wallets/{address}/transfers`)** |
| **Quant & Safety Engine** | **Exact `BigInt` Cents & Basis Points** (`0` IEEE-754 drift · `1,000` fuzz invariants · Mandatory Safe Cap $S_{\max}$ at `1.00%` pool reserve · `4`-step `$20–$2,500` Slippage Ladder + Custom USD Buy Calculator · Fail-Closed `VETO` · `0`-diff Safe Alternative parity · Server `HTTP 403` Gate) |
| **Mobile-Only UX** | **Native Android APK** (`npx solana-mobile@latest create` · `expo-web3js-minimal`): **QR Camera Scanner** (`expo-camera`), **Differentiated Haptics** (`expo-haptics`), **3-Second Anti-Impulse Hold Lock** (gating both Jupiter Swap & Solana Stamp on `NO TRADE` tokens), **Custom `$` Amount + 1-Tap Buy on Jupiter**, and **Paper Balance vs. Real Liquid Exit** |
| **Solana Mobile Layer** | **Mobile Wallet Adapter (`@wallet-ui/react-native-web3js`)** on **Devnet** (Fake Wallet with auto-airdrop fallback) & **Mainnet** (Seeker / Seed Vault) + **SHA-256 Attested Memo Stamp (`@solana/spl-memo`)** + **Seeker Genesis Token (`SGT`)** detection + live **`SKR`** preset |
| **Data Attribution** | **[Data powered by CoinGecko API](https://www.coingecko.com/en/api)** *(clickable across all mobile views)* · Solscan · GeckoTerminal |
| **License** | Apache-2.0 |

> ### `Native Android APK (Zero WebView/PWA) · Exact BigInt Fee + Slippage · Fail-Closed HTTP 403 Gate · Wallet Portfolio & PnL Tracker · QR Camera + Haptics · 3s Anti-Impulse Lock · MWA + SGT + SKR · 0 Leaked Keys`
>
> Everyday mobile users on Solana do not want candlestick terminals — they want to know in 2 seconds whether a token shared on X, Telegram, or via a QR code is **real or a trap**, **how many exact dollars they get back after `30 bps` LP fees and $x \cdot y = k$ slippage** for any buy size (`$1–$100,000`), and **how their Solana wallet portfolio and PnL are performing**.
>
> **KAMI** is a single-screen native Android app built for **Solana Seeker**. Scan a QR code, paste any CA or DexScreener/GeckoTerminal/Solscan link, type `"gold"` / `"dollar"` / `"SKR"`, or switch to the **Wallet Portfolio** tracker powered by **CoinGecko API**. KAMI computes a fail-closed **0–100 verdict** (`SAFE` `75–100` / `WARN` `45–74` / `NO TRADE` `<45` or `VETO`), vibrates the phone by risk tier, locks high-risk tokens behind both a **3-second physical hold** and a **server-enforced `HTTP 403` gate**, surfaces a live-scored **Safe Alternative** (`0`-point divergence) with 1-tap **Buy on Jupiter**, and seals a SHA-256 attested **KAMI Audit Stamp** on Solana via **Mobile Wallet Adapter**.

---

## For Judges: Verify in 60 Seconds

### Option A — Run the 7-Stage Automated Verification Suite Locally

```bash
# 1. Configure server-only COINGECKO_API_KEY
cp .env.example .env

# 2. Run the 7-stage automated verification suite:
#    [1/7] Exact BigInt cents conservation & 1,000 fuzz monotonicity invariants
#    [2/7] Fail-closed VETO on missing security feed, null price, dead pool (<$1K) & honeypot
#    [3/7] HTTP 405/400/413 enforcement & security headers (nosniff, DENY, Referrer-Policy)
#    [4/7] Live CoinGecko audit & 0-divergence SafeAlternative === Audit parity
#    [5/7] DexScreener pool URL -> token mint resolution & server HTTP 403 attestation gate
#    [6/7] Solana Wallet Portfolio & PnL Tracker via CoinGecko API (/api/wallet?address=demo)
#    [7/7] Repository-wide anti-leak secret scan & clickable CoinGecko attribution check
npm test

# 3. Verify native mobile TypeScript compilation (0 errors)
cd mobile && npx tsc --noEmit
```

### Option B — Test the Installable Android APK
1. Install the `.apk` from **[GitHub Releases](https://github.com/Abrahavv/KAMI-Seekers/releases)** on a **Solana Seeker**, Android phone, or Android emulator with **Fake Wallet**.
2. Tap **`Risk Demo`** → feel the double-pulse warning haptic, inspect the `NO TRADE` verdict and exact `BigInt` net exit & slippage loss, tap **`Test 403 Gate`** to see live server `HTTP 403` enforcement, hold 3 seconds to test the **Anti-Impulse Lock**, or buy/audit the live **Safe Alternative (`USDC`)**.
3. Tap **`GLDx`** or **`SKR`** → enter any custom USD amount (`$1 – $100,000`) or tap **`$20` / `$100` / `$500` / `$2,500`**, tap **`Buy on Jupiter ↗`**, or test **`Scan QR`**.
4. Switch to **`Wallet Portfolio`** → auto-track your connected MWA wallet, paste any Solana wallet address, or tap **`SKR Holder`** / **`RWA Wallet`** to inspect `Current Balance` vs. `Real Liquid Exit`, `Allocation`, and unified `Transactions` (swaps + transfers) — and tap **`Audit $<amount>`** or **`Buy $<amount> Jupiter ↗`** on any coin held.
5. Tap **`Connect Wallet & Sign Audit Stamp`** → MWA connects (auto-airdropping Devnet SOL if your Fake Wallet has `0 SOL`), signs the SHA-256 attested Memo transaction, and opens Solana Explorer.

### Live App Screenshots

| Token Scanner & Live Market Intelligence | `100 SAFE` Verdict, Custom USD Calculator & BigInt Slippage Ladder |
| :---: | :---: |
| ![KAMI Token Scanner & Live Presets](docs/screenshots/01-scanner-home.png) | ![KAMI Safe Verdict, S_max & Slippage Ladder](docs/screenshots/02-safe-audit-ladder.png) |

### Before vs. After (Browser Tabs & Raw DEX Tools vs. KAMI)

| Dimension | Generic DEX / Browser Tabs | KAMI (Native Solana Seeker App) |
| :--- | :--- | :--- |
| **Input & Pool URLs** | Manual 44-char CA copying; pool URLs break token lookups | **Native QR camera**, 1-tap **Paste** (auto-resolves both token CAs & DexScreener/GeckoTerminal pool URLs), human search & **4 live chips** |
| **Execution Math** | Float approximations, hidden LP fees, multi-pool sum illusions | **Exact `BigInt` cents/bps** (`30 bps` LP fee + $x \cdot y = k$ impact on single-pool executable depth, capped by total reserve) |
| **Fail-Closed Safety** | Dead pools or failed security feeds silently pass | **Fail-closed `VETO`** (`$0`/null price, `<$1K` pool, honeypot, or missing `/info` feed) + **Server `HTTP 403` Attestation Gate** |
| **Impulse Protection** | Passive banners users ignore before losing funds | **Differentiated native haptics** + **physical 3-second hold lock** before MWA opens |
| **Wallet Portfolio & PnL** | Fragmented explorers or empty Devnet screens | **Wallet Portfolio & Real Liquid Exit powered by CoinGecko API** (`/api/wallet`) + 1-tap **`SKR Holder` / `RWA Wallet`** & holding risk audit |

---

## 1. Core Capabilities

1. **Pre-Buy Token Safety Terminal & Custom Jupiter Calculator (`Token Scanner` Mode):**
   - Audits **any Solana CA** (SPL, Token-2022, RWA, memecoin), pasted/shared links (DexScreener, GeckoTerminal, Solscan, Birdeye, Jupiter, X), scanned **QR codes** (`expo-camera`), or human keywords (`"gold"`, `"dollar"`, `"SKR"`), backed by **4 Live Market Intelligence Presets** (`USDC`, `GLDx`, `SKR`, live `Risk Demo`) hydrated with real-time prices, `24h %`, and pool TVL.
   - Features a **Custom USD Buy Calculator (`$1 – $100,000`)**, **Mandatory Safe Single-Order Cap ($S_{\max} = 1.00\%$ of active pool reserve)**, **4-Step `BigInt` Slippage & `30 bps` LP Fee Ladder (`$20 · $100 · $500 · $2,500`)**, **7D Pool Price Trajectory**, **Bicolor `BUY/SELL` Order Flow Bar**, **6-Cell Security Radar**, **Live DEX Swaps Tape**, and direct **`Buy $<amount> on Jupiter ↗`** links on every token and **Safe Alternative Card**.
2. **Solana Wallet Portfolio, Current Coins & Real Liquid Exit (`Wallet Portfolio` Mode — Powered by CoinGecko API):**
   - Combines **4 CoinGecko Wallet endpoints in parallel**: **Current Balances** (`/onchain/wallets/{address}/balances?networks=solana`), **Wallet PnL** (`/onchain/wallets/{address}/pnl?networks=solana`), **DEX Swaps** (`/wallets/{address}/trades`), and **On-Chain Transfers** (`/wallets/{address}/transfers`).
   - Computes **Current Balance (Paper USD)** alongside **Real Liquid Exit (`BigInt` net cash after `30 bps` LP fee + $x \cdot y = k$ slippage against each holding's live `total_reserve_in_usd`)**, **Weighted 24h Portfolio Change**, **Unrealized/Realized PnL**, and **Wallet Health Score (`0–100`)**.
   - Organizes every wallet into **3 sub-views (`Coins` · `Allocation` · `Transactions`)** with official circular icons, `LIQUID / THIN / TRAP` badges, custom `$` Jupiter buy size, **1-tap `Buy on Jupiter ↗`**, and **1-tap `Audit`** on every coin currently held.
3. **Phone-Only Tactile Protection & Server-Enforced MWA Attestation:**
   - **Differentiated Haptics (`expo-haptics`)** + **3-Second Physical Anti-Impulse Hold Lock** on `NO TRADE` tokens, backed by `POST /api/attest` (`HTTP 403 Forbidden` on vetoed or locked tokens) and verifiable **Solana Memo Program** audit stamps with **Seeker Genesis Token (`SGT`)** detection.

---

## 2. Deterministic Audit, Math & Mobile Pipeline

```mermaid
flowchart LR
    A["QR Camera / Paste CA or Pool URL / Keyword / Wallet Portfolio"] --> B["KAMI Native Android (mobile/)"]
    B -->|"HTTPS (Zero API Keys)"| C["Vercel Serverless Proxy (api/audit, api/wallet, api/attest)"]
    C -->|"x-cg-pro-api-key (Server Env)"| D["CoinGecko Analyst Onchain API (14 Routes)"]
    D --> E["Exact BigInt AMM Math + Fail-Closed Veto + Wallet PnL (lib/riskMath, verdict & walletPnl)"]
    E --> B
    B -->|"3s Anti-Impulse Hold + POST /api/attest (HTTP 403 Gate)"| F["Mobile Wallet Adapter (Fake Wallet / Seeker Seed Vault)"]
    F --> G["SHA-256 Attested Solana Memo Stamp + SGT Verification"]
```

### Exact `BigInt` AMM Exit & Fail-Closed Invariants (`lib/riskMath.mjs`, `lib/verdict.mjs`)

| Invariant | Exact Integer Formulation (`10,000 bps = 100%`) | Guarantee |
| :--- | :--- | :--- |
| **`cents_conservation`** | $\Delta x_{\text{after}} = \lfloor 9970 \cdot \Delta x / 10000 \rfloor,\quad \Delta y_{\text{net}} = \lfloor (R_q \cdot \Delta x_{\text{after}}) / (R_q + \Delta x_{\text{after}}) \rfloor$ | Exact integer cents (`netOut + lpFee + slippage === inCents`), `0` IEEE-754 drift across `$20 / $100 / $500 / $2,500` and custom sizes. |
| **`executable_reserve_cap`** | $L_{\text{exec}} = \min(L_{\text{topPool}}, L_{\text{tokenTotal}}),\quad R_q = \lfloor L_{\text{exec}} / 2 \rfloor$ | Evaluates exit slippage on single-pool executable depth rather than fragmented 10-pool sums. |
| **`fail_closed_veto`** | $(\neg\text{info} \lor p \le 0 \lor L_{\text{exec}} < \$1\text{K} \lor \text{honeypot}) \Rightarrow (\text{VETO} \land \text{HTTP } 403)$ | Missing security feeds, null prices, or dead pools force `NO TRADE` (`VETO`) and hard-block `/api/attest` with `HTTP 403`. |
| **`live_alternative_parity`** | $\text{SafeAlt.score}(m, A) \equiv \text{Audit.score}(m, A)$ | Safe Alternative cards run the exact same live engine (`0` points and `$0.00` divergence when tapped). |

---

## 3. How CoinGecko API is Used

All requests run strictly server-side in [`lib/coingecko.mjs`](lib/coingecko.mjs), [`lib/preSwapCheck.mjs`](lib/preSwapCheck.mjs), [`lib/verdict.mjs`](lib/verdict.mjs), and [`lib/walletPnl.mjs`](lib/walletPnl.mjs) on Vercel (`https://kami-seekers.vercel.app`). `COINGECKO_API_KEY` never leaves server environment variables:

1. **Token Security & Distribution (`/onchain/networks/solana/tokens/{mint}/info`):** Fetches `mint_authority`, `freeze_authority`, `is_honeypot`, `gt_score`, `gt_verified`, holder counts, and token icons (fail-closed if unavailable).
2. **Pool Reserves, Age & Orientation (`/onchain/networks/solana/tokens/{mint}/pools?page=1`):** Resolves top pool reserves, 24h volume, seasoned pool age, and `base_token` vs. `quote_token` orientation.
3. **Pool-to-Mint Resolver (`/onchain/networks/solana/pools/{poolAddress}`):** Automatically translates pasted DexScreener / GeckoTerminal pool URLs into their underlying Solana token mint.
4. **Top Holders Concentration (`/onchain/networks/solana/tokens/{mint}/top_holders`):** Computes top-10 wallet supply share.
5. **Quote-Aware Order Flow (`/onchain/networks/solana/tokens/{mint}/trades`):** Measures buy/sell volume pressure (inverting sides when the audited token is `quote_token`) and discovers live active Solana traders.
6. **Quote-Aware Pool OHLCV (`/onchain/networks/solana/pools/{pool}/ohlcv/hour?aggregate=4&limit=42&token={base|quote}`):** Derives accurate 24h & 7d price deltas on both base and quote pools.
7. **Chunked Multi-Token & Spot Reference (`/onchain/networks/solana/tokens/multi/{mints}` chunked `<= 30`, `/simple/price`, `/onchain/search/pools`, `/onchain/networks/solana/new_pools`):** Powers keyword resolution and live low-liquidity risk discovery.
8. **Wallet Current Balances, PnL, DEX Swaps & Transfers (`/onchain/wallets/{address}/balances?networks=solana`, `/onchain/wallets/{address}/pnl?networks=solana`, `/onchain/networks/solana/wallets/{address}/trades` & `/onchain/networks/solana/wallets/{address}/transfers`):** Powers the **Wallet Portfolio** mode with current coins held, `Real Liquid Exit`, weighted 24h change, realized/unrealized PnL, allocation breakdown, and unified swap + transfer history directly from CoinGecko API.

Official clickable attribution (`coingecko-logo.svg` → `https://www.coingecko.com/en/api`) is rendered in a single unified brand footer across the app.

---

## 4. How Solana Mobile is Used

- **Official Native Template:** Created with `npx solana-mobile@latest create mobile -t expo-web3js-minimal` (100% native Android Expo/React Native, zero WebView/PWA).
- **Mobile Wallet Adapter (`@wallet-ui/react-native-web3js`):** Seamless connect, disconnect, and `Devnet` / `Mainnet` cluster switching for **Fake Wallet** and **Seeker Seed Vault**.
- **Server-Attested On-Chain Memo Stamp (`@solana/spl-memo`):** Calls `POST /api/attest` (enforcing `HTTP 403` on vetoed/locked tokens), auto-checks Devnet SOL balance (requesting an automatic Devnet airdrop if `< 0.00005 SOL` so fresh Fake Wallets never fail), signs `KAMI|v1|<SYM>|<SCORE>/100|<TIER>|$<AMT>|<MINT8>|<SHA12>`, and links to Solana Explorer.
- **Seeker Genesis Token (`SGT`) & `SKR`:** Detects Token-2022 SGT membership (`GT22s89nU4iWFkNXj1Bw6uYhJJWDRPpShHt4Bk8f99Te`) on-chain to unlock the **Seeker Verified** badge, and features live `SKR` (`SKRbvo6Gf7GondiT3BbTfuRDPqLWei4j2Qy2NPGZhW3`) presets and trader feeds.

---

## 5. Built vs. Roadmap

`●` = built & verified · `—` = not claimed.

| Capability | Built & Verified | Roadmap | Status Today |
| :--- | :---: | :---: | :--- |
| **Exact `BigInt` AMM Exit Math + Fail-Closed Veto + `0`-Diff Safe Alternative** | ● | — | ✅ Verified across 1,000 fuzz cases & live CoinGecko feeds (`npm test`) |
| **Hardened Vercel Proxy (`/api/audit`, `/api/wallet`, `/api/attest`, `/api/presets`)** | ● | — | ✅ Strict `400/403/405/413`, bounded LRU/FIFO, pool URL resolver & security headers |
| **Wallet Portfolio & PnL Tracker with CoinGecko API + 1-Tap Holding Risk Audit** | ● | — | ✅ Live in `api/wallet.js` & `WalletPnlView.tsx` |
| **Native Android App (`expo-camera` QR, Haptics, 3s Hold Lock, MWA, SGT, Auto-Airdrop)** | ● | — | ✅ `tsc --noEmit` & React 19 ESLint pass with `0` errors; EAS APK configured in `mobile/eas.json` |
| **Atomic In-App Jupiter Swap Execution & Android System Share-Target Plugin** | — | ● | Planned post-hackathon for 1-signature capped swaps from the Safe Alternative card |

---

## 6. Stack & Repository Layout

```text
KAMI-Seekers/
├── server.mjs                       # Unconditional Node 18+ listener compatible with Vercel & local dev
├── vercel.json                      # Root rewrite + global security & CORS headers
├── package.json                     # Scripts (`npm start`, `npm test`)
├── .env.example                     # Server-only COINGECKO_API_KEY template
├── api/
│   ├── health.js                    # GET / -> service health & endpoints
│   ├── audit.js                     # GET /api/audit?q=<ca|poolUrl|keyword>&amount=<1..100000>
│   ├── attest.js                    # POST /api/attest -> server-enforced HTTP 403 gate & SHA-256 Memo
│   ├── wallet.js                    # GET /api/wallet?address=<pubkey|demo|defi> -> CoinGecko Wallet Portfolio
│   └── presets.js                   # GET /api/presets -> 4 live-hydrated market presets
├── lib/
│   ├── appServer.mjs                # Shared HTTP router powering both server.mjs and tests/verify.mjs
│   ├── riskMath.mjs                 # Exact BigInt cents/bps AMM math, S_max cap, 4-step ladder & SHA-256 digest
│   ├── catalog.mjs                  # Verified Solana reference metadata (zero synthetic score floors)
│   ├── coingecko.mjs                # Chunked (<=30) CoinGecko client, pool resolver, LRU & backoff
│   ├── preSwapCheck.mjs             # Parallel onchain security, single-pool reserve cap & quote OHLCV
│   ├── verdict.mjs                  # Fail-closed 0-100 engine, 3 human answers & live Safe Alternative
│   ├── walletPnl.mjs                # CoinGecko Wallet Portfolio, PnL & Solana DEX trades aggregator
│   ├── httpSecurity.mjs             # Security headers, 16KB body cap, URL guard & error sanitizer
│   └── rateLimit.mjs                # Bounded FIFO/LRU per-IP rate limiter
├── docs/
│   └── screenshots/                 # Real mobile interface captures embedded in README.md
├── tests/
│   └── verify.mjs                   # 7-stage automated verification suite (1,000 fuzz, live parity, anti-leak)
└── mobile/                          # Official `npx solana-mobile@latest create` native Android app
    ├── app.json                     # Android package `com.kami.seeker`, camera permission & EAS projectId
    ├── eas.json                     # Node 22.14.0 pinned cloud APK build profiles
    ├── assets/images/                   # Official icons & brand marks (targetsfi-logo.png, coingecko-logo.svg, solana-logo.svg)
    ├── app/
    │   ├── _layout.tsx                  # Root Stack + dark StatusBar + MWA providers
    │   └── index.tsx                    # 1-screen UI, AbortController anti-race, Scanner/Portfolio switch, QR & unified brand footer
    ├── constants/
    │   ├── app-config.ts                # Proxy URL + Devnet/Mainnet clusters
    │   └── theme.ts                     # Aevo obsidian dark palette (#07080A) & SAFE/WARN/NO TRADE labels
    └── features/kami/
        ├── types.ts                     # Strict TypeScript interfaces
        ├── api.ts                       # Abortable proxy client, presets loader, Jupiter URL builder & URL parser
        ├── seeker.ts                    # Token-2022 SGT detector & sanitized Memo fallback
        └── components/
            ├── VerdictCard.tsx          # Token icon, SAFE/WARN/NO TRADE ring, custom USD input, S_max ladder, 7D bars & DEX tape
            ├── SafeAlternativeCard.tsx  # Live-scored 0-divergence safe alternative card with Audit & Jupiter buy actions
            ├── AntiImpulseButton.tsx    # Veto lock, 3s haptic hold, Jupiter swap CTA, 403 gate test, Devnet airdrop & MWA Memo
            ├── WalletPnlView.tsx        # Current wallet coins, Real Liquid Exit, Allocation, Swaps+Transfers & Jupiter/Audit actions
            └── QrScannerModal.tsx       # Synchronous-locked native `expo-camera` QR modal
```

---

## 7. What This Repository Will Not Do

- **No exposed API keys:** `COINGECKO_API_KEY` never enters `mobile/` or Git history — verified automatically by stage `[7/7]` of `npm test`.
- **No synthetic risk scores or silent fail-opens:** Every score and Safe Alternative is computed live from CoinGecko Onchain feeds; missing feeds or dead pools (`<$1K`) fail closed to `NO TRADE` (`VETO`, `HTTP 403`).
- **No wrapped web apps or PWAs:** Strictly native Android built from the official Solana Mobile template.
- **No custody of user funds & no financial advice:** Stateless pre-buy risk verification with local MWA signing powered by CoinGecko API.
