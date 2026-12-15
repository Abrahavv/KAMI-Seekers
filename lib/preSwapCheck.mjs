import { cgGet, withSingleflightCache, fetchLiveSolanaMarket } from './coingecko.mjs';
import { ASSETS, ALLOWED_MINTS } from './catalog.mjs';
import { sanitizeHttpsImageUrl } from './httpSecurity.mjs';
import { computeTimeframeMetrics, isValidSolanaAddress } from './riskMath.mjs';

export { isValidSolanaAddress };

const CHECK_TTL_MS = 45_000;

function fmtDaysAge(createdAtIso) {
  if (!createdAtIso) return { days: null, label: 'Unknown' };
  const ts = Date.parse(createdAtIso);
  if (!Number.isFinite(ts)) return { days: null, label: 'Unknown' };
  const days = Math.max(0, Math.floor((Date.now() - ts) / 86_400_000));
  if (days >= 365) return { days, label: `${days}d (${(days / 365).toFixed(1)}y)` };
  return { days, label: `${days} days` };
}

function invertBasePctChangeToQuote(basePctChange) {
  if (basePctChange == null || !Number.isFinite(basePctChange)) return null;
  const denom = 100 + basePctChange;
  if (denom <= 1) return null;
  return Number(((-basePctChange / denom) * 100).toFixed(2));
}

async function fetchPool7dSparkline(poolAddress, isQuoteToken = false) {
  if (!poolAddress) return null;
  try {
    const tokenParam = isQuoteToken ? '&token=quote' : '';
    const res = await cgGet(
      `/onchain/networks/solana/pools/${encodeURIComponent(poolAddress)}/ohlcv/hour?aggregate=4&limit=43${tokenParam}`
    );
    const list = res.data?.data?.attributes?.ohlcv_list;
    if (!Array.isArray(list) || list.length < 2) return null;

    const chrono = [...list].reverse();
    const closes = [];
    let low = Infinity;
    let high = -Infinity;

    for (const c of chrono) {
      const h = Number(c[2]);
      const l = Number(c[3]);
      const close = Number(c[4]);
      if (Number.isFinite(close) && close > 0) closes.push(close);
      if (Number.isFinite(l) && l > 0 && l < low) low = l;
      if (Number.isFinite(h) && h > 0 && h > high) high = h;
    }
    if (closes.length < 2) return null;

    const tfMetrics = computeTimeframeMetrics(closes, 4);
    const h7d = tfMetrics?.horizons?.['7D'];
    const h24 = tfMetrics?.horizons?.['24H'];

    // Only report OHLCV 24h change when at least 6 x 4h intervals (7 closes = 24h) exist
    const change24hFromOhlcv = closes.length >= 7 && h24
      ? h24.changePct
      : null;

    return {
      poolAddress,
      isQuoteToken,
      prices: closes,
      low: Number.isFinite(low) ? low : Math.min(...closes),
      high: Number.isFinite(high) ? high : Math.max(...closes),
      change7dPct: h7d ? h7d.changePct : 0,
      change24hFromOhlcv,
      timeframes: tfMetrics?.horizons || null
    };
  } catch {
    return null;
  }
}

