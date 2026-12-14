export const USDC_MINT = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
export const SOL_MINT = 'So11111111111111111111111111111111111111112';
export const SKR_MINT = 'SKRbvo6Gf7GondiT3BbTfuRDPqLWei4j2Qy2NPGZhW3';
export const GLDX_MINT = 'Xsv9hRk1z5ystj9MhnA7Lq4vjSsLwzL2nxrwmwtD3re';
export const MEMO_PROGRAM_ID = 'MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr';
export const SGT_GROUP_ADDRESS = 'GT22s89nU4iWFkNXj1Bw6uYhJJWDRPpShHt4Bk8f99Te';
export const TOKEN_2022_PROGRAM_ID = 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb';

export const ASSETS = Object.freeze([
  {
    id: 'USDC',
    symbol: 'USDC',
    name: 'USD Coin',
    category: 'Digital Dollar',
    issuer: 'Circle',
    mint: USDC_MINT,
    refId: 'usd-coin',
    cgId: 'usd-coin',
    refPriceUsd: 1.0,
    decimals: 6,
    safeScoreFloor: 95,
    keywords: ['usdc', 'usd', 'dollar', 'dolar', 'dólar', 'stable', 'stablecoin'],
    fallbackIcon: 'https://coin-images.coingecko.com/coins/images/6319/large/usdc.png'
  },
  {
    id: 'GLDx',
    symbol: 'GLDx',
    name: 'Gold xStock',
    category: 'Tokenized Gold',
    issuer: 'xStocks',
    mint: GLDX_MINT,
    refId: 'gold-xstock',
    cgId: 'gold-xstock',
    refPriceUsd: null,
    decimals: 8,
    safeScoreFloor: 88,
    keywords: ['gldx', 'gld', 'gold', 'oro', 'xau'],
    fallbackIcon: 'https://coin-images.coingecko.com/coins/images/66699/large/Ticker_GLD__Company_Name_Gold__size_200x200_2x.png?1750267259'
  },
  {
    id: 'SKR',
    symbol: 'SKR',
    name: 'Seeker (SKR)',
    category: 'Solana Mobile',
    issuer: 'Solana Mobile',
    mint: SKR_MINT,
    refId: 'seeker',
    cgId: 'seeker',
    refPriceUsd: null,
    decimals: 6,
    safeScoreFloor: 84,
    keywords: ['skr', 'seeker', 'solana mobile'],
    fallbackIcon: null
  },
  {
    id: 'AAPLx',
    symbol: 'AAPLx',
    name: 'Apple xStock',
    category: 'Tokenized Equity',
    issuer: 'xStocks',
    mint: 'XsbEhLAtcf6HdfpFZ5xEMdqW8nfAvcsP5bdudRLJzJp',
    refId: 'apple-xstock',
    cgId: 'apple-xstock',
    refPriceUsd: null,
    decimals: 8,
    safeScoreFloor: 86,
    keywords: ['aaplx', 'aapl', 'apple'],
    fallbackIcon: 'https://coin-images.coingecko.com/coins/images/55586/large/Ticker_AAPL__Company_Name_Apple_Inc.__size_200x200_2x.png?1746807196'
  },
  {
    id: 'NVDAx',
    symbol: 'NVDAx',
    name: 'NVIDIA xStock',
    category: 'Tokenized Equity',
    issuer: 'xStocks',
    mint: 'Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh',
    refId: 'nvidia-xstock',
    cgId: 'nvidia-xstock',
    refPriceUsd: null,
    decimals: 8,
    safeScoreFloor: 86,
    keywords: ['nvdax', 'nvda', 'nvidia'],
    fallbackIcon: 'https://coin-images.coingecko.com/coins/images/55633/large/Ticker_NVDA__Company_Name_NVIDIA_Corp__size_200x200_2x.png?1746862704'
  },
  {
    id: 'cbBTC',
    symbol: 'cbBTC',
    name: 'Coinbase Wrapped BTC',
    category: 'Digital Bitcoin',
    issuer: 'Coinbase',
    mint: 'cbbtcf3aa214zXHbiAZQwf4122FBYbraNdFqgw4iMij',
    refId: 'bitcoin',
    cgId: 'coinbase-wrapped-btc',
    refPriceUsd: null,
    decimals: 8,
    safeScoreFloor: 90,
    keywords: ['cbbtc', 'btc', 'bitcoin'],
    fallbackIcon: 'https://coin-images.coingecko.com/coins/images/40143/large/cbbtc.webp?1726136727'
  },
  {
    id: 'SOL',
    symbol: 'SOL',
    name: 'Wrapped SOL',
    category: 'Solana Native',
    issuer: 'Solana',
    mint: SOL_MINT,
    refId: 'solana',
    cgId: 'solana',
    refPriceUsd: null,
    decimals: 9,
    safeScoreFloor: 94,
    keywords: ['sol', 'wsol', 'solana'],
    fallbackIcon: 'https://coin-images.coingecko.com/coins/images/4128/large/solana.png'
  }
]);

export const ALLOWED_MINTS = Object.freeze(new Set(ASSETS.map((a) => a.mint)));

export const ASSET_BY_MINT = Object.freeze(
  Object.fromEntries(ASSETS.map((a) => [a.mint, a]))
);

export function findCatalogAssetByKeyword(raw) {
  const q = String(raw || '').trim().toLowerCase();
  if (!q) return null;
  for (const asset of ASSETS) {
    if (asset.id.toLowerCase() === q || asset.symbol.toLowerCase() === q) return asset;
    if (asset.keywords.includes(q)) return asset;
  }
  return null;
}

export const JUDGE_PRESETS = Object.freeze([
  {
    id: 'usdc',
    label: 'USDC',
    subtitle: 'Digital Dollar',
    query: USDC_MINT,
    expectedTier: 'GREEN'
  },
  {
    id: 'gldx',
    label: 'Gold (GLDx)',
    subtitle: 'Tokenized RWA',
    query: GLDX_MINT,
    expectedTier: 'GREEN'
  },
  {
    id: 'skr',
    label: 'SKR',
    subtitle: 'Seeker Token',
    query: SKR_MINT,
    expectedTier: 'GREEN'
  },
  {
    id: 'risk',
    label: 'Risk Demo',
    subtitle: 'Low-Liq Trap',
    query: 'risk-demo',
    expectedTier: 'RED'
  }
]);
