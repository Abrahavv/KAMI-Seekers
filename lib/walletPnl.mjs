import {
  cgGet,
  fetchChunkedTokensMulti,
  fetchLiveSolanaMarket,
  withSingleflightCache
} from './coingecko.mjs';
import { isValidSolanaAddress } from './preSwapCheck.mjs';
import {
  ASSET_BY_MINT,
  COINGECKO_API_URL,
  GLDX_MINT,
  SKR_MINT,
  SOL_MINT,
  USDC_MINT
} from './catalog.mjs';
import {
  centsToUsdNumber,
  computeExactAmmExit,
  usdToCentsBigInt,
  usdToSignedCentsBigInt
} from './riskMath.mjs';
import { buildJupiterSwapUrl } from './verdict.mjs';

const WALLET_TTL_MS = 45_000;
const DEMO_WALLET_TTL_MS = 3 * 60_000;

function toPositiveNum(val) {
  const n = Number(val);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function toExactSignedUsd(val) {
  return centsToUsdNumber(usdToSignedCentsBigInt(val));
}

/**
 * Discovers a live active Solana wallet holding tokens right now via recent BUY trades
 * on CoinGecko Onchain API (demo = SKR buyer, defi = GLDx buyer).
 * Quote-aware: checks `to_token_address === targetMint` first so quote-token pools never pick sellers.
 */
async function resolveLiveActiveWallet(kind = 'skr') {
  const targetMint = kind === 'defi' ? GLDX_MINT : SKR_MINT;
  return withSingleflightCache(`kami:live-wallet:v3:${kind}`, DEMO_WALLET_TTL_MS, async () => {
    const res = await cgGet(`/onchain/networks/solana/tokens/${encodeURIComponent(targetMint)}/trades`);
    const trades = Array.isArray(res.data?.data) ? [...res.data.data] : [];
    trades.sort((a, b) => Number(b.attributes?.volume_in_usd || 0) - Number(a.attributes?.volume_in_usd || 0));

    // Pass 1: exact token-inflow buyers (to_token_address === targetMint)
    for (const tr of trades) {
      const a = tr.attributes || {};
      const addr = String(a.tx_from_address || '').trim();
      const toToken = String(a.to_token_address || '').trim();
      if (toToken === targetMint && isValidSolanaAddress(addr)) {
        return { address: addr };
      }
    }
    // Pass 2: fallback when token addresses are omitted in trade attributes
    for (const tr of trades) {
      const a = tr.attributes || {};
      const addr = String(a.tx_from_address || '').trim();
      if (a.kind === 'buy' && isValidSolanaAddress(addr)) {
        return { address: addr };
      }
    }
    for (const tr of trades) {
      const addr = String(tr.attributes?.tx_from_address || '').trim();
      if (isValidSolanaAddress(addr)) {
        return { address: addr };
      }
    }
    const err = new Error('Could not resolve live Solana wallet from CoinGecko feed');
    err.statusCode = 502;
    throw err;
  });
}

export async function runKamiWalletPnl(rawAddress) {
  const trimmed = String(rawAddress || '').trim();
  if (!trimmed) {
    const err = new Error('Missing wallet address (?address=<solana_pubkey|demo|defi>)');
    err.statusCode = 400;
    throw err;
  }

  let walletAddress = trimmed;
  let demoProfile = null;
  const lower = trimmed.toLowerCase();
  if (lower === 'demo' || lower === 'skr') {
    const demo = await resolveLiveActiveWallet('skr');
    walletAddress = demo.address;
    demoProfile = 'Live SKR Holder';
  } else if (lower === 'defi' || lower === 'rwa') {
    const demo = await resolveLiveActiveWallet('defi');
    walletAddress = demo.address;
    demoProfile = 'Live RWA / DeFi Wallet';
  } else if (!isValidSolanaAddress(walletAddress)) {
    const err = new Error('Invalid Solana wallet address (expected valid 32-byte Base58 PublicKey)');
    err.statusCode = 400;
    throw err;
  }

  return withSingleflightCache(`wallet-portfolio:v4:${walletAddress}`, WALLET_TTL_MS, async () => {
    const enc = encodeURIComponent(walletAddress);
    const [balRes, pnlRes, tradesRes, transfersRes, liveCatalogRes] = await Promise.allSettled([
      cgGet(`/onchain/wallets/${enc}/balances?networks=solana`),
      cgGet(`/onchain/wallets/${enc}/pnl?networks=solana`),
      cgGet(`/onchain/networks/solana/wallets/${enc}/trades`),
      cgGet(`/onchain/networks/solana/wallets/${enc}/transfers`),
      fetchLiveSolanaMarket()
    ]);

    if (
      balRes.status === 'rejected' &&
      pnlRes.status === 'rejected' &&
      tradesRes.status === 'rejected' &&
      transfersRes.status === 'rejected'
    ) {
      const upErr = new Error('CoinGecko Wallet Portfolio feed unavailable');
      upErr.statusCode = 502;
      throw upErr;
    }

    const liveByMint = liveCatalogRes.status === 'fulfilled'
      ? liveCatalogRes.value?.onchainByMint || {}
      : {};

    const balAttrs = balRes.status === 'fulfilled' ? balRes.value.data?.data?.attributes || {} : {};
    const rawBalances = Array.isArray(balAttrs.balances) ? balAttrs.balances : [];

    const pnlAttrs = pnlRes.status === 'fulfilled' ? pnlRes.value.data?.data?.attributes || {} : {};
    const rawStats = Array.isArray(pnlAttrs.token_stats) ? pnlAttrs.token_stats : [];
    const pnlByMint = new Map();
    const symbolByMint = new Map([
      [USDC_MINT, 'USDC'],
      [SOL_MINT, 'SOL'],
      [SKR_MINT, 'SKR'],
      [GLDX_MINT, 'GLDx']
    ]);

    for (const st of rawStats) {
      if (st?.address) {
        pnlByMint.set(String(st.address), st);
        if (st.symbol) symbolByMint.set(String(st.address), String(st.symbol));
      }
    }
    for (const b of rawBalances) {
      if (b?.address && b?.symbol) {
        symbolByMint.set(String(b.address), String(b.symbol));
      }
    }

    // Hydrate single-pool executable reserves & https icons via chunked (<= 30) tokens/multi?include=top_pools
    const topHoldingMints = rawBalances
      .map((b) => {
        const rawMint = String(b.address || '');
        const isNativeSol = b.token_type === 'native' || rawMint === 'solana' || rawMint === SOL_MINT;
        return {
          mint: isNativeSol ? SOL_MINT : rawMint,
          val: toPositiveNum(b.value_usd)
        };
      })
      .filter((x) => isValidSolanaAddress(x.mint))
      .sort((a, b) => b.val - a.val)
      .slice(0, 30)
      .map((x) => x.mint);

    let multiByMint = {};
    try {
      multiByMint = await fetchChunkedTokensMulti(topHoldingMints);
    } catch {
      multiByMint = {};
    }

    // Exact BigInt portfolio aggregation: Paper Balance vs. Single-Pool Executable Real Liquid Exit
    let totalPaperCents = 0n;
    let totalRealExitCents = 0n;
    let prev24hPortfolioCents = 0n;
    let trapHoldingsCents = 0n;

    const holdings = rawBalances
      .map((b) => {
        const mint = String(b.address || '');
        const isNativeSol = b.token_type === 'native' || mint === 'solana' || mint === SOL_MINT;
        const canonicalMint = isNativeSol ? SOL_MINT : mint;
        const catalog = ASSET_BY_MINT[canonicalMint] || null;
        const pnlStat = pnlByMint.get(canonicalMint) || pnlByMint.get(mint) || null;
        const multiInfo = multiByMint[canonicalMint] || liveByMint[canonicalMint] || null;

        const balanceQty = toPositiveNum(b.balance);
        const priceUsd = toPositiveNum(b.price_usd) || toPositiveNum(multiInfo?.dexPriceUsd);
        const valueUsd = toPositiveNum(b.value_usd);
        const chg24hPct = b.h24_price_change_percentage != null && Number.isFinite(Number(b.h24_price_change_percentage))
          ? Number(Number(b.h24_price_change_percentage).toFixed(2))
          : 0;

        // Single-pool executable reserve parity with /api/audit (zero hardcoded synthetic floors!)
        const balanceTotalReserve = toPositiveNum(b.total_reserve_in_usd);
        const executableReserveUsd = multiInfo && multiInfo.executableReserveUsd > 0
          ? Number(multiInfo.executableReserveUsd.toFixed(2))
          : Number(balanceTotalReserve.toFixed(2));

        const paperCents = usdToCentsBigInt(valueUsd);
        const ammExit = computeExactAmmExit(centsToUsdNumber(paperCents), executableReserveUsd);
        totalPaperCents += paperCents;
        totalRealExitCents += ammExit.netOutCents;

        // Exact BigInt basis-point discounting for 24h prior portfolio value
        const chgBps = BigInt(Math.round(chg24hPct * 100));
        const denomBps = 10_000n + chgBps;
        const prevCents = denomBps > 500n
          ? (paperCents * 10_000n) / denomBps
          : paperCents;
        prev24hPortfolioCents += prevCents;

        let liquidityTag = 'LIQUID';
        if (executableReserveUsd < 1_000 || (paperCents > 0n && ammExit.slippageBps >= 800)) {
          liquidityTag = 'TRAP';
          trapHoldingsCents += paperCents;
        } else if (executableReserveUsd < 50_000 || ammExit.slippageBps >= 200) {
          liquidityTag = 'THIN';
        }

        const avgBuyPriceUsd = pnlStat?.average_buy_price_usd != null
          ? Number(pnlStat.average_buy_price_usd)
          : null;
        const unrealizedPnlUsd = pnlStat?.unrealized_pnl_usd != null
          ? toExactSignedUsd(pnlStat.unrealized_pnl_usd)
          : null;
        const realizedPnlUsd = pnlStat?.realized_pnl_usd != null
          ? toExactSignedUsd(pnlStat.realized_pnl_usd)
          : null;

        return {
          mint: canonicalMint,
          symbol: String(b.symbol || catalog?.symbol || 'TOKEN').slice(0, 14),
          name: String(b.name || catalog?.name || 'Solana Asset').slice(0, 40),
          imageUrl: multiInfo?.imageUrl || catalog?.fallbackIcon || null,
          tokenType: String(b.token_type || 'spl'),
          balance: balanceQty,
          priceUsd,
          paperCents,
          valueUsd: centsToUsdNumber(paperCents),
          netExitUsd: ammExit.netOutUsd,
          exitLossBps: ammExit.totalCostBps,
          change24hPct: chg24hPct,
          reserveUsd: executableReserveUsd,
          liquidityTag,
          avgBuyPriceUsd: Number.isFinite(avgBuyPriceUsd) && avgBuyPriceUsd > 0 ? avgBuyPriceUsd : null,
          unrealizedPnlUsd,
          realizedPnlUsd,
          allocationPct: 0,
          jupiterUrl: buildJupiterSwapUrl(canonicalMint, 100),
          solscanUrl: `https://solscan.io/token/${canonicalMint}`
        };
      })
      .filter((h) => h.paperCents >= 1n || h.balance > 0)
      .sort((a, b) => (b.paperCents > a.paperCents ? 1 : b.paperCents < a.paperCents ? -1 : 0));

    const paperBalanceUsd = centsToUsdNumber(totalPaperCents);
    const realLiquidExitUsd = centsToUsdNumber(totalRealExitCents);
    const haircutCents = totalPaperCents > totalRealExitCents ? totalPaperCents - totalRealExitCents : 0n;
    const illiquidHaircutUsd = centsToUsdNumber(haircutCents);

    for (const h of holdings) {
      h.allocationPct = totalPaperCents > 0n
        ? Number((Number((h.paperCents * 10_000n) / totalPaperCents) / 100).toFixed(1))
        : 0;
    }

    const change24hCents = totalPaperCents - prev24hPortfolioCents;
    const change24hUsd = centsToUsdNumber(change24hCents);
    const change24hPct = prev24hPortfolioCents > 0n
      ? Number((Number((change24hCents * 10_000n) / prev24hPortfolioCents) / 100).toFixed(2))
      : 0;

    const realizedPnlCents = usdToSignedCentsBigInt(pnlAttrs.total_realized_pnl_usd);
    const unrealizedPnlCents = usdToSignedCentsBigInt(pnlAttrs.total_unrealized_pnl_usd);
    const netPnlCents = realizedPnlCents + unrealizedPnlCents;

    const realizedPnlUsd = centsToUsdNumber(realizedPnlCents);
    const unrealizedPnlUsd = centsToUsdNumber(unrealizedPnlCents);
    const netPnlUsd = centsToUsdNumber(netPnlCents);

    // Deterministic Wallet Health Score (0-100) using exact BigInt basis points
    let walletHealthScore = 100;
    const topHolding = holdings[0] || null;
    const isStableOrMajorTop = topHolding && (topHolding.mint === USDC_MINT || topHolding.mint === SOL_MINT || topHolding.mint === GLDX_MINT);
    if (topHolding && !isStableOrMajorTop) {
      if (topHolding.allocationPct >= 80) walletHealthScore -= 24;
      else if (topHolding.allocationPct >= 55) walletHealthScore -= 12;
    }
    const haircutBps = totalPaperCents > 0n ? Number((haircutCents * 10_000n) / totalPaperCents) : 0;
    if (haircutBps >= 2500) walletHealthScore -= 35;
    else if (haircutBps >= 1000) walletHealthScore -= 18;
    else if (haircutBps >= 300) walletHealthScore -= 8;

    const trapShareBps = totalPaperCents > 0n ? Number((trapHoldingsCents * 10_000n) / totalPaperCents) : 0;
    if (trapShareBps >= 2000) walletHealthScore -= 20;
    walletHealthScore = Math.max(10, Math.min(100, Math.round(walletHealthScore)));
    const walletHealthTier = walletHealthScore >= 75 ? 'GREEN' : walletHealthScore >= 45 ? 'YELLOW' : 'RED';

    // Allocation breakdown (top 5 + Others in exact BigInt cents)
    const allocations = holdings.slice(0, 5).map((h) => ({
      symbol: h.symbol,
      mint: h.mint,
      valueUsd: h.valueUsd,
      pct: h.allocationPct,
      liquidityTag: h.liquidityTag
    }));
    const othersPct = Number(
      Math.max(0, 100 - allocations.reduce((s, a) => s + a.pct, 0)).toFixed(1)
    );
    if (holdings.length > 5 && othersPct >= 0.2) {
      const othersCents = holdings.slice(5).reduce((s, h) => s + h.paperCents, 0n);
      allocations.push({
        symbol: 'Others',
        mint: null,
        valueUsd: centsToUsdNumber(othersCents),
        pct: othersPct,
        liquidityTag: 'MIXED'
      });
    }

    // Clean internal BigInt field before JSON serialization
    const publicHoldings = holdings.slice(0, 20).map(({ paperCents, ...rest }) => rest);

    // Historical PnL fallback tokens (exact BigInt cents summation)
    const tradedTokens = rawStats
      .filter((t) => isValidSolanaAddress(String(t.address || '')))
      .map((t) => {
        const buyCents = usdToSignedCentsBigInt(t.total_buy_usd);
        const sellCents = usdToSignedCentsBigInt(t.total_sell_usd);
        const realCents = usdToSignedCentsBigInt(t.realized_pnl_usd);
        const unrealCents = usdToSignedCentsBigInt(t.unrealized_pnl_usd);
        return {
          mint: String(t.address),
          symbol: String(t.symbol || 'TOKEN').slice(0, 14),
          name: String(t.name || 'Solana Token').slice(0, 40),
          realizedPnlUsd: centsToUsdNumber(realCents),
          unrealizedPnlUsd: centsToUsdNumber(unrealCents),
          netPnlUsd: centsToUsdNumber(realCents + unrealCents),
          volumeUsd: centsToUsdNumber(buyCents + sellCents),
          tradeCount: Number(t.total_buy_count || 0) + Number(t.total_sell_count || 0),
          solscanUrl: `https://solscan.io/token/${t.address}`
        };
      })
      .sort((a, b) => b.volumeUsd - a.volumeUsd)
      .slice(0, 10);

    // Unified Activity Feed: Recent DEX Swaps (/trades) + On-Chain Token Transfers (/transfers)
    const priceByMint = new Map();
    for (const h of publicHoldings) {
      if (h.mint && h.priceUsd > 0) priceByMint.set(h.mint, h.priceUsd);
    }

    const rawTrades = tradesRes.status === 'fulfilled' && Array.isArray(tradesRes.value.data?.data)
      ? tradesRes.value.data.data
      : [];
    const seenSwapHashes = new Set();
    const swapItems = rawTrades.slice(0, 12).map((tr) => {
      const a = tr.attributes || {};
      const fromMint = String(a.from_token_address || '');
      const toMint = String(a.to_token_address || '');
      const fromSym = symbolByMint.get(fromMint) || (fromMint ? `${fromMint.slice(0, 4)}..` : 'TOKEN');
      const toSym = symbolByMint.get(toMint) || (toMint ? `${toMint.slice(0, 4)}..` : 'TOKEN');
      const targetMint =
        toMint && toMint !== USDC_MINT && toMint !== SOL_MINT
          ? toMint
          : (fromMint || toMint);
      const txHash = String(a.tx_hash || '');
      if (txHash) seenSwapHashes.add(txHash);
      return {
        txHash,
        kind: a.kind === 'sell' ? 'SELL' : 'BUY',
        dex: String(a.pool_dex || 'solana-dex'),
        fromSymbol: fromSym,
        toSymbol: toSym,
        fromAmount: toPositiveNum(a.from_token_amount),
        toAmount: toPositiveNum(a.to_token_amount),
        volumeUsd: toExactSignedUsd(a.volume_in_usd),
        timestamp: a.block_timestamp || null,
        targetMint: isValidSolanaAddress(targetMint) ? targetMint : null,
        solscanTxUrl: txHash ? `https://solscan.io/tx/${txHash}` : null
      };
    });

    const rawTransfers = transfersRes.status === 'fulfilled' && Array.isArray(transfersRes.value.data?.data)
      ? transfersRes.value.data.data
      : [];
    const transferItems = [];
    for (const tf of rawTransfers) {
      const a = tf.attributes || {};
      const txHash = String(a.tx_hash || '');
      if (txHash && seenSwapHashes.has(txHash)) continue;
      const amt = toPositiveNum(a.amount);
      if (a.symbol === 'SOL' && amt < 0.0001) continue;
      const rawMint = String(a.token_address || '');
      const mint = rawMint === '11111111111111111111111111111111' ? SOL_MINT : rawMint;
      const sym = String(a.symbol || symbolByMint.get(mint) || 'TOKEN').slice(0, 12);
      const dir = a.direction === 'out' ? 'OUT' : 'IN';
      const unitPx = priceByMint.get(mint) || 0;
      const estCents = unitPx > 0 ? usdToCentsBigInt(amt * unitPx) : 0n;

      transferItems.push({
        txHash,
        kind: dir,
        dex: 'transfer',
        fromSymbol: dir === 'OUT' ? sym : (a.from_address ? `${String(a.from_address).slice(0, 4)}..` : 'Sender'),
        toSymbol: dir === 'IN' ? sym : (a.to_address ? `${String(a.to_address).slice(0, 4)}..` : 'Recipient'),
        fromAmount: dir === 'OUT' ? amt : 0,
        toAmount: dir === 'IN' ? amt : 0,
        amount: amt,
        symbol: sym,
        volumeUsd: centsToUsdNumber(estCents),
        timestamp: a.block_timestamp || null,
        targetMint: isValidSolanaAddress(mint) ? mint : null,
        solscanTxUrl: txHash ? `https://solscan.io/tx/${txHash}` : null
      });
      if (transferItems.length >= 12) break;
    }

    const recentTrades = [...swapItems, ...transferItems]
      .sort((a, b) => (Date.parse(b.timestamp || '') || 0) - (Date.parse(a.timestamp || '') || 0))
      .slice(0, 12);

    return {
      asOfTs: Date.now(),
      walletAddress,
      isLiveDemo: Boolean(demoProfile),
      demoProfile,
      summary: {
        currentBalanceUsd: paperBalanceUsd,
        realLiquidExitUsd,
        illiquidHaircutUsd,
        holdingsCount: Number(balAttrs.total_holdings || publicHoldings.length),
        change24hUsd,
        change24hPct,
        realizedPnlUsd,
        unrealizedPnlUsd,
        netPnlUsd,
        walletHealthScore,
        walletHealthTier,
        totalTokensTraded: Number(pnlAttrs.total_tokens || rawStats.length || 0),
        topHoldingSymbol: topHolding?.symbol || null,
        topHoldingSharePct: topHolding?.allocationPct || 0
      },
      holdings: publicHoldings,
      allocations,
      tokens: tradedTokens,
      recentTrades,
      links: {
        solscanWallet: `https://solscan.io/account/${walletAddress}`,
        coingeckoApi: COINGECKO_API_URL
      },
      attribution: 'Data powered by CoinGecko API'
    };
  });
}