export async function runPreSwapTokenCheck(rawMint) {
  const mint = String(rawMint || '').trim();
  if (!isValidSolanaAddress(mint)) {
    const badErr = new Error('Invalid Solana token address (expected valid 32-byte Base58 PublicKey)');
    badErr.statusCode = 400;
    throw badErr;
  }

  return withSingleflightCache(`preswap:v5:${mint}`, CHECK_TTL_MS, async () => {
    const enc = encodeURIComponent(mint);
    const [infoRes, poolsRes, holdersRes, tradesRes] = await Promise.allSettled([
      cgGet(`/onchain/networks/solana/tokens/${enc}/info`),
      cgGet(`/onchain/networks/solana/tokens/${enc}/pools?page=1`),
      cgGet(`/onchain/networks/solana/tokens/${enc}/top_holders`),
      cgGet(`/onchain/networks/solana/tokens/${enc}/trades`)
    ]);

    const infoAvailable =
      infoRes.status === 'fulfilled' && Boolean(infoRes.value?.data?.data?.attributes);
    const infoAttrs = infoAvailable ? infoRes.value.data.data.attributes : {};
    const poolsList = poolsRes.status === 'fulfilled' && Array.isArray(poolsRes.value.data?.data)
      ? poolsRes.value.data.data
      : [];
    const holdersList = holdersRes.status === 'fulfilled' && Array.isArray(holdersRes.value.data?.data?.attributes?.holders)
      ? holdersRes.value.data.data.attributes.holders
      : [];
    const tradesList = tradesRes.status === 'fulfilled' && Array.isArray(tradesRes.value.data?.data)
      ? tradesRes.value.data.data
      : [];

    if (!infoAttrs.symbol && poolsList.length === 0) {
      const notFoundErr = new Error('Token not found on Solana via CoinGecko Onchain API');
      notFoundErr.statusCode = 404;
      throw notFoundErr;
    }

    let sumTopPoolsReserveUsd = 0;
    let totalVol24hUsd = 0;
    let oldestPoolTs = Infinity;
    let oldestPoolIso = null;
    const candidatePools = [];
    const expectedTokenRelId = `solana_${mint}`;

    for (const p of poolsList.slice(0, 10)) {
      const a = p.attributes || {};
      const rel = p.relationships || {};
      const resUsd = Number(a.reserve_in_usd || 0);
      const vol24 = Number(a.volume_usd?.h24 || 0);
      if (Number.isFinite(resUsd) && resUsd > 0) sumTopPoolsReserveUsd += resUsd;
      if (Number.isFinite(vol24) && vol24 > 0) totalVol24hUsd += vol24;

      const isQuoteToken =
        rel.quote_token?.data?.id === expectedTokenRelId &&
        rel.base_token?.data?.id !== expectedTokenRelId;
      const tokenPriceUsd = isQuoteToken
        ? (a.quote_token_price_usd != null ? Number(a.quote_token_price_usd) : null)
        : (a.base_token_price_usd != null ? Number(a.base_token_price_usd) : null);

      candidatePools.push({
        name: a.name || 'Solana Pool',
        address: a.address || null,
        reserveUsd: Number.isFinite(resUsd) && resUsd > 0 ? resUsd : 0,
        vol24hUsd: Number.isFinite(vol24) && vol24 > 0 ? vol24 : 0,
        isQuoteToken,
        tokenPriceUsd: Number.isFinite(tokenPriceUsd) && tokenPriceUsd > 0 ? tokenPriceUsd : null,
        baseChange24hPct: a.price_change_percentage?.h24 != null ? Number(a.price_change_percentage.h24) : null,
        createdAt: a.pool_created_at || null
      });

      if (a.pool_created_at) {
        const ts = Date.parse(a.pool_created_at);
        if (Number.isFinite(ts) && ts < oldestPoolTs) {
          oldestPoolTs = ts;
          oldestPoolIso = a.pool_created_at;
        }
      }
    }

    candidatePools.sort((a, b) => b.reserveUsd - a.reserveUsd);
    const topPool = candidatePools[0] || null;
    const catalogMatch = ASSETS.find((a) => a.mint === mint) || null;
    const isRegulatedIssuer = Boolean(catalogMatch?.regulatedIssuer);

    // Parallelize top-pool OHLCV and catalog live market check (zero sequential waterfall)
    const [topPoolSparkline, liveMarket] = await Promise.all([
      topPool?.address ? fetchPool7dSparkline(topPool.address, topPool.isQuoteToken) : Promise.resolve(null),
      catalogMatch ? fetchLiveSolanaMarket().catch(() => null) : Promise.resolve(null)
    ]);

    let sparkline7d = topPoolSparkline;
    if (!sparkline7d && candidatePools[1]?.address) {
      sparkline7d = await fetchPool7dSparkline(candidatePools[1].address, candidatePools[1].isQuoteToken);
    }

    const poolAge = fmtDaysAge(oldestPoolIso || topPool?.createdAt);

    let catalogSpotChg24 = null;
    let catalogMultiVol24 = null;
    let catalogMultiLiq = null;
    let catalogDexPrice = null;
    if (catalogMatch && liveMarket) {
      const oc = liveMarket.onchainByMint?.[mint];
      const sp = liveMarket.spot?.[catalogMatch.refId];
      if (sp?.usd_24h_change != null) catalogSpotChg24 = Number(Number(sp.usd_24h_change).toFixed(2));
      if (oc?.volume24hUsd) catalogMultiVol24 = Number(oc.volume24hUsd.toFixed(2));
      if (oc?.totalReserveUsd) catalogMultiLiq = Number(oc.totalReserveUsd.toFixed(2));
      if (oc?.dexPriceUsd) catalogDexPrice = Number(oc.dexPriceUsd);
    }

    const totalReserveCap = catalogMultiLiq && catalogMultiLiq > 0
      ? catalogMultiLiq
      : sumTopPoolsReserveUsd;
    const topPoolReserveUsd = topPool ? topPool.reserveUsd : 0;
    // Fail-closed single-pool executable reserve: capped against token total reserve to block spoofed exotic pairs
    const executableReserveUsd = topPoolReserveUsd > 0
      ? Math.min(topPoolReserveUsd, totalReserveCap > 0 ? totalReserveCap : topPoolReserveUsd)
      : 0;

    const liquidityStatus =
      executableReserveUsd >= 500_000 ? 'GOOD' : executableReserveUsd >= 100_000 ? 'FAIR' : 'RISK';

    const rawMintAuth = String(infoAttrs.mint_authority || '').toLowerCase();
    const rawFreezeAuth = String(infoAttrs.freeze_authority || '').toLowerCase();
    const rawHoneypot = String(infoAttrs.is_honeypot || '').toLowerCase();

    const mintAuthActive = rawMintAuth === 'yes';
    const freezeAuthActive = rawFreezeAuth === 'yes';
    const isHoneypot = rawHoneypot === 'yes';
    const honeypotVerifiedSafe = rawHoneypot === 'no';

    const mintAuthLabel = !infoAvailable
      ? 'Unavailable'
      : rawMintAuth === 'yes' ? 'Active' : rawMintAuth === 'no' ? 'Revoked' : 'n/a';
    const freezeAuthLabel = !infoAvailable
      ? 'Unavailable'
      : rawFreezeAuth === 'yes' ? 'Active' : rawFreezeAuth === 'no' ? 'Revoked' : 'n/a';
    const honeypotLabel = !infoAvailable
      ? 'Unavailable'
      : rawHoneypot === 'yes' ? 'YES (RISK)' : rawHoneypot === 'no' ? 'No' : 'Unknown';

    const holdersCount = infoAttrs.holders?.count != null ? Number(infoAttrs.holders.count) : null;
    const infoTop10 = infoAttrs.holders?.distribution_percentage?.top_10 != null
      ? Number(infoAttrs.holders.distribution_percentage.top_10)
      : null;
    const calcTop10 = holdersList.length > 0
      ? Number(holdersList.slice(0, 10).reduce((s, h) => s + Number(h.percentage || 0), 0).toFixed(2))
      : null;
    const top10Pct = infoTop10 ?? calcTop10;

    // Exact per-trade token direction resolution (handles multi-pool base & quote trades accurately)
    let buyCount = 0;
    let sellCount = 0;
    let buyVolUsd = 0;
    let sellVolUsd = 0;
    const fallbackInvert = Boolean(topPool?.isQuoteToken);
    const recentTrades = [];

    for (const tr of tradesList) {
      const a = tr.attributes || {};
      const vol = Number(a.volume_in_usd || 0);
      const fromToken = String(a.from_token_address || '').trim();
      const toToken = String(a.to_token_address || '').trim();
      const rawKind = a.kind;

      let effectiveKind;
      if (toToken === mint && fromToken !== mint) {
        effectiveKind = 'buy';
      } else if (fromToken === mint && toToken !== mint) {
        effectiveKind = 'sell';
      } else {
        effectiveKind = fallbackInvert
          ? (rawKind === 'buy' ? 'sell' : rawKind === 'sell' ? 'buy' : rawKind)
          : rawKind;
      }

      if (effectiveKind === 'buy') {
        buyCount++;
        if (Number.isFinite(vol) && vol > 0) buyVolUsd += vol;
      } else if (effectiveKind === 'sell') {
        sellCount++;
        if (Number.isFinite(vol) && vol > 0) sellVolUsd += vol;
      }

      if (recentTrades.length < 5 && (effectiveKind === 'buy' || effectiveKind === 'sell')) {
        const txHash = String(a.tx_hash || '');
        recentTrades.push({
          kind: effectiveKind === 'sell' ? 'SELL' : 'BUY',
          volumeUsd: Number.isFinite(vol) && vol > 0 ? Number(vol.toFixed(2)) : 0,
          timestamp: a.block_timestamp || null,
          makerShort: a.tx_from_address ? `${String(a.tx_from_address).slice(0, 4)}...${String(a.tx_from_address).slice(-4)}` : null,
          txHash,
          solscanTxUrl: txHash ? `https://solscan.io/tx/${txHash}` : null
        });
      }
    }

    const totalVol = buyVolUsd + sellVolUsd;
    const totalTrades = buyCount + sellCount;
    const sellPressurePct = totalVol > 0
      ? Number(((sellVolUsd / totalVol) * 100).toFixed(1))
      : totalTrades > 0
        ? Number(((sellCount / totalTrades) * 100).toFixed(1))
        : 50;
    const buyPressurePct = Number((100 - sellPressurePct).toFixed(1));

    const gtScore = infoAttrs.gt_score != null ? Math.round(Number(infoAttrs.gt_score)) : null;
    const safeImg = sanitizeHttpsImageUrl(infoAttrs.image_url);
    const symbol = infoAttrs.symbol || catalogMatch?.symbol || topPool?.name?.split('/')[0]?.trim() || 'TOKEN';
    const name = infoAttrs.name || catalogMatch?.name || 'Solana Token';
    const cgId = infoAttrs.coingecko_coin_id || catalogMatch?.cgId || null;

    const categoryBadge = catalogMatch
      ? `${catalogMatch.category} · ${catalogMatch.issuer}`
      : infoAttrs.gt_verified
        ? 'Verified · Solana'
        : 'Solana SPL';

    const rawResolvedPrice = topPool?.tokenPriceUsd ?? catalogDexPrice ?? sparkline7d?.prices?.at(-1) ?? null;
    const priceUsd = Number.isFinite(rawResolvedPrice) && rawResolvedPrice > 0 ? rawResolvedPrice : null;

    // Bind quote-token 24h delta strictly to topPool's quote OHLCV (or exact rational quote inversion)
    const quoteChg24 = topPoolSparkline?.change24hFromOhlcv ?? invertBasePctChangeToQuote(topPool?.baseChange24hPct) ?? 0;
    const change24hPct = catalogSpotChg24 ?? (
      topPool?.isQuoteToken
        ? quoteChg24
        : (topPool?.baseChange24hPct ?? topPoolSparkline?.change24hFromOhlcv ?? 0)
    );

    return {
      asOfTs: Date.now(),
      mint,
      symbol,
      name,
      categoryBadge,
      imageUrl: safeImg || catalogMatch?.fallbackIcon || null,
      priceUsd,
      change24hPct: Number.isFinite(change24hPct) ? change24hPct : 0,
      infoAvailable,
      gtScore,
      gtVerified: Boolean(infoAttrs.gt_verified),
      isKnownCatalog: ALLOWED_MINTS.has(mint),
      isRegulatedIssuer,
      poolSide: topPool?.isQuoteToken ? 'quote' : 'base',
      sparkline7d: sparkline7d
        ? {
            prices: sparkline7d.prices,
            low: sparkline7d.low,
            high: sparkline7d.high,
            change7dPct: sparkline7d.change7dPct,
            change24hFromOhlcv: sparkline7d.change24hFromOhlcv
          }
        : null,
      timeframes: sparkline7d?.timeframes || null,
      liquidity: {
        executableReserveUsd: Number(executableReserveUsd.toFixed(2)),
        topPoolReserveUsd: Number(topPoolReserveUsd.toFixed(2)),
        totalTopPoolsUsd: Number(totalReserveCap.toFixed(2)),
        volume24hUsd: Number((catalogMultiVol24 ?? totalVol24hUsd).toFixed(2)),
        topPoolName: topPool?.name || 'No Active Pool',
        topPoolAddress: topPool?.address || null,
        status: liquidityStatus
      },
      poolAge: {
        days: poolAge.days,
        label: poolAge.label
      },
      authority: {
        mintAuthority: mintAuthActive,
        mintAuthLabel,
        freezeAuthority: freezeAuthActive,
        freezeAuthLabel,
        isHoneypot,
        honeypotVerifiedSafe,
        honeypotLabel
      },
      holders: {
        count: holdersCount,
        top10Pct
      },
      sellPressure: {
        tradesAnalyzed: totalTrades,
        buyCount,
        sellCount,
        buyVolUsd: Number(buyVolUsd.toFixed(2)),
        sellVolUsd: Number(sellVolUsd.toFixed(2)),
        buyPct: buyPressurePct,
        sellPct: sellPressurePct
      },
      recentTrades,
      geckoTerminalUrl: `https://www.geckoterminal.com/solana/tokens/${mint}`,
      solscanUrl: `https://solscan.io/token/${mint}`,
      coingeckoUrl: cgId ? `https://www.coingecko.com/en/coins/${cgId}` : null
    };
  });
}
