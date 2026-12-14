import { cgGet, withSingleflightCache } from './coingecko.mjs';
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
  usdToCentsBigInt
} from './riskMath.mjs';

const WALLET_TTL_MS = 45_000;
const DEMO_WALLET_TTL_MS = 3 * 60_000;

function toSignedUsd(val) {
  if (val == null) return 0;
  const n = Number(val);
  return Number.isFinite(n) ? Number(n.toFixed(2)) : 0;
}

function toPositiveNum(val) {
  const n = Number(val);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

/**
 * Discovers a live active Solana wallet holding tokens right now via recent BUY trades
 * on CoinGecko Onchain API (demo = SKR buyer, defi = GLDx buyer). Zero static hardcoded wallets.
 */
async function resolveLiveActiveWallet(kind = 'skr') {
  const targetMint = kind === 'defi' ? GLDX_MINT : SKR_MINT;
  return withSingleflightCache(`kami:live-wallet:v2:${kind}`, DEMO_WALLET_TTL_MS, async () => {
    const res = await cgGet(`/onchain/networks/solana/tokens/${encodeURIComponent(targetMint)}/trades`);
    const trades = Array.isArray(res.data?.data) ? [...res.data.data] : [];
    // Sort by largest USD trade volume first so demo wallets showcase meaningful active portfolios
    trades.sort((a, b) => Number(b.attributes?.volume_in_usd || 0) - Number(a.attributes?.volume_in_usd || 0));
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

async function fetchBatchTokenIcons(mints) {
  const unique = [...new Set(mints.filter(isValidSolanaAddress))].slice(0, 25);
  if (unique.length === 0) return {};
  try {
    const res = await cgGet(
      `/onchain/networks/solana/tokens/multi/${encodeURIComponent(unique.join(','))}`
    );
    const map = {};
    for (const item of res.data?.data || []) {
      const a = item.attributes || {};
      const rawImg = typeof a.image_url === 'string' ? a.image_url : '';
      if (a.address && rawImg && !rawImg.includes('missing')) {
        map[a.address] = rawImg;
      }
    }
    return map;
  } catch {
    return {};
  }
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
    const err = new Error('Invalid Solana wallet address (expected 32–44 base58 characters)');
    err.statusCode = 400;
    throw err;
  }

  return withSingleflightCache(`wallet-portfolio:v3:${walletAddress}`, WALLET_TTL_MS, async () => {
    const enc = encodeURIComponent(walletAddress);
    const [balRes, pnlRes, tradesRes, transfersRes] = await Promise.allSettled([
      cgGet(`/onchain/wallets/${enc}/balances?networks=solana`),
      cgGet(`/onchain/wallets/${enc}/pnl?networks=solana`),
      cgGet(`/onchain/networks/solana/wallets/${enc}/trades`),
      cgGet(`/onchain/networks/solana/wallets/${enc}/transfers`)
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

    // Enrich icons for current holdings in 1 multi-token batch call
    const topHoldingMints = rawBalances
      .map((b) => ({ mint: String(b.address || ''), val: toPositiveNum(b.value_usd) }))
      .sort((a, b) => b.val - a.val)
      .slice(0, 20)
      .map((x) => x.mint);
    const iconMap = await fetchBatchTokenIcons(topHoldingMints);

    // Exact BigInt portfolio aggregation: Paper Balance vs. Real Liquid Exit
    let totalPaperCents = 0n;
    let totalRealExitCents = 0n;
    let prev24hPortfolioUsd = 0;
    let trapHoldingsUsd = 0;

    const holdings = rawBalances
      .map((b) => {
        const mint = String(b.address || '');
        const isNativeSol = b.token_type === 'native' || mint === 'solana' || mint === SOL_MINT;
        const canonicalMint = isNativeSol ? SOL_MINT : mint;
        const catalog = ASSET_BY_MINT[canonicalMint] || null;
        const pnlStat = pnlByMint.get(canonicalMint) || pnlByMint.get(mint) || null;

        const balanceQty = toPositiveNum(b.balance);
        const priceUsd = toPositiveNum(b.price_usd);
        const valueUsd = toPositiveNum(b.value_usd);
        const chg24hPct = b.h24_price_change_percentage != null && Number.isFinite(Number(b.h24_price_change_percentage))
          ? Number(Number(b.h24_price_change_percentage).toFixed(2))
          : 0;
        const reserveUsd = isNativeSol
          ? Math.max(50_000_000, toPositiveNum(b.total_reserve_in_usd))
          : toPositiveNum(b.total_reserve_in_usd);

        const paperCents = usdToCentsBigInt(valueUsd);
        const ammExit = computeExactAmmExit(valueUsd, reserveUsd);
        totalPaperCents += paperCents;
        totalRealExitCents += ammExit.netOutCents;

        const denom = 1 + chg24hPct / 100;
        prev24hPortfolioUsd += denom > 0.05 ? valueUsd / denom : valueUsd;

        let liquidityTag = 'LIQUID';
        if (reserveUsd < 1_000 || (paperCents > 0n && ammExit.slippageBps >= 800)) {
          liquidityTag = 'TRAP';
          trapHoldingsUsd += valueUsd;
        } else if (reserveUsd < 50_000 || ammExit.slippageBps >= 200) {
          liquidityTag = 'THIN';
        }

        const avgBuyPriceUsd = pnlStat?.average_buy_price_usd != null
          ? Number(pnlStat.average_buy_price_usd)
          : null;
        const unrealizedPnlUsd = pnlStat?.unrealized_pnl_usd != null
          ? toSignedUsd(pnlStat.unrealized_pnl_usd)
          : null;
        const realizedPnlUsd = pnlStat?.realized_pnl_usd != null
          ? toSignedUsd(pnlStat.realized_pnl_usd)
          : null;

        return {
          mint: canonicalMint,
          symbol: String(b.symbol || catalog?.symbol || 'TOKEN').slice(0, 14),
          name: String(b.name || catalog?.name || 'Solana Asset').slice(0, 40),
          imageUrl: iconMap[canonicalMint] || catalog?.fallbackIcon || null,
          tokenType: String(b.token_type || 'spl'),
          balance: balanceQty,
          priceUsd,
          valueUsd: centsToUsdNumber(paperCents),
          netExitUsd: ammExit.netOutUsd,
          exitLossBps: ammExit.totalCostBps,
          change24hPct: chg24hPct,
          reserveUsd: Number(reserveUsd.toFixed(2)),
          liquidityTag,
          avgBuyPriceUsd: Number.isFinite(avgBuyPriceUsd) && avgBuyPriceUsd > 0 ? avgBuyPriceUsd : null,
          unrealizedPnlUsd,
          realizedPnlUsd,
          allocationPct: 0,
          jupiterUrl: canonicalMint === USDC_MINT
            ? `https://jup.ag/swap/${SOL_MINT}-${USDC_MINT}`
            : `https://jup.ag/swap/${USDC_MINT}-${canonicalMint}`,
          solscanUrl: `https://solscan.io/token/${canonicalMint}`
        };
      })
      .filter((h) => h.valueUsd >= 0.01 || h.balance > 0)
      .sort((a, b) => b.valueUsd - a.valueUsd);

    const paperBalanceUsd = centsToUsdNumber(totalPaperCents);
    const realLiquidExitUsd = centsToUsdNumber(totalRealExitCents);
    const illiquidHaircutUsd = centsToUsdNumber(
      totalPaperCents > totalRealExitCents ? totalPaperCents - totalRealExitCents : 0n
    );

    for (const h of holdings) {
      h.allocationPct = paperBalanceUsd > 0
        ? Number(((h.valueUsd / paperBalanceUsd) * 100).toFixed(1))
        : 0;
    }

    const change24hUsd = Number((paperBalanceUsd - prev24hPortfolioUsd).toFixed(2));
    const change24hPct = prev24hPortfolioUsd > 0
      ? Number((((paperBalanceUsd - prev24hPortfolioUsd) / prev24hPortfolioUsd) * 100).toFixed(2))
      : 0;

    const realizedPnlUsd = toSignedUsd(pnlAttrs.total_realized_pnl_usd);
    const unrealizedPnlUsd = toSignedUsd(pnlAttrs.total_unrealized_pnl_usd);
    const netPnlUsd = Number((realizedPnlUsd + unrealizedPnlUsd).toFixed(2));

    // Deterministic Wallet Health Score (0-100): penalizes illiquid/trap exposure & single-meme concentration
    let walletHealthScore = 100;
    const topHolding = holdings[0] || null;
    const isStableOrMajorTop = topHolding && (topHolding.mint === USDC_MINT || topHolding.mint === SOL_MINT || topHolding.mint === GLDX_MINT);
    if (topHolding && !isStableOrMajorTop) {
      if (topHolding.allocationPct >= 80) walletHealthScore -= 24;
      else if (topHolding.allocationPct >= 55) walletHealthScore -= 12;
    }
    const haircutPct = paperBalanceUsd > 0 ? (illiquidHaircutUsd / paperBalanceUsd) * 100 : 0;
    if (haircutPct >= 25) walletHealthScore -= 35;
    else if (haircutPct >= 10) walletHealthScore -= 18;
    else if (haircutPct >= 3) walletHealthScore -= 8;

    const trapSharePct = paperBalanceUsd > 0 ? (trapHoldingsUsd / paperBalanceUsd) * 100 : 0;
    if (trapSharePct >= 20) walletHealthScore -= 20;
    walletHealthScore = Math.max(10, Math.min(100, Math.round(walletHealthScore)));
    const walletHealthTier = walletHealthScore >= 75 ? 'GREEN' : walletHealthScore >= 45 ? 'YELLOW' : 'RED';

    // Allocation breakdown (top 5 + Others)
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
      allocations.push({
        symbol: 'Others',
        mint: null,
        valueUsd: Number(holdings.slice(5).reduce((s, h) => s + h.valueUsd, 0).toFixed(2)),
        pct: othersPct,
        liquidityTag: 'MIXED'
      });
    }

    // Historical PnL fallback tokens (for wallets that sold everything and currently hold $0)
    const tradedTokens = rawStats
      .filter((t) => isValidSolanaAddress(String(t.address || '')))
      .map((t) => {
        const buyUsd = toSignedUsd(t.total_buy_usd);
        const sellUsd = toSignedUsd(t.total_sell_usd);
        const realUsd = toSignedUsd(t.realized_pnl_usd);
        const unrealUsd = toSignedUsd(t.unrealized_pnl_usd);
        return {
          mint: String(t.address),
          symbol: String(t.symbol || 'TOKEN').slice(0, 14),
          name: String(t.name || 'Solana Token').slice(0, 40),
          realizedPnlUsd: realUsd,
          unrealizedPnlUsd: unrealUsd,
          netPnlUsd: Number((realUsd + unrealUsd).toFixed(2)),
          volumeUsd: Number((buyUsd + sellUsd).toFixed(2)),
          tradeCount: Number(t.total_buy_count || 0) + Number(t.total_sell_count || 0),
          solscanUrl: `https://solscan.io/token/${t.address}`
        };
      })
      .sort((a, b) => b.volumeUsd - a.volumeUsd)
      .slice(0, 10);

    // Unified Activity Feed: Recent DEX Swaps (/trades) + On-Chain Token Transfers (/transfers)
    const priceByMint = new Map();
    for (const h of holdings) {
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
        volumeUsd: toSignedUsd(a.volume_in_usd),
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
      // Skip tiny 0.000005 SOL rent/fee dust transfers
      if (a.symbol === 'SOL' && amt < 0.0001) continue;
      const rawMint = String(a.token_address || '');
      const mint = rawMint === '11111111111111111111111111111111' ? SOL_MINT : rawMint;
      const sym = String(a.symbol || symbolByMint.get(mint) || 'TOKEN').slice(0, 12);
      const dir = a.direction === 'out' ? 'OUT' : 'IN';
      const unitPx = priceByMint.get(mint) || 0;
      const estUsd = unitPx > 0 ? Number((amt * unitPx).toFixed(2)) : 0;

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
        volumeUsd: estUsd,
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
        holdingsCount: Number(balAttrs.total_holdings || holdings.length),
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
      holdings: holdings.slice(0, 20),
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
