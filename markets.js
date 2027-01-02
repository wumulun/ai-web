/* ==========================================================================
   Global Core Indices & Crypto Real-Time Dashboard Engine
   Covers: A-Shares (8) + Hong Kong (4) + Global National Indices (9) + Crypto (6)
   ========================================================================== */

(() => {
  'use strict';

  const ASSETS = [
    // A股核心指数 (8)
    { id: 'sh000001', name: '上证指数', code: '000001.SH', market: 'CN', region: 'A股', secid: '1.000001', txCode: 'sh000001', desc: '上海证券交易所全部上市股票综合基准' },
    { id: 'sz399001', name: '深证成指', code: '399001.SZ', market: 'CN', region: 'A股', secid: '0.399001', txCode: 'sz399001', desc: '深圳证券交易所 500 家核心代表性企业' },
    { id: 'sz399006', name: '创业板指', code: '399006.SZ', market: 'CN', region: 'A股', secid: '0.399006', txCode: 'sz399006', desc: '创业板最具代表性的 100 只成长创新股' },
    { id: 'sh000300', name: '沪深300', code: '000300.SH', market: 'CN', region: 'A股', secid: '1.000300', txCode: 'sh000300', desc: '沪深两市规模最大、流动性最好的 300 只蓝筹股' },
    { id: 'sh000688', name: '科创50', code: '000688.SH', market: 'CN', region: 'A股', secid: '1.000688', txCode: 'sh000688', desc: '科创板硬科技与半导体等龙头 50 强' },
    { id: 'sh000016', name: '上证50', code: '000016.SH', market: 'CN', region: 'A股', secid: '1.000016', txCode: 'sh000016', desc: '上海证券市场超大盘蓝筹权重旗舰' },
    { id: 'sh000905', name: '中证500', code: '000905.SH', market: 'CN', region: 'A股', secid: '1.000905', txCode: 'sh000905', desc: 'A股中盘成长与细分行业龙头风向标' },
    { id: 'bj899050', name: '北证50', code: '899050.BJ', market: 'CN', region: 'A股', secid: '0.899050', txCode: 'bj899050', desc: '北京证券交易所专精特新核心代表指数' },

    // 港股核心指数 (4)
    { id: 'hkHSI', name: '恒生指数', code: 'HSI.HK', market: 'HK', region: '港股', secid: '100.HSI', txCode: 'hkHSI', desc: '香港股市历史最悠久、最具代表性的大盘基准' },
    { id: 'hkHSTECH', name: '恒生科技', code: 'HSTECH.HK', market: 'HK', region: '港股', secid: '124.HSTECH', altSecid: '100.HSTECH', txCode: 'hkHSTECH', desc: '香港上市的 30 家最大互联网与科技主题龙头' },
    { id: 'hkHSCEI', name: '恒生国企', code: 'HSCEI.HK', market: 'HK', region: '港股', secid: '100.HSCEI', txCode: 'hkHSCEI', desc: '在港上市中国内地核心企业表现基准（H股）' },
    { id: 'hkHSCCI', name: '恒生红筹', code: 'HSCCI.HK', market: 'HK', region: '港股', secid: '124.HSCCI', altSecid: '100.HSCCI', txCode: 'hkHSCCI', desc: '香港中资红筹龙头股综合走势基准' },

    // 全球重要国家指数 (9)
    { id: 'usSPX', name: '标普500', code: 'SPX.US', market: 'GLOBAL', region: '美国', secid: '100.SPX', txCode: 'usINX', txKlineCode: 'us.INX', desc: '美国 500 家核心大型上市公司综合指数（S&P 500）' },
    { id: 'usNDX', name: '纳斯达克100', code: 'NDX.US', market: 'GLOBAL', region: '美国', secid: '100.NDX', txCode: 'usNDX', txKlineCode: 'us.NDX', desc: '纳斯达克规模最大的 100 家非金融科技成长龙头' },
    { id: 'usDJIA', name: '道琼斯', code: 'DJIA.US', market: 'GLOBAL', region: '美国', secid: '100.DJIA', txCode: 'usDJI', txKlineCode: 'us.DJI', desc: '美国 30 家最具代表性的蓝筹工业与服务巨头' },
    { id: 'deGDAXI', name: '德国DAX', code: 'DAX.DE', market: 'GLOBAL', region: '德国', secid: '100.GDAXI', desc: '法兰克福交易所核心蓝筹股基准，欧洲工业晴雨表' },
    { id: 'ukFTSE', name: '英国富时100', code: 'FTSE.UK', market: 'GLOBAL', region: '英国', secid: '100.FTSE', desc: '伦敦证券交易所市值最高的 100 家跨国蓝筹企业' },
    { id: 'frFCHI', name: '法国CAC40', code: 'CAC40.FR', market: 'GLOBAL', region: '法国', secid: '100.FCHI', desc: '巴黎泛欧交易所市值前 40 大核心龙头企业指数' },
    { id: 'jpN225', name: '日经225', code: 'N225.JP', market: 'GLOBAL', region: '日本', secid: '100.N225', desc: '东京证券交易所 225 家核心代表性上市企业' },
    { id: 'krKS11', name: '韩国KOSPI', code: 'KOSPI.KR', market: 'GLOBAL', region: '韩国', secid: '100.KS11', desc: '韩国交易所主板综合指数，半导体与制造核心风向' },
    { id: 'inSENSEX', name: '印度SENSEX', code: 'SENSEX.IN', market: 'GLOBAL', region: '印度', secid: '100.SENSEX', desc: '孟买证券交易所 30 家最具代表性龙头企业基准' },

    // 主流虚拟货币 (6)
    { id: 'cryptoBTC', name: '比特币 BTC', code: 'BTC/USDT', market: 'CRYPTO', region: '加密', isCrypto: true, binanceSymbol: 'BTCUSDT', okxInstId: 'BTC-USDT', decimals: 2, desc: '全球市值第一的去中心化数字资产（24小时实时报价）' },
    { id: 'cryptoETH', name: '以太坊 ETH', code: 'ETH/USDT', market: 'CRYPTO', region: '加密', isCrypto: true, binanceSymbol: 'ETHUSDT', okxInstId: 'ETH-USDT', decimals: 2, desc: '智能合约与去中心化应用生态核心公链资产' },
    { id: 'cryptoSOL', name: 'Solana SOL', code: 'SOL/USDT', market: 'CRYPTO', region: '加密', isCrypto: true, binanceSymbol: 'SOLUSDT', okxInstId: 'SOL-USDT', decimals: 2, desc: '高性能吞吐公链生态核心代币' },
    { id: 'cryptoBNB', name: '币安币 BNB', code: 'BNB/USDT', market: 'CRYPTO', region: '加密', isCrypto: true, binanceSymbol: 'BNBUSDT', okxInstId: 'BNB-USDT', decimals: 2, desc: 'BNB Chain 与全球主流加密交易生态核心代币' },
    { id: 'cryptoXRP', name: '瑞波币 XRP', code: 'XRP/USDT', market: 'CRYPTO', region: '加密', isCrypto: true, binanceSymbol: 'XRPUSDT', okxInstId: 'XRP-USDT', decimals: 4, desc: '主打跨境支付与机构清算结算的数字资产' },
    { id: 'cryptoDOGE', name: '狗狗币 DOGE', code: 'DOGE/USDT', market: 'CRYPTO', region: '加密', isCrypto: true, binanceSymbol: 'DOGEUSDT', okxInstId: 'DOGE-USDT', decimals: 4, desc: '全球最具社区影响力的主流 Meme 数字货币' },
  ];

  const EQUITY_ASSETS = ASSETS.filter((a) => !a.isCrypto);
  const CRYPTO_ASSETS = ASSETS.filter((a) => a.isCrypto);
  const ASSET_MAP = Object.fromEntries(ASSETS.map((a) => [a.id, a]));

  const SECID_TO_ID = {};
  EQUITY_ASSETS.forEach((a) => {
    SECID_TO_ID[a.secid] = a.id;
    if (a.altSecid) SECID_TO_ID[a.altSecid] = a.id;
  });

  const CATEGORY_GROUPS = [
    { key: 'CN', title: 'A股核心指数', badgeCls: 'cn', sub: '沪深京主要宽基与科技基准' },
    { key: 'HK', title: '港股核心指数', badgeCls: 'hk', sub: '恒生系蓝筹、科技与中资股' },
    { key: 'GLOBAL', title: '全球国家指数', badgeCls: 'global', sub: '欧美及亚太主要经济体股市' },
    { key: 'CRYPTO', title: '主流虚拟货币', badgeCls: 'crypto', sub: '24小时全天候数字资产行情' },
  ];

  const COLLAPSED_STORAGE_KEY = 'aiweb_collapsed_groups_v1';

  function loadInitialCollapsedGroups() {
    try {
      const saved = localStorage.getItem(COLLAPSED_STORAGE_KEY);
      if (saved) return JSON.parse(saved);
    } catch (_) { /* ignore */ }
    // On mobile phones, start with CN expanded and other 3 groups collapsed for fast scanning
    if (window.innerWidth <= 768) {
      return { CN: false, HK: true, GLOBAL: true, CRYPTO: true };
    }
    return { CN: false, HK: false, GLOBAL: false, CRYPTO: false };
  }

  const state = {
    initialized: false,
    isActive: false,
    quotes: {},
    sparklines: {},
    chartCache: {},
    selectedId: 'sh000001',
    timeframe: '1d',
    marketFilter: 'all',
    sortBy: 'default',
    collapsedGroups: loadInitialCollapsedGroups(),
    rankingCollapsed: window.innerWidth <= 768,
    refreshSec: 30,
    countdown: 30,
    lastUpdated: null,
    isLoadingQuotes: false,
    sparklinesLoaded: false,
    hoverIndex: -1,
    activeChartData: null,
    timerId: null,
    showBoll: localStorage.getItem('mkt_show_boll') === '1',
    radarAsset: null,
  };

  const $ = (id) => document.getElementById(id);
  const els = {
    cnSessionPill: $('cn-session-pill'),
    cnSessionText: $('cn-session-text'),
    hkSessionPill: $('hk-session-pill'),
    hkSessionText: $('hk-session-text'),
    usSessionPill: $('us-session-pill'),
    usSessionText: $('us-session-text'),
    sourcePill: $('source-pill'),
    sourceText: $('source-text'),
    refreshInterval: $('refresh-interval'),
    btnRefresh: $('btn-refresh'),
    btnColorMode: $('btn-color-mode'),
    colorModeLabel: $('color-mode-label'),
    statATurnover: $('stat-a-turnover'),
    statATurnoverSub: $('stat-a-turnover-sub'),
    statUpCount: $('stat-up-count'),
    statFlatCount: $('stat-flat-count'),
    statDownCount: $('stat-down-count'),
    breadthSegUp: $('breadth-seg-up'),
    breadthSegFlat: $('breadth-seg-flat'),
    breadthSegDown: $('breadth-seg-down'),
    statTopGainer: $('stat-top-gainer'),
    statTopGainerSub: $('stat-top-gainer-sub'),
    statTopLoser: $('stat-top-loser'),
    statTopLoserSub: $('stat-top-loser-sub'),
    statUpdatedAt: $('stat-updated-at'),
    statCountdown: $('stat-countdown'),
    noticeBanner: $('notice-banner'),
    noticeText: $('notice-text'),
    detailPanel: $('detail-panel'),
    detailMarketBadge: $('detail-market-badge'),
    detailName: $('detail-name'),
    detailCode: $('detail-code'),
    detailDesc: $('detail-desc'),
    detailPrice: $('detail-price'),
    detailChange: $('detail-change'),
    detailPct: $('detail-pct'),
    tfBtn1d: $('tf-btn-1d'),
    btnToggleBoll: $('btn-toggle-boll'),
    chartLegend: $('chart-legend'),
    chartStage: $('chart-stage'),
    detailCanvas: $('detail-canvas'),
    chartStatus: $('chart-status'),
    chartTooltip: $('chart-tooltip'),
    mlOpen: $('ml-open'),
    mlPrev: $('ml-prev'),
    mlHigh: $('ml-high'),
    mlLow: $('ml-low'),
    mlAmp: $('ml-amp'),
    mlTurnover: $('ml-turnover'),
    mOpen: $('m-open'),
    mPrev: $('m-prev'),
    mHigh: $('m-high'),
    mLow: $('m-low'),
    mAmp: $('m-amp'),
    mTurnover: $('m-turnover'),
    comparisonPanel: $('comparison-panel'),
    btnToggleRanking: $('btn-toggle-ranking'),
    comparisonSub: $('comparison-sub'),
    comparisonList: $('comparison-list'),
    marketGroups: $('market-groups'),
    btnToggleAllGroups: $('btn-toggle-all-groups'),
    sortSelect: $('sort-select'),
  };

  // =========================================================================
  // Utilities: Fetch, JSONP, Formatting
  // =========================================================================

  let jsonpSeq = 0;

  function loadJsonp(url, cbParam = 'cb', timeoutMs = 7000) {
    return new Promise((resolve, reject) => {
      const cbName = `__mktCb_${Date.now()}_${++jsonpSeq}`;
      const sep = url.includes('?') ? '&' : '?';
      const fullUrl = `${url}${sep}${cbParam}=${cbName}&_=${Date.now()}`;
      const script = document.createElement('script');
      let settled = false;

      const cleanup = () => {
        if (script.parentNode) script.parentNode.removeChild(script);
        try { delete window[cbName]; } catch (_) { window[cbName] = undefined; }
      };

      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        cleanup();
        reject(new Error('JSONP timeout'));
      }, timeoutMs);

      window[cbName] = (payload) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        cleanup();
        resolve(payload);
      };

      script.onerror = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        cleanup();
        reject(new Error('JSONP network error'));
      };

      script.async = true;
      script.src = fullUrl;
      document.head.appendChild(script);
    });
  }

  function loadScript(url, charset = 'utf-8', timeoutMs = 6500) {
    return new Promise((resolve, reject) => {
      const script = document.createElement('script');
      let settled = false;

      const cleanup = () => {
        if (script.parentNode) script.parentNode.removeChild(script);
      };

      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        cleanup();
        reject(new Error('Script timeout'));
      }, timeoutMs);

      script.onload = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        cleanup();
        resolve();
      };

      script.onerror = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        cleanup();
        reject(new Error('Script load error'));
      };

      script.async = true;
      script.charset = charset;
      script.src = url;
      document.head.appendChild(script);
    });
  }

  async function fetchJson(url, timeoutMs = 6500) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(url, { signal: controller.signal });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } finally {
      clearTimeout(timer);
    }
  }

  function parseNum(v) {
    if (v === null || v === undefined || v === '' || v === '-') return null;
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  }

  function fmtAssetPrice(v, asset) {
    if (v === null || v === undefined || !Number.isFinite(v)) return '--';
    const dec = asset && asset.decimals ? asset.decimals : 2;
    const formatted = v.toLocaleString('en-US', {
      minimumFractionDigits: dec,
      maximumFractionDigits: dec,
    });
    return asset && asset.isCrypto ? `$${formatted}` : formatted;
  }

  function fmtSigned(v, suffix = '', dec = 2) {
    if (v === null || v === undefined || !Number.isFinite(v)) return '--';
    const sign = v > 0 ? '+' : '';
    return `${sign}${v.toFixed(dec)}${suffix}`;
  }

  function fmtTurnover(val, isUsd = false) {
    if (val === null || val === undefined || !Number.isFinite(val) || val <= 0) return '--';
    const prefix = isUsd ? '$' : '';
    const yi = val / 1e8;
    if (yi >= 10000) return `${prefix}${(yi / 10000).toFixed(2)} 万亿`;
    if (yi >= 100) return `${prefix}${yi.toFixed(1)} 亿`;
    if (yi >= 1) return `${prefix}${yi.toFixed(2)} 亿`;
    return `${prefix}${(val / 1e4).toFixed(0)} 万`;
  }

  function dirClass(pct) {
    if (pct === null || pct === undefined || !Number.isFinite(pct) || pct === 0) return 'is-flat';
    return pct > 0 ? 'is-up' : 'is-down';
  }

  function dirTone(pct) {
    if (pct === null || pct === undefined || !Number.isFinite(pct) || pct === 0) return 'flat';
    return pct > 0 ? 'up' : 'down';
  }

  function badgeClass(market) {
    if (market === 'CN') return 'cn';
    if (market === 'HK') return 'hk';
    if (market === 'CRYPTO') return 'crypto';
    return 'global';
  }

  function getCssVar(name) {
    return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  }

  function formatEpoch(ms, includeTime = true) {
    const d = new Date(ms);
    const fmt = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Shanghai',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: includeTime ? '2-digit' : undefined,
      minute: includeTime ? '2-digit' : undefined,
      hour12: false,
    });
    const parts = Object.fromEntries(fmt.formatToParts(d).map((p) => [p.type, p.value]));
    if (!includeTime) return `${parts.year}-${parts.month}-${parts.day}`;
    const h = String(Number(parts.hour) % 24).padStart(2, '0');
    return `${parts.year}-${parts.month}-${parts.day} ${h}:${parts.minute}`;
  }

  // =========================================================================
  // Market Session Status (CN, HK, US)
  // =========================================================================

  function getZoneParts(timeZone) {
    const fmt = new Intl.DateTimeFormat('en-US', {
      timeZone,
      weekday: 'short',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    });
    const p = Object.fromEntries(fmt.formatToParts(new Date()).map((x) => [x.type, x.value]));
    const h = Number(p.hour) % 24;
    const m = Number(p.minute);
    const s = Number(p.second);
    return {
      weekday: p.weekday,
      mins: h * 60 + m,
      timeStr: `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`,
    };
  }

  function updateSessionPills() {
    const bj = getZoneParts('Asia/Shanghai');
    const isBjWknd = bj.weekday === 'Sat' || bj.weekday === 'Sun';

    let cnText = '已休市';
    let cnCls = '';
    if (isBjWknd) cnText = '周末休市';
    else if (bj.mins >= 555 && bj.mins < 570) { cnText = '集合竞价'; cnCls = 'is-break'; }
    else if ((bj.mins >= 570 && bj.mins < 690) || (bj.mins >= 780 && bj.mins < 900)) { cnText = '交易中'; cnCls = 'is-live'; }
    else if (bj.mins >= 690 && bj.mins < 780) { cnText = '午间休市'; cnCls = 'is-break'; }

    let hkText = '已休市';
    let hkCls = '';
    if (isBjWknd) hkText = '周末休市';
    else if (bj.mins >= 540 && bj.mins < 570) { hkText = '竞价时段'; hkCls = 'is-break'; }
    else if ((bj.mins >= 570 && bj.mins < 720) || (bj.mins >= 780 && bj.mins < 960)) { hkText = '交易中'; hkCls = 'is-live'; }
    else if (bj.mins >= 720 && bj.mins < 780) { hkText = '午间休市'; hkCls = 'is-break'; }

    const ny = getZoneParts('America/New_York');
    const isNyWknd = ny.weekday === 'Sat' || ny.weekday === 'Sun';
    let usText = '已休市';
    let usCls = '';
    if (isNyWknd) usText = '周末休市';
    else if (ny.mins >= 240 && ny.mins < 570) { usText = '盘前交易'; usCls = 'is-break'; }
    else if (ny.mins >= 570 && ny.mins < 960) { usText = '交易中'; usCls = 'is-live'; }
    else if (ny.mins >= 960 && ny.mins < 1200) { usText = '盘后交易'; usCls = 'is-break'; }

    els.cnSessionPill.className = `session-pill ${cnCls}`;
    els.cnSessionText.textContent = cnText;
    els.hkSessionPill.className = `session-pill ${hkCls}`;
    els.hkSessionText.textContent = hkText;
    els.usSessionPill.className = `session-pill ${usCls}`;
    els.usSessionText.textContent = usText;
  }

  // =========================================================================
  // Data Providers: Equity (Eastmoney + Tencent) & Crypto (Binance + OKX)
  // =========================================================================

  async function fetchEastmoneyQuotes() {
    const secids = EQUITY_ASSETS.map((a) => a.secid).join(',');
    const url =
      'https://push2.eastmoney.com/api/qt/ulist.np/get' +
      '?fltt=2&invt=2&ut=bd1d9ddb04089700cf9c27f6f7426281' +
      '&fields=f2,f3,f4,f5,f6,f7,f12,f13,f14,f15,f16,f17,f18,f124' +
      `&secids=${encodeURIComponent(secids)}`;

    const res = await loadJsonp(url, 'cb', 7000);
    const diff = res && res.data && Array.isArray(res.data.diff) ? res.data.diff : [];
    const results = {};

    diff.forEach((row) => {
      const secid = `${row.f13}.${row.f12}`;
      const id = SECID_TO_ID[secid];
      if (!id) return;
      const price = parseNum(row.f2);
      const prevClose = parseNum(row.f18);
      if (price === null && prevClose === null) return;
      const effectivePrice = price !== null ? price : prevClose;
      const change = parseNum(row.f4) ?? (prevClose ? effectivePrice - prevClose : 0);
      const pct = parseNum(row.f3) ?? (prevClose ? (change / prevClose) * 100 : 0);
      results[id] = {
        id,
        price: effectivePrice,
        prevClose,
        open: parseNum(row.f17),
        high: parseNum(row.f15),
        low: parseNum(row.f16),
        change,
        pct,
        amplitude: parseNum(row.f7),
        volume: parseNum(row.f5),
        turnover: parseNum(row.f6),
        source: '东方财富',
      };
    });

    return results;
  }

  async function fetchTencentQuotes(targetAssets) {
    const withTx = targetAssets.filter((a) => a.txCode);
    if (withTx.length === 0) return {};

    const codes = withTx.map((a) => a.txCode).join(',');
    const url = `https://qt.gtimg.cn/q=${encodeURIComponent(codes)}&_=${Date.now()}`;
    await loadScript(url, 'gbk', 6500);

    const results = {};
    withTx.forEach((item) => {
      const raw = window[`v_${item.txCode}`];
      if (typeof raw !== 'string' || !raw.includes('~')) return;
      const f = raw.split('~');
      const price = parseNum(f[3]);
      const prevClose = parseNum(f[4]);
      if (price === null && prevClose === null) return;
      const effectivePrice = price !== null ? price : prevClose;
      const change = parseNum(f[31]) ?? (prevClose ? effectivePrice - prevClose : 0);
      const pct = parseNum(f[32]) ?? (prevClose ? (change / prevClose) * 100 : 0);
      const high = parseNum(f[33]);
      const low = parseNum(f[34]);
      let amp = parseNum(f[43]);
      if (amp === null && high !== null && low !== null && prevClose) {
        amp = ((high - low) / prevClose) * 100;
      }
      const rawTurnover = parseNum(f[37]);
      // Tencent f[37] is in 万元 for CN & HK indices; US index f[37] is not daily turnover
      const turnover =
        (item.market === 'CN' || item.market === 'HK') && rawTurnover !== null && rawTurnover > 0
          ? rawTurnover * 1e4
          : null;

      results[item.id] = {
        id: item.id,
        price: effectivePrice,
        prevClose,
        open: parseNum(f[5]),
        high,
        low,
        change,
        pct,
        amplitude: amp,
        volume: parseNum(f[36]) ?? parseNum(f[6]),
        turnover,
        source: '腾讯财经',
      };
    });

    return results;
  }

  async function fetchBinanceCryptoQuotes() {
    const symbolsParam = encodeURIComponent(JSON.stringify(CRYPTO_ASSETS.map((a) => a.binanceSymbol)));
    const url = `https://data-api.binance.vision/api/v3/ticker/24hr?symbols=${symbolsParam}`;
    const rows = await fetchJson(url, 6500);
    if (!Array.isArray(rows)) throw new Error('Invalid Binance response');

    const bySymbol = Object.fromEntries(CRYPTO_ASSETS.map((a) => [a.binanceSymbol, a]));
    const results = {};
    rows.forEach((r) => {
      const asset = bySymbol[r.symbol];
      if (!asset) return;
      const price = parseNum(r.lastPrice);
      const open = parseNum(r.openPrice);
      const high = parseNum(r.highPrice);
      const low = parseNum(r.lowPrice);
      if (price === null) return;
      const amp = open && high !== null && low !== null ? ((high - low) / open) * 100 : null;
      results[asset.id] = {
        id: asset.id,
        price,
        prevClose: open,
        open,
        high,
        low,
        change: parseNum(r.priceChange) ?? (open ? price - open : 0),
        pct: parseNum(r.priceChangePercent) ?? (open ? ((price - open) / open) * 100 : 0),
        amplitude: amp,
        volume: parseNum(r.volume),
        turnover: parseNum(r.quoteVolume),
        source: 'Binance',
      };
    });
    return results;
  }

  async function fetchOkxCryptoQuotes() {
    const settled = await Promise.all(
      CRYPTO_ASSETS.map(async (asset) => {
        try {
          const res = await fetchJson(
            `https://www.okx.com/api/v5/market/ticker?instId=${encodeURIComponent(asset.okxInstId)}`,
            6000
          );
          const r = res && Array.isArray(res.data) && res.data[0];
          if (!r) return null;
          const price = parseNum(r.last);
          const open = parseNum(r.open24h);
          const high = parseNum(r.high24h);
          const low = parseNum(r.low24h);
          if (price === null) return null;
          const change = open ? price - open : 0;
          const pct = open ? (change / open) * 100 : 0;
          const amp = open && high !== null && low !== null ? ((high - low) / open) * 100 : null;
          return {
            id: asset.id,
            price,
            prevClose: open,
            open,
            high,
            low,
            change,
            pct,
            amplitude: amp,
            volume: parseNum(r.vol24h),
            turnover: parseNum(r.volCcy24h),
            source: 'OKX',
          };
        } catch (_) {
          return null;
        }
      })
    );
    const results = {};
    settled.forEach((q) => { if (q) results[q.id] = q; });
    return results;
  }

  async function fetchAllQuotes() {
    if (state.isLoadingQuotes) return;
    state.isLoadingQuotes = true;
    els.btnRefresh.classList.add('loading');

    // Run equity & crypto fetches concurrently
    const equityPromise = (async () => {
      let emData = {};
      let txData = {};
      let hisData = {};
      try {
        emData = await fetchEastmoneyQuotes();
      } catch (_) { /* fallback below */ }

      const missingAfterEm = EQUITY_ASSETS.filter((a) => !emData[a.id]);
      if (missingAfterEm.length > 0) {
        try {
          txData = await fetchTencentQuotes(missingAfterEm);
        } catch (_) { /* ignore */ }
      }

      // Backfill any remaining global indices (EU/APAC) directly from push2his trends/kline
      const stillMissing = EQUITY_ASSETS.filter((a) => !emData[a.id] && !txData[a.id]);
      if (stillMissing.length > 0) {
        const derived = await Promise.all(
          stillMissing.map(async (item) => {
            try {
              const tr = await fetchEastmoneyIntraday(item, 1);
              if (tr && tr.points && tr.points.length > 0) {
                state.sparklines[item.id] = { preClose: tr.preClose, points: tr.points };
                state.chartCache[`${item.id}:1d`] = tr;
                const first = tr.points[0];
                const last = tr.points[tr.points.length - 1];
                const pre = tr.preClose ?? first.open ?? first.close;
                const high = Math.max(...tr.points.map((p) => p.high ?? p.close));
                const low = Math.min(...tr.points.map((p) => p.low ?? p.close));
                const change = pre ? last.close - pre : 0;
                const pct = pre ? (change / pre) * 100 : 0;
                const amp = pre ? ((high - low) / pre) * 100 : null;
                return {
                  id: item.id,
                  price: last.close,
                  prevClose: pre,
                  open: first.open ?? first.close,
                  high,
                  low,
                  change,
                  pct,
                  amplitude: amp,
                  volume: null,
                  turnover: null,
                  source: '东方财富',
                };
              }
            } catch (_) { /* try kline below */ }

            try {
              const kl = await fetchEquityKline(item, 101, 20);
              if (kl && kl.points && kl.points.length > 0) {
                const last = kl.points[kl.points.length - 1];
                const prev = kl.points.length > 1 ? kl.points[kl.points.length - 2].close : last.open;
                const change = last.change ?? (prev ? last.close - prev : 0);
                const pct = last.pct ?? (prev ? (change / prev) * 100 : 0);
                if (!state.sparklines[item.id]) {
                  state.sparklines[item.id] = { preClose: prev, points: kl.points };
                }
                return {
                  id: item.id,
                  price: last.close,
                  prevClose: prev,
                  open: last.open,
                  high: last.high,
                  low: last.low,
                  change,
                  pct,
                  amplitude: last.amplitude ?? (prev ? ((last.high - last.low) / prev) * 100 : null),
                  volume: last.volume,
                  turnover: last.turnover,
                  source: '东方财富',
                };
              }
            } catch (_) { /* ignore */ }
            return null;
          })
        );
        derived.forEach((q) => { if (q) hisData[q.id] = q; });
      }

      return {
        data: { ...hisData, ...txData, ...emData },
        usedEm: Object.keys(emData).length > 0 || Object.keys(hisData).length > 0,
        usedTx: Object.keys(txData).length > 0,
      };
    })();

    const cryptoPromise = (async () => {
      try {
        const bn = await fetchBinanceCryptoQuotes();
        if (Object.keys(bn).length > 0) return { data: bn, source: 'Binance' };
      } catch (_) { /* fallback to OKX */ }

      try {
        const okx = await fetchOkxCryptoQuotes();
        if (Object.keys(okx).length > 0) return { data: okx, source: 'OKX' };
      } catch (_) { /* ignore */ }

      return { data: {}, source: null };
    })();

    const [eqRes, crRes] = await Promise.all([equityPromise, cryptoPromise]);
    const merged = { ...eqRes.data, ...crRes.data };
    const loadedCount = Object.keys(merged).length;

    if (loadedCount > 0) {
      state.quotes = { ...state.quotes, ...merged };
      state.lastUpdated = getZoneParts('Asia/Shanghai').timeStr;

      const tags = [];
      if (eqRes.usedEm) tags.push('东财');
      if (eqRes.usedTx) tags.push('腾讯');
      if (crRes.source) tags.push(crRes.source);

      els.sourcePill.className = 'source-pill is-ok';
      els.sourceText.textContent = `${tags.join('+')} · 实时`;
      els.noticeBanner.hidden = true;
    } else {
      els.sourcePill.className = 'source-pill is-warn';
      els.sourceText.textContent = '行情获取受限';
      els.noticeBanner.hidden = false;
      els.noticeText.textContent = '未能连接行情数据源，请检查网络或点击“刷新”重试。';
    }

    state.isLoadingQuotes = false;
    els.btnRefresh.classList.remove('loading');

    renderOverview();
    renderCards();
    renderComparison();
    renderDetailHeader();
  }

  // =========================================================================
  // Chart Data Loaders (Equities + Global Indices + Crypto)
  // =========================================================================

  async function fetchTencentMinute(item) {
    const code = item.txKlineCode || item.txCode;
    if (!code) throw new Error('No Tencent minute code');
    const varName = `__txMin_${Date.now()}_${++jsonpSeq}`;
    const url =
      'https://web.ifzq.gtimg.cn/appstock/app/minute/query' +
      `?_var=${varName}&code=${encodeURIComponent(code)}&_=${Date.now()}`;

    try {
      await loadScript(url, 'utf-8', 6500);
      const payload = window[varName];
      const node = payload && payload.data && payload.data[code];
      const minBlock = node && node.data;
      const rows = minBlock && Array.isArray(minBlock.data) ? minBlock.data : [];
      if (rows.length > 0) {
        const rawDate = String(minBlock.date || '');
        const datePrefix =
          rawDate.length === 8
            ? `${rawDate.slice(0, 4)}-${rawDate.slice(4, 6)}-${rawDate.slice(6, 8)} `
            : '';
        const qtRow = node.qt && Array.isArray(node.qt[code]) ? node.qt[code] : null;
        const preClose = (qtRow && parseNum(qtRow[4])) ?? (state.quotes[item.id]?.prevClose ?? null);

        let prevCumVol = 0;
        const points = rows
          .map((line) => {
            const p = String(line).trim().split(/\s+/);
            const hhmm = p[0] || '';
            const timeLabel = hhmm.length === 4 ? `${datePrefix}${hhmm.slice(0, 2)}:${hhmm.slice(2, 4)}` : `${datePrefix}${hhmm}`;
            const price = parseNum(p[1]);
            const cumVol = parseNum(p[2]) ?? prevCumVol;
            const barVol = Math.max(0, cumVol - prevCumVol);
            prevCumVol = cumVol;
            return {
              time: timeLabel,
              open: price,
              close: price,
              high: price,
              low: price,
              volume: barVol,
              turnover: parseNum(p[3]),
              avg: null,
            };
          })
          .filter((x) => x.close !== null);

        if (points.length > 0) {
          return { mode: 'line', preClose, points, fetchedAt: Date.now() };
        }
      }
    } finally {
      try { delete window[varName]; } catch (_) { window[varName] = undefined; }
    }
    throw new Error('No Tencent minute data');
  }

  async function fetchEastmoneyIntraday(item, ndays = 1) {
    const secidsToTry = item.altSecid ? [item.secid, item.altSecid] : [item.secid];
    for (const secid of secidsToTry) {
      try {
        const url =
          'https://push2his.eastmoney.com/api/qt/stock/trends2/get' +
          '?ut=fa5fd1943c7b386f172d6893dbfba10b' +
          '&fields1=f1,f2,f3,f4,f5,f6,f7,f8,f9,f10,f11,f12,f13' +
          '&fields2=f51,f52,f53,f54,f55,f56,f57,f58' +
          `&ndays=${ndays}&iscr=0&iscca=0&secid=${encodeURIComponent(secid)}`;

        const res = await loadJsonp(url, 'cb', 6500);
        const d = res && res.data;
        if (d && Array.isArray(d.trends) && d.trends.length > 0) {
          const preClose = parseNum(d.preClose) ?? parseNum(d.prePrice);
          const points = d.trends.map((line) => {
            const p = line.split(',');
            return {
              time: p[0],
              open: parseNum(p[1]),
              close: parseNum(p[2]),
              high: parseNum(p[3]),
              low: parseNum(p[4]),
              volume: parseNum(p[5]),
              turnover: parseNum(p[6]),
              avg: parseNum(p[7]),
            };
          }).filter((x) => x.close !== null);
          if (points.length > 0) return { mode: 'line', preClose, points, fetchedAt: Date.now() };
        }
      } catch (_) { /* try next */ }
    }

    if (ndays === 1 && (item.txKlineCode || item.txCode)) {
      return fetchTencentMinute(item);
    }
    throw new Error('No intraday trend data');
  }

  async function fetchTencentKline(item, period = 'day', count = 68) {
    const code = item.txKlineCode || item.txCode;
    if (!code) throw new Error('No Tencent code');
    const varName = `__txKline_${Date.now()}_${++jsonpSeq}`;
    const url =
      'https://web.ifzq.gtimg.cn/appstock/app/fqkline/get' +
      `?_var=${varName}&param=${encodeURIComponent(`${code},${period},,,${count},`)}&_=${Date.now()}`;

    try {
      await loadScript(url, 'utf-8', 6500);
      const payload = window[varName];
      const stockNode = payload && payload.data && payload.data[code];
      const rows = stockNode && (stockNode[period] || stockNode[`qfq${period}`]);
      if (Array.isArray(rows) && rows.length > 0) {
        const points = rows
          .map((row, idx) => {
            const open = parseNum(row[1]);
            const close = parseNum(row[2]);
            const high = parseNum(row[3]);
            const low = parseNum(row[4]);
            const volume = parseNum(row[5]);
            const prevClose = idx > 0 ? parseNum(rows[idx - 1][2]) : open;
            const pct = prevClose ? ((close - prevClose) / prevClose) * 100 : null;
            return { time: String(row[0] || ''), open, close, high, low, volume, turnover: null, pct };
          })
          .filter((p) => p.close !== null && p.open !== null);
        if (points.length > 0) return { mode: 'candle', preClose: null, points, fetchedAt: Date.now() };
      }
    } finally {
      try { delete window[varName]; } catch (_) { window[varName] = undefined; }
    }
    throw new Error('No Tencent kline data');
  }

  async function fetchEquityKline(item, klt = 101, lmt = 68) {
    const secidsToTry = item.altSecid ? [item.secid, item.altSecid] : [item.secid];
    for (const secid of secidsToTry) {
      try {
        const url =
          'https://push2his.eastmoney.com/api/qt/stock/kline/get' +
          '?ut=fa5fd1943c7b386f172d6893dbfba10b' +
          '&fields1=f1,f2,f3,f4,f5,f6,f7,f8,f9,f10,f11,f12,f13' +
          '&fields2=f51,f52,f53,f54,f55,f56,f57,f58,f59,f60,f61' +
          `&klt=${klt}&fqt=1&beg=0&end=20500101&lmt=${lmt}&secid=${encodeURIComponent(secid)}`;

        const res = await loadJsonp(url, 'cb', 6500);
        const d = res && res.data;
        if (d && Array.isArray(d.klines) && d.klines.length > 0) {
          const points = d.klines.map((line) => {
            const p = line.split(',');
            return {
              time: p[0],
              open: parseNum(p[1]),
              close: parseNum(p[2]),
              high: parseNum(p[3]),
              low: parseNum(p[4]),
              volume: parseNum(p[5]),
              turnover: parseNum(p[6]),
              amplitude: parseNum(p[7]),
              pct: parseNum(p[8]),
              change: parseNum(p[9]),
            };
          }).filter((x) => x.close !== null && x.open !== null);
          if (points.length > 0) return { mode: 'candle', preClose: null, points, fetchedAt: Date.now() };
        }
      } catch (_) { /* try next */ }
    }

    const txPeriod = klt === 101 ? 'day' : klt === 102 ? 'week' : 'month';
    return fetchTencentKline(item, txPeriod, lmt);
  }

  async function fetchCryptoChart(item, tf) {
    const cfgMap = {
      '1d': { bnInt: '15m', okxBar: '15m', limit: 96, mode: 'line', includeTime: true },
      '5d': { bnInt: '1h', okxBar: '1H', limit: 120, mode: 'line', includeTime: true },
      daily: { bnInt: '1d', okxBar: '1D', limit: 68, mode: 'candle', includeTime: false },
      weekly: { bnInt: '1w', okxBar: '1W', limit: 56, mode: 'candle', includeTime: false },
      monthly: { bnInt: '1M', okxBar: '1M', limit: 42, mode: 'candle', includeTime: false },
    };
    const cfg = cfgMap[tf] || cfgMap['1d'];

    // Primary: Binance Vision public klines
    try {
      const url = `https://data-api.binance.vision/api/v3/klines?symbol=${item.binanceSymbol}&interval=${cfg.bnInt}&limit=${cfg.limit}`;
      const rows = await fetchJson(url, 6500);
      if (Array.isArray(rows) && rows.length > 0) {
        const points = rows.map((r, idx) => {
          const open = parseNum(r[1]);
          const high = parseNum(r[2]);
          const low = parseNum(r[3]);
          const close = parseNum(r[4]);
          const volume = parseNum(r[5]);
          const turnover = parseNum(r[7]);
          const prev = idx > 0 ? parseNum(rows[idx - 1][4]) : open;
          const pct = prev ? ((close - prev) / prev) * 100 : null;
          return {
            time: formatEpoch(Number(r[0]), cfg.includeTime),
            open,
            close,
            high,
            low,
            volume,
            turnover,
            avg: null,
            pct,
          };
        }).filter((p) => p.close !== null);

        if (points.length > 0) {
          const preClose = cfg.mode === 'line' ? points[0].open : null;
          return { mode: cfg.mode, preClose, points, fetchedAt: Date.now() };
        }
      }
    } catch (_) { /* fallback to OKX */ }

    // Fallback: OKX public candles
    const okxUrl = `https://www.okx.com/api/v5/market/candles?instId=${encodeURIComponent(item.okxInstId)}&bar=${cfg.okxBar}&limit=${cfg.limit}`;
    const res = await fetchJson(okxUrl, 6500);
    const rawRows = res && Array.isArray(res.data) ? [...res.data].reverse() : [];
    if (rawRows.length > 0) {
      const points = rawRows.map((r, idx) => {
        const open = parseNum(r[1]);
        const high = parseNum(r[2]);
        const low = parseNum(r[3]);
        const close = parseNum(r[4]);
        const volume = parseNum(r[5]);
        const turnover = parseNum(r[7]) ?? parseNum(r[6]);
        const prev = idx > 0 ? parseNum(rawRows[idx - 1][4]) : open;
        const pct = prev ? ((close - prev) / prev) * 100 : null;
        return {
          time: formatEpoch(Number(r[0]), cfg.includeTime),
          open,
          close,
          high,
          low,
          volume,
          turnover,
          avg: null,
          pct,
        };
      }).filter((p) => p.close !== null);

      if (points.length > 0) {
        const preClose = cfg.mode === 'line' ? points[0].open : null;
        return { mode: cfg.mode, preClose, points, fetchedAt: Date.now() };
      }
    }
    throw new Error('No crypto chart data');
  }

  const DEFAULT_SIGNAL_API_URL = 'https://43.134.213.133';

  function getRadarApiUrl() {
    try {
      const saved = (localStorage.getItem('aiweb_vault_api_url_v1') || '').trim().replace(/\/+$/, '');
      if (!saved || saved === 'https://ai-web-vault-api.429055295.workers.dev') return DEFAULT_SIGNAL_API_URL;
      return saved;
    } catch (_) {
      return DEFAULT_SIGNAL_API_URL;
    }
  }

  function computeBollingerSeries(points, period = 20, mult = 2) {
    const n = points.length;
    const mid = new Array(n).fill(null);
    const upper = new Array(n).fill(null);
    const lower = new Array(n).fill(null);
    const pctB = new Array(n).fill(null);
    const bw = new Array(n).fill(null);
    for (let i = period - 1; i < n; i++) {
      let sum = 0;
      for (let j = i - period + 1; j <= i; j++) sum += points[j].close;
      const mean = sum / period;
      let varSum = 0;
      for (let j = i - period + 1; j <= i; j++) {
        const d = points[j].close - mean;
        varSum += d * d;
      }
      const std = Math.sqrt(varSum / period);
      const u = mean + mult * std;
      const l = mean - mult * std;
      const w = u - l;
      mid[i] = mean;
      upper[i] = u;
      lower[i] = l;
      pctB[i] = w > 0 ? (points[i].close - l) / w : 0.5;
      bw[i] = mean > 0 ? (w / mean) * 100 : 0;
    }
    return { mid, upper, lower, pctB, bw };
  }

  function getActiveAssetMeta() {
    if (state.radarAsset) {
      const r = state.radarAsset;
      const p = Number(r.close_price);
      return {
        id: `radar:${r.asset_id}`,
        name: r.name,
        code: r.display_code || r.code,
        region: r.market === 'cn' ? 'A股' : r.market === 'hk' ? '港股' : r.market === 'jp' ? '日股' : '海外',
        market: r.market === 'cn' ? 'CN' : r.market === 'hk' ? 'HK' : 'GLOBAL',
        desc: `信号雷达 · ${r.horizon_label || '观察标的'} · BOLL(20, 2) ${r.signal_label || ''}`,
        decimals: Number.isFinite(p) && p >= 100 ? 2 : 3,
        isCrypto: false,
        isRadar: true,
        raw: r,
      };
    }
    return ASSET_MAP[state.selectedId];
  }

  async function loadDetailChart(force = false) {
    const item = getActiveAssetMeta();
    const tf = state.timeframe;
    const isRadar = Boolean(item && item.isRadar);
    const effectiveTf = isRadar && (tf === '1d' || tf === '5d' || tf === 'monthly') ? 'daily' : tf;
    if (isRadar && effectiveTf !== tf) {
      state.timeframe = effectiveTf;
      document.querySelectorAll('.tf-btn').forEach((b) => {
        const active = b.dataset.tf === effectiveTf;
        b.classList.toggle('active', active);
        b.setAttribute('aria-selected', String(active));
      });
    }

    const cacheKey = `${item.id}:${effectiveTf}`;
    const cached = state.chartCache[cacheKey];
    const ttl = effectiveTf === '1d' ? 25000 : 120000;

    updateChartLegend(effectiveTf, Boolean(item.isCrypto));
    syncBollButtonState(effectiveTf);

    if (!force && cached && Date.now() - cached.fetchedAt < ttl) {
      state.activeChartData = cached;
      els.chartStatus.classList.add('hidden');
      drawDetailChart();
      return;
    }

    els.chartStatus.textContent = `正在加载 ${item.name} 走势...`;
    els.chartStatus.classList.remove('hidden');

    try {
      let data;
      if (isRadar) {
        const url = `${getRadarApiUrl()}/api/signals/kline/${encodeURIComponent(item.raw.asset_id)}?tf=${effectiveTf === 'weekly' ? 'weekly' : 'daily'}`;
        const res = await fetchJson(url, 9500);
        const rawBars = Array.isArray(res?.bars) ? res.bars : [];
        if (rawBars.length === 0) throw new Error('empty kline');
        const points = rawBars.map((b, idx) => {
          const prev = idx > 0 ? rawBars[idx - 1].close : b.open;
          const pct = prev ? ((b.close - prev) / prev) * 100 : 0;
          return {
            time: b.date,
            open: Number(b.open),
            close: Number(b.close),
            high: Number(b.high),
            low: Number(b.low),
            volume: Number(b.volume || 0),
            turnover: null,
            avg: null,
            pct,
          };
        });
        data = { mode: 'candle', preClose: null, points, fetchedAt: Date.now(), barStatus: res.bar_status || 'closed' };
      } else if (item.isCrypto) {
        data = await fetchCryptoChart(item, effectiveTf);
      } else if (effectiveTf === '1d') {
        data = await fetchEastmoneyIntraday(item, 1);
      } else if (effectiveTf === '5d') {
        data = await fetchEastmoneyIntraday(item, 5);
      } else if (effectiveTf === 'daily') {
        data = await fetchEquityKline(item, 101, 88);
      } else if (effectiveTf === 'weekly') {
        data = await fetchEquityKline(item, 102, 72);
      } else {
        data = await fetchEquityKline(item, 103, 52);
      }

      if (!isRadar && effectiveTf === '1d') {
        state.sparklines[item.id] = { preClose: data.preClose, points: data.points };
        updateCardSparkline(item.id);
      }

      state.chartCache[cacheKey] = data;
      const curItem = getActiveAssetMeta();
      if (curItem.id === item.id && state.timeframe === effectiveTf) {
        state.activeChartData = data;
        els.chartStatus.classList.add('hidden');
        state.hoverIndex = -1;
        els.chartTooltip.hidden = true;
        drawDetailChart();
      }
    } catch (_) {
      const curItem = getActiveAssetMeta();
      if (curItem.id === item.id && state.timeframe === effectiveTf) {
        state.activeChartData = null;
        els.chartStatus.textContent = '走势数据暂不可用，请稍后重试';
        els.chartStatus.classList.remove('hidden');
        clearCanvas();
      }
    }
  }

  async function loadAllSparklines() {
    if (state.sparklinesLoaded) return;
    state.sparklinesLoaded = true;

    // Fetch in small batches to avoid rate limits
    const batchSize = 4;
    for (let i = 0; i < ASSETS.length; i += batchSize) {
      const batch = ASSETS.slice(i, i + batchSize);
      await Promise.all(
        batch.map(async (item) => {
          if (state.sparklines[item.id] && state.sparklines[item.id].points.length > 0) return;
          try {
            const data = item.isCrypto
              ? await fetchCryptoChart(item, '1d')
              : await fetchEastmoneyIntraday(item, 1);
            state.sparklines[item.id] = { preClose: data.preClose, points: data.points };
            state.chartCache[`${item.id}:1d`] = data;
            updateCardSparkline(item.id);
          } catch (_) {
            // Leave quiet placeholder if market has no intraday feed
          }
        })
      );
    }
  }

  // =========================================================================
  // Rendering: Overview, Ranking, Cards, Detail Header
  // =========================================================================

  function getFilteredAssets() {
    return ASSETS.filter((a) => state.marketFilter === 'all' || a.market === state.marketFilter);
  }

  function renderOverview() {
    const sh = state.quotes.sh000001;
    const sz = state.quotes.sz399001;
    if (sh && sz && sh.turnover && sz.turnover) {
      els.statATurnover.textContent = fmtTurnover(sh.turnover + sz.turnover, false);
      els.statATurnoverSub.textContent = `沪市 ${fmtTurnover(sh.turnover)} · 深市 ${fmtTurnover(sz.turnover)}`;
    } else if (sh && sh.turnover) {
      els.statATurnover.textContent = fmtTurnover(sh.turnover, false);
      els.statATurnoverSub.textContent = '沪市成交额';
    }

    const loaded = ASSETS.map((item) => ({ item, q: state.quotes[item.id] })).filter((x) => x.q);
    if (loaded.length > 0) {
      let up = 0;
      let flat = 0;
      let down = 0;
      loaded.forEach(({ q }) => {
        if (q.pct > 0) up++;
        else if (q.pct < 0) down++;
        else flat++;
      });
      const total = loaded.length;
      els.statUpCount.textContent = `涨 ${up}`;
      els.statFlatCount.textContent = `平 ${flat}`;
      els.statDownCount.textContent = `跌 ${down}`;
      els.breadthSegUp.style.width = `${(up / total) * 100}%`;
      els.breadthSegFlat.style.width = `${(flat / total) * 100}%`;
      els.breadthSegDown.style.width = `${(down / total) * 100}%`;

      const sorted = [...loaded].sort((a, b) => (b.q.pct ?? 0) - (a.q.pct ?? 0));
      const top = sorted[0];
      const bottom = sorted[sorted.length - 1];

      els.statTopGainer.textContent = top.item.name;
      els.statTopGainer.className = `stat-value tabular ${dirClass(top.q.pct)}`;
      els.statTopGainerSub.textContent = `${fmtAssetPrice(top.q.price, top.item)} (${fmtSigned(top.q.pct, '%')})`;

      els.statTopLoser.textContent = bottom.item.name;
      els.statTopLoser.className = `stat-value tabular ${dirClass(bottom.q.pct)}`;
      els.statTopLoserSub.textContent = `${fmtAssetPrice(bottom.q.price, bottom.item)} (${fmtSigned(bottom.q.pct, '%')})`;
    }

    if (state.lastUpdated) {
      els.statUpdatedAt.textContent = state.lastUpdated;
    }
  }

  function renderComparison() {
    const scope = getFilteredAssets();
    const labelMap = {
      all: '全部 27 个全球股指与加密货币强弱对比',
      CN: 'A股 8 大核心指数强弱对比',
      HK: '港股 4 大核心指数强弱对比',
      GLOBAL: '全球 9 大国家核心股指强弱对比',
      CRYPTO: '6 大主流虚拟货币 24H 涨跌对比',
    };
    els.comparisonSub.textContent = labelMap[state.marketFilter] || '';

    const entries = scope.map((item) => ({ item, q: state.quotes[item.id] }));
    entries.sort((a, b) => {
      const pa = a.q && Number.isFinite(a.q.pct) ? a.q.pct : -999;
      const pb = b.q && Number.isFinite(b.q.pct) ? b.q.pct : -999;
      return pb - pa;
    });

    const maxAbs = Math.max(
      1,
      ...entries.map((e) => (e.q && Number.isFinite(e.q.pct) ? Math.abs(e.q.pct) : 0))
    );

    els.comparisonList.innerHTML = entries
      .map(({ item, q }) => {
        const pct = q && Number.isFinite(q.pct) ? q.pct : null;
        const cls = dirClass(pct);
        const tone = dirTone(pct);
        const widthPct = pct !== null ? Math.min(48, (Math.abs(pct) / maxAbs) * 48) : 0;
        const leftPct = pct !== null && pct < 0 ? 50 - widthPct : 50;
        const isActive = item.id === state.selectedId ? 'active' : '';

        return `
          <div class="comp-row ${isActive}" data-id="${item.id}" role="button" tabindex="0">
            <span class="comp-name">${item.name}</span>
            <div class="comp-bar-track">
              <div class="comp-bar-center"></div>
              <div class="comp-bar-fill ${tone}" style="left:${leftPct}%; width:${widthPct}%;"></div>
            </div>
            <span class="comp-pct tabular ${cls}">${fmtSigned(pct, '%')}</span>
          </div>
        `;
      })
      .join('');
  }

  function buildSparklineSvg(id) {
    const sp = state.sparklines[id];
    const q = state.quotes[id];
    if (!sp || !sp.points || sp.points.length < 2) {
      return '<span class="sparkline-placeholder">走势加载中</span>';
    }

    const pts = sp.points;
    const pre = sp.preClose ?? (q ? q.prevClose : null) ?? pts[0].close;
    const values = pts.map((p) => p.close);
    let min = Math.min(...values, pre);
    let max = Math.max(...values, pre);
    if (max === min) { max += 1; min -= 1; }

    const W = 220;
    const H = 42;
    const padY = 4;
    const usableH = H - padY * 2;
    const mapY = (v) => padY + (1 - (v - min) / (max - min)) * usableH;

    const step = Math.max(1, Math.floor(pts.length / 80));
    const coords = [];
    for (let i = 0; i < pts.length; i += step) {
      coords.push([(i / (pts.length - 1)) * W, mapY(pts[i].close)]);
    }
    if ((pts.length - 1) % step !== 0) {
      coords.push([W, mapY(pts[pts.length - 1].close)]);
    }

    const linePath = coords.map((c, idx) => `${idx === 0 ? 'M' : 'L'}${c[0].toFixed(1)},${c[1].toFixed(1)}`).join(' ');
    const areaPath = `${linePath} L${W},${H} L0,${H} Z`;
    const refY = mapY(pre).toFixed(1);

    const lastClose = pts[pts.length - 1].close;
    const pct = q ? q.pct : lastClose - pre;
    const color = pct > 0 ? 'var(--up)' : pct < 0 ? 'var(--down)' : 'var(--flat)';
    const gradId = `sg-${id}`;

    return `
      <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <linearGradient id="${gradId}" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="${color}" stop-opacity="0.26" />
            <stop offset="100%" stop-color="${color}" stop-opacity="0.01" />
          </linearGradient>
        </defs>
        <line x1="0" y1="${refY}" x2="${W}" y2="${refY}" stroke="var(--text-muted)" stroke-opacity="0.45" stroke-width="1" stroke-dasharray="3,3" />
        <path d="${areaPath}" fill="url(#${gradId})" />
        <path d="${linePath}" fill="none" stroke="${color}" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round" />
      </svg>
    `;
  }

  function updateCardSparkline(id) {
    const el = els.marketGroups.querySelector(`.index-card[data-id="${id}"] .card-sparkline`);
    if (el) el.innerHTML = buildSparklineSvg(id);
  }

  function saveCollapsedGroups() {
    try {
      localStorage.setItem(COLLAPSED_STORAGE_KEY, JSON.stringify(state.collapsedGroups));
    } catch (_) { /* ignore */ }
  }

  function sortList(list) {
    if (state.sortBy === 'default') return list;
    return [...list].sort((a, b) => {
      const qa = state.quotes[a.id];
      const qb = state.quotes[b.id];
      if (state.sortBy === 'pct-desc') return (qb?.pct ?? -999) - (qa?.pct ?? -999);
      if (state.sortBy === 'pct-asc') return (qa?.pct ?? 999) - (qb?.pct ?? 999);
      if (state.sortBy === 'turnover-desc') return (qb?.turnover ?? -1) - (qa?.turnover ?? -1);
      return 0;
    });
  }

  function renderCardHtml(item) {
    const q = state.quotes[item.id];
    const cls = dirClass(q?.pct);
    const tone = dirTone(q?.pct);
    const selected = item.id === state.selectedId ? 'selected' : '';
    const bCls = badgeClass(item.market);
    const diffDec = item.decimals || 2;

    let rangePos = 50;
    if (q && q.high !== null && q.low !== null && q.high > q.low && q.price !== null) {
      rangePos = Math.max(0, Math.min(100, ((q.price - q.low) / (q.high - q.low)) * 100));
    }

    const turnoverText = item.isCrypto
      ? `24H ${fmtTurnover(q?.turnover, true)}`
      : `额 ${fmtTurnover(q?.turnover, false)}`;

    return `
      <article class="index-card ${tone} ${selected}" data-id="${item.id}" role="button" tabindex="0">
        <div class="card-top">
          <div class="card-id-col">
            <div class="card-name">${item.name}</div>
            <div class="card-code">${item.code}</div>
          </div>
          <span class="market-badge ${bCls}">${item.region}</span>
        </div>

        <div class="card-price-row tabular">
          <div class="card-price ${cls}">${fmtAssetPrice(q?.price, item)}</div>
          <div class="card-change-stack">
            <span class="card-pct ${cls}">${fmtSigned(q?.pct, '%')}</span>
            <span class="card-diff ${cls}">${fmtSigned(q?.change, '', diffDec)}</span>
          </div>
        </div>

        <div class="card-sparkline">${buildSparklineSvg(item.id)}</div>

        <div class="range-block tabular">
          <div class="range-labels">
            <span>低 ${fmtAssetPrice(q?.low, item)}</span>
            <span>高 ${fmtAssetPrice(q?.high, item)}</span>
          </div>
          <div class="range-track">
            <div class="range-fill" style="width:${rangePos.toFixed(1)}%"></div>
            <div class="range-dot" style="left:${rangePos.toFixed(1)}%"></div>
          </div>
        </div>

        <div class="card-footer tabular">
          <span>${turnoverText}</span>
          <span>振 ${q && q.amplitude !== null ? q.amplitude.toFixed(2) + '%' : '--'}</span>
        </div>
      </article>
    `;
  }

  function updateToggleAllBtn() {
    if (!els.btnToggleAllGroups) return;
    const activeGroups = CATEGORY_GROUPS.filter(
      (g) => state.marketFilter === 'all' || state.marketFilter === g.key
    );
    const anyExpanded = activeGroups.some((g) => !state.collapsedGroups[g.key]);
    els.btnToggleAllGroups.textContent = anyExpanded ? '全部折叠' : '全部展开';
  }

  function renderCards() {
    const groupsToRender = CATEGORY_GROUPS.filter(
      (g) => state.marketFilter === 'all' || state.marketFilter === g.key
    );

    els.marketGroups.innerHTML = groupsToRender
      .map((group) => {
        const items = sortList(ASSETS.filter((a) => a.market === group.key));
        const isCollapsed = state.marketFilter === 'all' && Boolean(state.collapsedGroups[group.key]);

        const loaded = items.map((i) => state.quotes[i.id]).filter(Boolean);
        let up = 0;
        let down = 0;
        let sumPct = 0;
        loaded.forEach((q) => {
          if (q.pct > 0) up++;
          else if (q.pct < 0) down++;
          if (Number.isFinite(q.pct)) sumPct += q.pct;
        });
        const avgPct = loaded.length > 0 ? sumPct / loaded.length : null;
        const avgCls = dirClass(avgPct);
        const summaryHtml = loaded.length > 0
          ? `<span class="group-stat-pill tabular"><b class="is-up">${up}涨</b> / <b class="is-down">${down}跌</b></span>
             <span class="group-avg-pill tabular ${avgCls}">均 ${fmtSigned(avgPct, '%')}</span>`
          : `<span class="group-stat-pill">${items.length} 只</span>`;

        return `
          <section class="market-group ${isCollapsed ? 'is-collapsed' : ''}" data-group="${group.key}">
            <button class="market-group-header" type="button" data-toggle-group="${group.key}" aria-expanded="${!isCollapsed}">
              <div class="group-title-left">
                <span class="group-dot dot-${group.badgeCls}"></span>
                <div class="group-title-text">
                  <span class="group-title">${group.title}</span>
                  <span class="group-count tabular">${items.length}</span>
                  <span class="group-sub">${group.sub}</span>
                </div>
              </div>
              <div class="group-header-right">
                ${summaryHtml}
                <span class="chevron-icon" aria-hidden="true">▾</span>
              </div>
            </button>
            <div class="market-group-body">
              <div class="cards-grid">
                ${items.map(renderCardHtml).join('')}
              </div>
            </div>
          </section>
        `;
      })
      .join('');

    updateToggleAllBtn();
  }

  function applyRankingCollapseState() {
    if (!els.comparisonPanel || !els.btnToggleRanking) return;
    els.comparisonPanel.classList.toggle('is-collapsed', state.rankingCollapsed);
    els.btnToggleRanking.setAttribute('aria-expanded', String(!state.rankingCollapsed));
  }

  function syncBollButtonState(tf = state.timeframe) {
    if (!els.btnToggleBoll) return;
    const isCandle = tf === 'daily' || tf === 'weekly' || tf === 'monthly';
    els.btnToggleBoll.disabled = !isCandle;
    els.btnToggleBoll.classList.toggle('is-active', Boolean(state.showBoll && isCandle));
    els.btnToggleBoll.setAttribute('aria-pressed', String(Boolean(state.showBoll && isCandle)));
    els.btnToggleBoll.title = isCandle ? '叠加布林带 BOLL(20, 2)' : '切换到日K/周K/月K后可叠加布林带';
  }

  function renderDetailHeader() {
    const item = getActiveAssetMeta();
    if (item.isRadar) {
      const r = item.raw;
      const cls = dirClass(r.change_pct);
      els.detailMarketBadge.textContent = item.region;
      els.detailMarketBadge.className = `market-badge ${badgeClass(item.market)}`;
      els.detailName.textContent = item.name;
      els.detailCode.textContent = item.code;
      els.detailDesc.textContent = item.desc;

      els.detailPrice.textContent = fmtAssetPrice(Number(r.close_price), item);
      els.detailPrice.className = `detail-price tabular ${cls}`;
      els.detailChange.textContent = r.bar_date || '最新收盘';
      els.detailChange.className = 'muted-text';
      els.detailPct.textContent = fmtSigned(Number(r.change_pct), '%');
      els.detailPct.className = `change-pill ${cls}`;

      els.tfBtn1d.textContent = '分时';
      els.mlOpen.textContent = '日线 %B';
      els.mlPrev.textContent = '周线 %B';
      els.mlHigh.textContent = '日上轨';
      els.mlLow.textContent = '日下轨';
      els.mlAmp.textContent = '带宽 BW';
      els.mlTurnover.textContent = '量比';

      els.mOpen.textContent = r.daily_pct_b !== null && r.daily_pct_b !== undefined ? `${(r.daily_pct_b * 100).toFixed(1)}%` : '--';
      els.mPrev.textContent = r.weekly_pct_b !== null && r.weekly_pct_b !== undefined ? `${(r.weekly_pct_b * 100).toFixed(1)}%` : '--';
      els.mHigh.textContent = fmtAssetPrice(r.daily_upper, item);
      els.mLow.textContent = fmtAssetPrice(r.daily_lower, item);
      els.mAmp.textContent = r.daily_bw !== null && r.daily_bw !== undefined ? `${Number(r.daily_bw).toFixed(2)}%` : '--';
      els.mTurnover.textContent = r.volume_ratio !== null && r.volume_ratio !== undefined ? Number(r.volume_ratio).toFixed(2) : '--';
      return;
    }

    const q = state.quotes[item.id];
    const cls = dirClass(q?.pct);
    const diffDec = item.decimals || 2;

    els.detailMarketBadge.textContent = item.region;
    els.detailMarketBadge.className = `market-badge ${badgeClass(item.market)}`;
    els.detailName.textContent = item.name;
    els.detailCode.textContent = item.code;
    els.detailDesc.textContent = item.desc;

    els.detailPrice.textContent = fmtAssetPrice(q?.price, item);
    els.detailPrice.className = `detail-price tabular ${cls}`;
    els.detailChange.textContent = fmtSigned(q?.change, '', diffDec);
    els.detailChange.className = cls;
    els.detailPct.textContent = fmtSigned(q?.pct, '%');
    els.detailPct.className = `change-pill ${cls}`;

    els.tfBtn1d.textContent = item.isCrypto ? '24H' : '分时';
    els.mlOpen.textContent = item.isCrypto ? '24H开盘' : '今开';
    els.mlPrev.textContent = item.isCrypto ? '24H基准' : '昨收';
    els.mlHigh.textContent = item.isCrypto ? '24H最高' : '最高';
    els.mlLow.textContent = item.isCrypto ? '24H最低' : '最低';
    els.mlAmp.textContent = item.isCrypto ? '24H振幅' : '振幅';
    els.mlTurnover.textContent = item.isCrypto ? '24H成交额' : '成交额';

    els.mOpen.textContent = fmtAssetPrice(q?.open, item);
    els.mPrev.textContent = fmtAssetPrice(q?.prevClose, item);
    els.mHigh.textContent = fmtAssetPrice(q?.high, item);
    els.mLow.textContent = fmtAssetPrice(q?.low, item);
    els.mAmp.textContent = q && q.amplitude !== null ? `${q.amplitude.toFixed(2)}%` : '--';
    els.mTurnover.textContent = fmtTurnover(q?.turnover, Boolean(item.isCrypto));
  }

  function updateChartLegend(tf, isCrypto) {
    if (tf === '1d' || tf === '5d') {
      els.chartLegend.innerHTML = isCrypto
        ? `<span class="legend-item"><i class="swatch line"></i>实时价格</span>
           <span class="legend-item"><i class="swatch ref"></i>起点基准</span>`
        : `<span class="legend-item"><i class="swatch line"></i>分时价</span>
           <span class="legend-item"><i class="swatch avg"></i>均价</span>
           <span class="legend-item"><i class="swatch ref"></i>昨收参考</span>`;
    } else if (state.showBoll) {
      els.chartLegend.innerHTML = `
        <span class="legend-item"><i class="swatch" style="background:var(--up);height:8px;width:8px;"></i>阳线</span>
        <span class="legend-item"><i class="swatch" style="background:var(--down);height:8px;width:8px;"></i>阴线</span>
        <span class="legend-item"><i class="swatch boll-u"></i>上轨</span>
        <span class="legend-item"><i class="swatch boll-m"></i>中轨</span>
        <span class="legend-item"><i class="swatch boll-l"></i>下轨</span>
      `;
    } else {
      els.chartLegend.innerHTML = `
        <span class="legend-item"><i class="swatch" style="background:var(--up);height:8px;width:8px;"></i>阳线</span>
        <span class="legend-item"><i class="swatch" style="background:var(--down);height:8px;width:8px;"></i>阴线</span>
        <span class="legend-item"><i class="swatch avg"></i>MA5 均线</span>
      `;
    }
  }

  // =========================================================================
  // High-DPI Interactive Canvas Chart Renderer
  // =========================================================================

  let chartGeom = null;

  function clearCanvas() {
    const canvas = els.detailCanvas;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  }

  function drawDetailChart() {
    if (!state.isActive) return;
    const data = state.activeChartData;
    if (!data || !data.points || data.points.length === 0) return;

    const item = getActiveAssetMeta();
    const dec = item && item.decimals ? item.decimals : 2;

    const canvas = els.detailCanvas;
    const rect = els.chartStage.getBoundingClientRect();
    if (rect.width < 40 || rect.height < 40) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const W = Math.floor(rect.width);
    const H = Math.floor(rect.height);

    canvas.width = W * dpr;
    canvas.height = H * dpr;
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);

    const pad = { top: 18, right: 72, bottom: 26, left: 14 };
    const volH = data.mode === 'candle' ? 44 : 30;
    const priceTop = pad.top;
    const priceH = H - pad.top - pad.bottom - volH - 8;
    const volTop = priceTop + priceH + 8;
    const plotW = W - pad.left - pad.right;

    const pts = data.points;
    const n = pts.length;

    const upColor = getCssVar('--up');
    const downColor = getCssVar('--down');
    const accentColor = getCssVar('--accent');
    const avgColor = getCssVar('--avg-line');
    const gridColor = getCssVar('--grid-line');
    const textMuted = getCssVar('--text-muted');
    const textMain = getCssVar('--text');

    const bollData = data.mode === 'candle' && state.showBoll ? computeBollingerSeries(pts, 20, 2) : null;
    data._boll = bollData;

    let minP = Infinity;
    let maxP = -Infinity;
    if (data.mode === 'line') {
      pts.forEach((p) => {
        if (p.close < minP) minP = p.close;
        if (p.close > maxP) maxP = p.close;
        if (p.avg !== null && p.avg > 0) {
          if (p.avg < minP) minP = p.avg;
          if (p.avg > maxP) maxP = p.avg;
        }
      });
      if (data.preClose) {
        minP = Math.min(minP, data.preClose);
        maxP = Math.max(maxP, data.preClose);
      }
    } else {
      pts.forEach((p, i) => {
        if (p.low < minP) minP = p.low;
        if (p.high > maxP) maxP = p.high;
        if (bollData && bollData.lower[i] !== null && bollData.lower[i] < minP) minP = bollData.lower[i];
        if (bollData && bollData.upper[i] !== null && bollData.upper[i] > maxP) maxP = bollData.upper[i];
      });
    }

    const span = maxP - minP || (maxP * 0.01) || 1;
    minP -= span * 0.06;
    maxP += span * 0.06;

    const mapY = (v) => priceTop + (1 - (v - minP) / (maxP - minP)) * priceH;
    const mapX = (i) => {
      if (n <= 1) return pad.left + plotW / 2;
      if (data.mode === 'candle') return pad.left + (plotW / n) * (i + 0.5);
      return pad.left + (i / (n - 1)) * plotW;
    };

    chartGeom = { pad, plotW, priceTop, priceH, volTop, volH, n, mapX, mapY };

    // Y-axis grid & labels
    const rows = 4;
    ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    for (let r = 0; r <= rows; r++) {
      const y = priceTop + (r / rows) * priceH;
      const val = maxP - (r / rows) * (maxP - minP);
      ctx.strokeStyle = gridColor;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(pad.left, Math.round(y) + 0.5);
      ctx.lineTo(W - pad.right, Math.round(y) + 0.5);
      ctx.stroke();

      ctx.fillStyle = textMuted;
      const labelDec = dec === 4 ? 4 : val >= 1000 ? 0 : 2;
      ctx.fillText(val.toFixed(labelDec), W - pad.right + 7, y);
    }

    // X-axis labels
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    const xTicks = Math.min(5, n);
    for (let t = 0; t < xTicks; t++) {
      const idx = xTicks === 1 ? 0 : Math.round((t / (xTicks - 1)) * (n - 1));
      const x = mapX(idx);
      const rawT = pts[idx].time || '';
      const label = state.timeframe === '1d'
        ? rawT.slice(11, 16)
        : state.timeframe === '5d'
        ? rawT.slice(5, 10)
        : rawT.slice(2, 10);
      ctx.fillStyle = textMuted;
      ctx.fillText(label, Math.max(pad.left + 20, Math.min(W - pad.right - 20, x)), H - pad.bottom + 8);
    }

    // Volume bars
    const maxVol = Math.max(1e-9, ...pts.map((p) => p.volume || 0));
    const barW = Math.max(1.5, Math.min(10, (plotW / n) * 0.65));
    pts.forEach((p, i) => {
      if (!p.volume) return;
      const x = mapX(i);
      const h = Math.max(1, (p.volume / maxVol) * (volH - 2));
      const isRise = data.mode === 'candle'
        ? p.close >= p.open
        : i === 0
        ? p.close >= (data.preClose ?? p.close)
        : p.close >= pts[i - 1].close;
      ctx.fillStyle = isRise ? upColor : downColor;
      ctx.globalAlpha = 0.32;
      ctx.fillRect(x - barW / 2, volTop + volH - h, barW, h);
    });
    ctx.globalAlpha = 1;

    if (data.mode === 'line') {
      if (data.preClose) {
        const refY = mapY(data.preClose);
        ctx.save();
        ctx.strokeStyle = textMuted;
        ctx.globalAlpha = 0.6;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(pad.left, refY);
        ctx.lineTo(W - pad.right, refY);
        ctx.stroke();
        ctx.restore();
      }

      const last = pts[n - 1].close;
      const isPositive = data.preClose ? last >= data.preClose : true;
      const lineCol = state.timeframe === '1d' ? (isPositive ? upColor : downColor) : accentColor;

      const grad = ctx.createLinearGradient(0, priceTop, 0, priceTop + priceH);
      grad.addColorStop(0, lineCol);
      grad.addColorStop(1, 'transparent');

      ctx.save();
      ctx.beginPath();
      pts.forEach((p, i) => {
        const x = mapX(i);
        const y = mapY(p.close);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.lineTo(mapX(n - 1), priceTop + priceH);
      ctx.lineTo(mapX(0), priceTop + priceH);
      ctx.closePath();
      ctx.fillStyle = grad;
      ctx.globalAlpha = 0.16;
      ctx.fill();
      ctx.restore();

      ctx.beginPath();
      pts.forEach((p, i) => {
        const x = mapX(i);
        const y = mapY(p.close);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.strokeStyle = lineCol;
      ctx.lineWidth = 2;
      ctx.lineJoin = 'round';
      ctx.stroke();

      if (pts.some((p) => p.avg && p.avg > 0)) {
        ctx.beginPath();
        let started = false;
        pts.forEach((p, i) => {
          if (!p.avg || p.avg <= 0) return;
          const x = mapX(i);
          const y = mapY(p.avg);
          if (!started) { ctx.moveTo(x, y); started = true; }
          else ctx.lineTo(x, y);
        });
        ctx.strokeStyle = avgColor;
        ctx.lineWidth = 1.3;
        ctx.globalAlpha = 0.85;
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
    } else {
      if (bollData) {
        // Draw shaded BOLL channel first so candles stay crisp on top
        const firstValid = bollData.upper.findIndex((v) => v !== null);
        if (firstValid >= 0) {
          ctx.save();
          ctx.beginPath();
          for (let i = firstValid; i < n; i++) {
            if (bollData.upper[i] === null) continue;
            const x = mapX(i);
            const y = mapY(bollData.upper[i]);
            if (i === firstValid) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          for (let i = n - 1; i >= firstValid; i--) {
            if (bollData.lower[i] === null) continue;
            ctx.lineTo(mapX(i), mapY(bollData.lower[i]));
          }
          ctx.closePath();
          ctx.fillStyle = accentColor;
          ctx.globalAlpha = 0.08;
          ctx.fill();
          ctx.restore();

          const drawBand = (arr, color, width, dash = []) => {
            ctx.save();
            ctx.beginPath();
            ctx.strokeStyle = color;
            ctx.lineWidth = width;
            if (dash.length) ctx.setLineDash(dash);
            let started = false;
            for (let i = firstValid; i < n; i++) {
              if (arr[i] === null) continue;
              const x = mapX(i);
              const y = mapY(arr[i]);
              if (!started) { ctx.moveTo(x, y); started = true; }
              else ctx.lineTo(x, y);
            }
            ctx.stroke();
            ctx.restore();
          };
          drawBand(bollData.upper, '#f59e0b', 1.25, [4, 3]);
          drawBand(bollData.mid, accentColor, 1.5);
          drawBand(bollData.lower, '#14b8a6', 1.25, [4, 3]);
        }
      }

      const candleW = Math.max(2.5, Math.min(11, (plotW / n) * 0.68));
      pts.forEach((p, i) => {
        const x = mapX(i);
        const openY = mapY(p.open);
        const closeY = mapY(p.close);
        const col = p.close >= p.open ? upColor : downColor;

        ctx.strokeStyle = col;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(x, mapY(p.high));
        ctx.lineTo(x, mapY(p.low));
        ctx.stroke();

        const bodyTop = Math.min(openY, closeY);
        const bodyH = Math.max(1.5, Math.abs(closeY - openY));
        ctx.fillStyle = col;
        ctx.fillRect(x - candleW / 2, bodyTop, candleW, bodyH);
      });

      if (!bollData) {
        ctx.beginPath();
        let started = false;
        for (let i = 4; i < n; i++) {
          let sum = 0;
          for (let k = i - 4; k <= i; k++) sum += pts[k].close;
          const x = mapX(i);
          const y = mapY(sum / 5);
          if (!started) { ctx.moveTo(x, y); started = true; }
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = avgColor;
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    }

    if (state.hoverIndex >= 0 && state.hoverIndex < n) {
      const p = pts[state.hoverIndex];
      const cx = mapX(state.hoverIndex);
      const cy = mapY(p.close);

      ctx.save();
      ctx.strokeStyle = textMain;
      ctx.globalAlpha = 0.35;
      ctx.setLineDash([3, 3]);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(cx, priceTop);
      ctx.lineTo(cx, volTop + volH);
      ctx.moveTo(pad.left, cy);
      ctx.lineTo(W - pad.right, cy);
      ctx.stroke();
      ctx.restore();

      ctx.beginPath();
      ctx.arc(cx, cy, 4, 0, Math.PI * 2);
      ctx.fillStyle = accentColor;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = textMain;
      ctx.stroke();
    }
  }

  function handleChartPointer(clientX) {
    const data = state.activeChartData;
    if (!data || !chartGeom || !data.points.length) return;
    const item = getActiveAssetMeta();
    const rect = els.chartStage.getBoundingClientRect();
    const x = clientX - rect.left;
    const { pad, plotW, n } = chartGeom;
    const ratio = (x - pad.left) / plotW;

    if (ratio < -0.02 || ratio > 1.02) {
      hideChartHover();
      return;
    }

    const idx = Math.max(0, Math.min(n - 1, Math.round(ratio * (n - 1))));
    state.hoverIndex = idx;
    drawDetailChart();

    const p = data.points[idx];
    const ref = data.preClose ?? p.open ?? p.close;
    const pct = p.pct !== undefined && p.pct !== null
      ? p.pct
      : ref
      ? ((p.close - ref) / ref) * 100
      : null;

    if (data.mode === 'line') {
      els.chartTooltip.innerHTML = `
        <div class="tooltip-title">${p.time}</div>
        <div class="tooltip-grid">
          <span>价格</span><span>${fmtAssetPrice(p.close, item)}</span>
          <span>涨跌幅</span><span class="${dirClass(pct)}">${fmtSigned(pct, '%')}</span>
          ${p.avg ? `<span>均价</span><span>${fmtAssetPrice(p.avg, item)}</span>` : ''}
          ${p.turnover ? `<span>成交额</span><span>${fmtTurnover(p.turnover, Boolean(item.isCrypto))}</span>` : ''}
        </div>
      `;
    } else {
      const b = data._boll;
      const hasB = b && b.upper[idx] !== null;
      els.chartTooltip.innerHTML = `
        <div class="tooltip-title">${p.time}</div>
        <div class="tooltip-grid">
          <span>开盘</span><span>${fmtAssetPrice(p.open, item)}</span>
          <span>收盘</span><span>${fmtAssetPrice(p.close, item)}</span>
          <span>最高</span><span>${fmtAssetPrice(p.high, item)}</span>
          <span>最低</span><span>${fmtAssetPrice(p.low, item)}</span>
          <span>涨跌幅</span><span class="${dirClass(pct)}">${fmtSigned(pct, '%')}</span>
          ${hasB ? `<span>BOLL上/中/下</span><span>${fmtAssetPrice(b.upper[idx], item)} / ${fmtAssetPrice(b.mid[idx], item)} / ${fmtAssetPrice(b.lower[idx], item)}</span>` : ''}
          ${hasB ? `<span>%B / 带宽</span><span>${(b.pctB[idx] * 100).toFixed(1)}% / ${b.bw[idx].toFixed(2)}%</span>` : ''}
          ${p.turnover ? `<span>成交额</span><span>${fmtTurnover(p.turnover, Boolean(item.isCrypto))}</span>` : ''}
        </div>
      `;
    }

    els.chartTooltip.hidden = false;
    if (x < rect.width * 0.45) {
      els.chartTooltip.style.left = 'auto';
      els.chartTooltip.style.right = '80px';
    } else {
      els.chartTooltip.style.right = 'auto';
      els.chartTooltip.style.left = '14px';
    }
  }

  function hideChartHover() {
    if (state.hoverIndex !== -1) {
      state.hoverIndex = -1;
      els.chartTooltip.hidden = true;
      drawDetailChart();
    }
  }

  // =========================================================================
  // Interactions & Lifecycle
  // =========================================================================

  function selectAsset(id, scrollToChart = false) {
    if (!ASSET_MAP[id]) return;
    state.radarAsset = null;
    state.selectedId = id;
    renderDetailHeader();
    renderCards();
    renderComparison();
    loadDetailChart(false);
    if (scrollToChart && window.innerWidth <= 860 && els.detailPanel) {
      els.detailPanel.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  function openRadarAsset(signalObj, tf = 'daily') {
    if (!signalObj || !signalObj.asset_id) return;
    state.radarAsset = signalObj;
    state.timeframe = tf === 'weekly' ? 'weekly' : 'daily';
    state.showBoll = true;
    localStorage.setItem('mkt_show_boll', '1');
    document.querySelectorAll('.tf-btn').forEach((b) => {
      const active = b.dataset.tf === state.timeframe;
      b.classList.toggle('active', active);
      b.setAttribute('aria-selected', String(active));
    });
    renderDetailHeader();
    syncBollButtonState(state.timeframe);
    loadDetailChart(true);
    if (els.detailPanel) {
      requestAnimationFrame(() => {
        els.detailPanel.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    }
  }

  function applyColorScheme(scheme) {
    document.documentElement.setAttribute('data-color-scheme', scheme);
    if (els.colorModeLabel) els.colorModeLabel.textContent = scheme === 'cn' ? '红涨绿跌' : '绿涨红跌';
    localStorage.setItem('mkt_color_scheme', scheme);
    drawDetailChart();
  }

  function bindEvents() {
    // Collapsible group header toggle & card selection
    els.marketGroups.addEventListener('click', (e) => {
      const toggleBtn = e.target.closest('[data-toggle-group]');
      if (toggleBtn) {
        const key = toggleBtn.dataset.toggleGroup;
        state.collapsedGroups[key] = !state.collapsedGroups[key];
        saveCollapsedGroups();
        renderCards();
        return;
      }
      const card = e.target.closest('.index-card');
      if (card) selectAsset(card.dataset.id, true);
    });

    if (els.btnToggleAllGroups) {
      els.btnToggleAllGroups.addEventListener('click', () => {
        const activeGroups = CATEGORY_GROUPS.filter(
          (g) => state.marketFilter === 'all' || state.marketFilter === g.key
        );
        const anyExpanded = activeGroups.some((g) => !state.collapsedGroups[g.key]);
        activeGroups.forEach((g) => {
          state.collapsedGroups[g.key] = anyExpanded;
        });
        saveCollapsedGroups();
        renderCards();
      });
    }

    if (els.btnToggleRanking) {
      els.btnToggleRanking.addEventListener('click', () => {
        state.rankingCollapsed = !state.rankingCollapsed;
        applyRankingCollapseState();
      });
    }

    els.comparisonList.addEventListener('click', (e) => {
      const row = e.target.closest('.comp-row');
      if (row) selectAsset(row.dataset.id, true);
    });

    document.querySelectorAll('#markets-board-view .filter-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('#markets-board-view .filter-btn').forEach((b) => {
          b.classList.remove('active');
          b.setAttribute('aria-selected', 'false');
        });
        btn.classList.add('active');
        btn.setAttribute('aria-selected', 'true');
        state.marketFilter = btn.dataset.market;
        if (state.marketFilter !== 'all') {
          state.collapsedGroups[state.marketFilter] = false;
        }
        renderCards();
        renderComparison();
      });
    });

    els.sortSelect.addEventListener('change', (e) => {
      state.sortBy = e.target.value;
      renderCards();
    });

    document.querySelectorAll('.tf-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.tf-btn').forEach((b) => {
          b.classList.remove('active');
          b.setAttribute('aria-selected', 'false');
        });
        btn.classList.add('active');
        btn.setAttribute('aria-selected', 'true');
        state.timeframe = btn.dataset.tf;
        loadDetailChart(false);
      });
    });

    if (els.btnToggleBoll) {
      els.btnToggleBoll.addEventListener('click', () => {
        if (state.timeframe !== 'daily' && state.timeframe !== 'weekly' && state.timeframe !== 'monthly') return;
        state.showBoll = !state.showBoll;
        localStorage.setItem('mkt_show_boll', state.showBoll ? '1' : '0');
        syncBollButtonState(state.timeframe);
        updateChartLegend(state.timeframe, Boolean(getActiveAssetMeta().isCrypto));
        drawDetailChart();
      });
    }

    els.btnRefresh.addEventListener('click', () => {
      state.countdown = state.refreshSec;
      fetchAllQuotes();
      loadDetailChart(true);
    });

    els.refreshInterval.addEventListener('change', (e) => {
      state.refreshSec = Number(e.target.value);
      state.countdown = state.refreshSec;
      els.statCountdown.textContent = state.refreshSec > 0 ? `${state.countdown}s 后自动刷新` : '自动刷新已暂停';
    });

    if (els.btnColorMode) {
      els.btnColorMode.addEventListener('click', () => {
        const cur = document.documentElement.getAttribute('data-color-scheme');
        applyColorScheme(cur === 'cn' ? 'intl' : 'cn');
      });
    }

    els.chartStage.addEventListener('mousemove', (e) => handleChartPointer(e.clientX));
    els.chartStage.addEventListener('mouseleave', hideChartHover);
    els.chartStage.addEventListener('touchmove', (e) => {
      if (e.touches && e.touches[0]) handleChartPointer(e.touches[0].clientX);
    }, { passive: true });
    els.chartStage.addEventListener('touchend', hideChartHover);

    let resizeTimer = null;
    window.addEventListener('resize', () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(drawDetailChart, 80);
    });
  }

  function startTimer() {
    if (state.timerId) return;
    updateSessionPills();
    state.timerId = setInterval(() => {
      if (!state.isActive) return;
      updateSessionPills();
      if (state.refreshSec <= 0) {
        els.statCountdown.textContent = '自动刷新已暂停';
        return;
      }
      state.countdown -= 1;
      if (state.countdown <= 0) {
        state.countdown = state.refreshSec;
        fetchAllQuotes();
        if (state.timeframe === '1d') loadDetailChart(true);
      }
      els.statCountdown.textContent = `${state.countdown}s 后自动刷新`;
    }, 1000);
  }

  async function activateBoard() {
    if (!state.initialized) {
      state.initialized = true;
      applyColorScheme(localStorage.getItem('mkt_color_scheme') || 'cn');
      applyRankingCollapseState();
      bindEvents();
      renderCards();
      renderComparison();
      renderDetailHeader();
      startTimer();

      await fetchAllQuotes();
      await loadDetailChart(true);
      loadAllSparklines();
    } else {
      updateSessionPills();
      requestAnimationFrame(() => drawDetailChart());
    }
  }

  async function activate() {
    state.isActive = true;
    const mode = window.SignalRadarApp?.getMode?.() || 'radar';
    if (mode === 'board') {
      await activateBoard();
    }
  }

  function deactivate() {
    state.isActive = false;
  }

  window.MarketApp = {
    activate,
    activateBoard,
    deactivate,
    redraw: drawDetailChart,
    openRadarAsset,
    applyColorScheme,
  };
})();
