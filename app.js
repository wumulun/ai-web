/* ==========================================================================
   A股 · 港股核心指数看板 — Real-time Data Engine & Interactive Canvas Charts
   ========================================================================== */

(() => {
  'use strict';

  const INDICES = [
    // A股核心指数 (8)
    {
      id: 'sh000001',
      name: '上证指数',
      code: '000001.SH',
      market: 'CN',
      secid: '1.000001',
      txCode: 'sh000001',
      desc: '上海证券交易所全部上市股票综合基准',
    },
    {
      id: 'sz399001',
      name: '深证成指',
      code: '399001.SZ',
      market: 'CN',
      secid: '0.399001',
      txCode: 'sz399001',
      desc: '深圳证券交易所 500 家核心代表性企业',
    },
    {
      id: 'sz399006',
      name: '创业板指',
      code: '399006.SZ',
      market: 'CN',
      secid: '0.399006',
      txCode: 'sz399006',
      desc: '创业板最具代表性的 100 只成长创新股',
    },
    {
      id: 'sh000300',
      name: '沪深300',
      code: '000300.SH',
      market: 'CN',
      secid: '1.000300',
      txCode: 'sh000300',
      desc: '沪深两市规模最大、流动性最好的 300 只蓝筹股',
    },
    {
      id: 'sh000688',
      name: '科创50',
      code: '000688.SH',
      market: 'CN',
      secid: '1.000688',
      txCode: 'sh000688',
      desc: '科创板硬科技与半导体等龙头 50 强',
    },
    {
      id: 'sh000016',
      name: '上证50',
      code: '000016.SH',
      market: 'CN',
      secid: '1.000016',
      txCode: 'sh000016',
      desc: '上海证券市场超大盘蓝筹权重旗舰',
    },
    {
      id: 'sh000905',
      name: '中证500',
      code: '000905.SH',
      market: 'CN',
      secid: '1.000905',
      txCode: 'sh000905',
      desc: 'A股中盘成长与细分行业龙头风向标',
    },
    {
      id: 'bj899050',
      name: '北证50',
      code: '899050.BJ',
      market: 'CN',
      secid: '0.899050',
      txCode: 'bj899050',
      desc: '北京证券交易所专精特新核心代表指数',
    },
    // 港股核心指数 (4)
    {
      id: 'hkHSI',
      name: '恒生指数',
      code: 'HSI.HK',
      market: 'HK',
      secid: '100.HSI',
      txCode: 'hkHSI',
      desc: '香港股市历史最悠久、最具代表性的大盘基准',
    },
    {
      id: 'hkHSTECH',
      name: '恒生科技',
      code: 'HSTECH.HK',
      market: 'HK',
      secid: '124.HSTECH',
      altSecid: '100.HSTECH',
      txCode: 'hkHSTECH',
      desc: '香港上市的 30 家最大互联网与科技主题龙头',
    },
    {
      id: 'hkHSCEI',
      name: '恒生国企',
      code: 'HSCEI.HK',
      market: 'HK',
      secid: '100.HSCEI',
      txCode: 'hkHSCEI',
      desc: '在港上市中国内地核心企业表现基准（H股）',
    },
    {
      id: 'hkHSCCI',
      name: '恒生红筹',
      code: 'HSCCI.HK',
      market: 'HK',
      secid: '124.HSCCI',
      altSecid: '100.HSCCI',
      txCode: 'hkHSCCI',
      desc: '香港中资红筹龙头股综合走势基准',
    },
  ];

  const INDEX_MAP = Object.fromEntries(INDICES.map((item) => [item.id, item]));
  const SECID_TO_ID = {};
  INDICES.forEach((item) => {
    SECID_TO_ID[item.secid] = item.id;
    if (item.altSecid) SECID_TO_ID[item.altSecid] = item.id;
  });

  // Application State
  const state = {
    quotes: {},          // id -> quote object
    sparklines: {},      // id -> { preClose, points: [{time, price}] }
    chartCache: {},      // `${id}:${tf}` -> { mode, preClose, points, fetchedAt }
    selectedId: 'sh000001',
    timeframe: '1d',     // '1d' | '5d' | 'daily' | 'weekly' | 'monthly'
    marketFilter: 'all', // 'all' | 'CN' | 'HK'
    sortBy: 'default',
    refreshSec: 30,
    countdown: 30,
    sourceLabel: '连接中...',
    lastUpdated: null,
    isLoadingQuotes: false,
    hoverIndex: -1,
    activeChartData: null,
  };

  // DOM References
  const $ = (id) => document.getElementById(id);
  const els = {
    cnSessionPill: $('cn-session-pill'),
    cnSessionText: $('cn-session-text'),
    hkSessionPill: $('hk-session-pill'),
    hkSessionText: $('hk-session-text'),
    sourcePill: $('source-pill'),
    sourceText: $('source-text'),
    refreshInterval: $('refresh-interval'),
    btnRefresh: $('btn-refresh'),
    btnColorMode: $('btn-color-mode'),
    colorModeLabel: $('color-mode-label'),
    btnTheme: $('btn-theme'),
    themeIconSun: $('theme-icon-sun'),
    themeIconMoon: $('theme-icon-moon'),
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
    detailMarketBadge: $('detail-market-badge'),
    detailName: $('detail-name'),
    detailCode: $('detail-code'),
    detailDesc: $('detail-desc'),
    detailPrice: $('detail-price'),
    detailChangeRow: $('detail-change-row'),
    detailChange: $('detail-change'),
    detailPct: $('detail-pct'),
    chartLegend: $('chart-legend'),
    chartStage: $('chart-stage'),
    detailCanvas: $('detail-canvas'),
    chartStatus: $('chart-status'),
    chartTooltip: $('chart-tooltip'),
    mOpen: $('m-open'),
    mPrev: $('m-prev'),
    mHigh: $('m-high'),
    mLow: $('m-low'),
    mAmp: $('m-amp'),
    mTurnover: $('m-turnover'),
    comparisonList: $('comparison-list'),
    cardsGrid: $('cards-grid'),
    sortSelect: $('sort-select'),
  };

  // =========================================================================
  // Utilities: Formatting & JSONP / Script Loader
  // =========================================================================

  let jsonpSeq = 0;

  function loadJsonp(url, cbParam = 'cb', timeoutMs = 6500) {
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

  function parseNum(v) {
    if (v === null || v === undefined || v === '' || v === '-') return null;
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  }

  function fmtPrice(v) {
    if (v === null || v === undefined || !Number.isFinite(v)) return '--';
    return v.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function fmtSigned(v, suffix = '') {
    if (v === null || v === undefined || !Number.isFinite(v)) return '--';
    const sign = v > 0 ? '+' : '';
    return `${sign}${v.toFixed(2)}${suffix}`;
  }

  function fmtTurnover(yuan) {
    if (yuan === null || yuan === undefined || !Number.isFinite(yuan) || yuan <= 0) return '--';
    const yi = yuan / 1e8;
    if (yi >= 10000) return `${(yi / 10000).toFixed(2)} 万亿`;
    if (yi >= 100) return `${yi.toFixed(1)} 亿`;
    if (yi >= 1) return `${yi.toFixed(2)} 亿`;
    return `${(yuan / 1e4).toFixed(0)} 万`;
  }

  function dirClass(pct) {
    if (pct === null || pct === undefined || !Number.isFinite(pct) || pct === 0) return 'is-flat';
    return pct > 0 ? 'is-up' : 'is-down';
  }

  function dirTone(pct) {
    if (pct === null || pct === undefined || !Number.isFinite(pct) || pct === 0) return 'flat';
    return pct > 0 ? 'up' : 'down';
  }

  function getCssVar(name) {
    return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  }

  // =========================================================================
  // Market Session Status (Asia/Shanghai & Asia/Hong_Kong, UTC+8)
  // =========================================================================

  function getBeijingParts() {
    const now = new Date();
    const fmt = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Shanghai',
      weekday: 'short',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    });
    const parts = Object.fromEntries(fmt.formatToParts(now).map((p) => [p.type, p.value]));
    const h = Number(parts.hour) % 24;
    const m = Number(parts.minute);
    const s = Number(parts.second);
    return {
      weekday: parts.weekday,
      mins: h * 60 + m,
      timeStr: `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`,
    };
  }

  function updateSessionPills() {
    const { weekday, mins } = getBeijingParts();
    const isWeekend = weekday === 'Sat' || weekday === 'Sun';

    // A-share: 09:15-09:25 集合竞价, 09:30-11:30 & 13:00-15:00 交易中, 11:30-13:00 午间休市
    let cnText = '已休市';
    let cnCls = '';
    if (isWeekend) {
      cnText = '周末休市';
    } else if (mins >= 555 && mins < 570) {
      cnText = '集合竞价';
      cnCls = 'is-break';
    } else if ((mins >= 570 && mins < 690) || (mins >= 780 && mins < 900)) {
      cnText = '交易中';
      cnCls = 'is-live';
    } else if (mins >= 690 && mins < 780) {
      cnText = '午间休市';
      cnCls = 'is-break';
    }

    // HK: 09:00-09:30 竞价时段, 09:30-12:00 & 13:00-16:00 交易中, 12:00-13:00 午间休市
    let hkText = '已休市';
    let hkCls = '';
    if (isWeekend) {
      hkText = '周末休市';
    } else if (mins >= 540 && mins < 570) {
      hkText = '竞价时段';
      hkCls = 'is-break';
    } else if ((mins >= 570 && mins < 720) || (mins >= 780 && mins < 960)) {
      hkText = '交易中';
      hkCls = 'is-live';
    } else if (mins >= 720 && mins < 780) {
      hkText = '午间休市';
      hkCls = 'is-break';
    }

    els.cnSessionPill.className = `session-pill ${cnCls}`;
    els.cnSessionText.textContent = cnText;
    els.hkSessionPill.className = `session-pill ${hkCls}`;
    els.hkSessionText.textContent = hkText;
  }

  // =========================================================================
  // Data Providers: Eastmoney (Primary) + Tencent Finance (Fallback/Backfill)
  // =========================================================================

  async function fetchEastmoneyQuotes() {
    const secids = INDICES.map((i) => i.secid).join(',');
    const url =
      'https://push2.eastmoney.com/api/qt/ulist.np/get' +
      '?fltt=2&invt=2&ut=bd1d9ddb04089700cf9c27f6f7426281' +
      '&fields=f2,f3,f4,f5,f6,f7,f12,f13,f14,f15,f16,f17,f18,f124' +
      `&secids=${encodeURIComponent(secids)}`;

    const res = await loadJsonp(url, 'cb', 6000);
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

  async function fetchTencentQuotes(targetIndices = INDICES) {
    const codes = targetIndices.map((i) => i.txCode).join(',');
    const url = `https://qt.gtimg.cn/q=${encodeURIComponent(codes)}&_=${Date.now()}`;
    await loadScript(url, 'gbk', 6000);

    const results = {};
    targetIndices.forEach((item) => {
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
      // Tencent f[37] is in 万元 for A-shares; for HK indices it may be 元 or 0
      const rawTurnover = parseNum(f[37]);
      let turnover = null;
      if (rawTurnover !== null && rawTurnover > 0) {
        turnover = item.market === 'CN' ? rawTurnover * 1e4 : rawTurnover;
      }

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

  async function fetchAllQuotes() {
    if (state.isLoadingQuotes) return;
    state.isLoadingQuotes = true;
    els.btnRefresh.classList.add('loading');

    let emData = {};
    let txData = {};
    let usedEm = false;
    let usedTx = false;

    try {
      emData = await fetchEastmoneyQuotes();
      usedEm = Object.keys(emData).length > 0;
    } catch (_) {
      // Fallback to Tencent below
    }

    // Backfill any missing indices (or all if Eastmoney failed) from Tencent
    const missing = INDICES.filter((item) => !emData[item.id]);
    if (missing.length > 0) {
      try {
        txData = await fetchTencentQuotes(missing);
        usedTx = Object.keys(txData).length > 0;
      } catch (_) {
        // Handled below
      }
    }

    const merged = { ...txData, ...emData };
    const loadedCount = Object.keys(merged).length;

    if (loadedCount > 0) {
      state.quotes = { ...state.quotes, ...merged };
      state.lastUpdated = getBeijingParts().timeStr;

      if (usedEm && !usedTx) {
        state.sourceLabel = '东方财富 · 实时';
      } else if (usedEm && usedTx) {
        state.sourceLabel = '东财+腾讯 · 实时';
      } else {
        state.sourceLabel = '腾讯财经 · 实时';
      }

      els.sourcePill.className = 'source-pill is-ok';
      els.sourceText.textContent = state.sourceLabel;
      els.noticeBanner.hidden = true;
    } else {
      els.sourcePill.className = 'source-pill is-warn';
      els.sourceText.textContent = '行情获取受限';
      els.noticeBanner.hidden = false;
      els.noticeText.textContent =
        '未能直连东方财富或腾讯财经行情接口（可能受当前网络/防火墙限制），请点击“刷新”重试。';
    }

    state.isLoadingQuotes = false;
    els.btnRefresh.classList.remove('loading');

    renderOverview();
    renderCards();
    renderComparison();
    renderDetailHeader();
  }

  // =========================================================================
  // Chart Data Loaders (Intraday Trends + K-line)
  // =========================================================================

  async function fetchIntradayTrends(item, ndays = 1) {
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
            const parts = line.split(',');
            return {
              time: parts[0],
              open: parseNum(parts[1]),
              close: parseNum(parts[2]),
              high: parseNum(parts[3]),
              low: parseNum(parts[4]),
              volume: parseNum(parts[5]),
              turnover: parseNum(parts[6]),
              avg: parseNum(parts[7]),
            };
          }).filter((p) => p.close !== null);

          if (points.length > 0) {
            return { mode: 'line', preClose, points, fetchedAt: Date.now() };
          }
        }
      } catch (_) {
        // Try alternate secid if available
      }
    }
    throw new Error('No intraday trend data');
  }

  async function fetchTencentKline(item, period = 'day', count = 68) {
    const varName = `__txKline_${Date.now()}_${++jsonpSeq}`;
    const url =
      `https://web.ifzq.gtimg.cn/appstock/app/fqkline/get` +
      `?_var=${varName}&param=${encodeURIComponent(`${item.txCode},${period},,,${count},`)}&_=${Date.now()}`;

    try {
      await loadScript(url, 'utf-8', 6500);
      const payload = window[varName];
      const stockNode = payload && payload.data && payload.data[item.txCode];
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
            return {
              time: String(row[0] || ''),
              open,
              close,
              high,
              low,
              volume,
              turnover: null,
              pct,
            };
          })
          .filter((p) => p.close !== null && p.open !== null);

        if (points.length > 0) {
          return { mode: 'candle', preClose: null, points, fetchedAt: Date.now() };
        }
      }
    } finally {
      try { delete window[varName]; } catch (_) { window[varName] = undefined; }
    }
    throw new Error('No Tencent kline data');
  }

  async function fetchKline(item, klt = 101, lmt = 70) {
    const secidsToTry = item.altSecid ? [item.secid, item.altSecid] : [item.secid];
    for (const secid of secidsToTry) {
      try {
        const url =
          'https://push2his.eastmoney.com/api/qt/stock/kline/get' +
          '?ut=7eea3edcaed734bea9cbfc24409ed989' +
          '&fields1=f1,f2,f3,f4,f5,f6' +
          '&fields2=f51,f52,f53,f54,f55,f56,f57,f58,f59,f60,f61' +
          `&klt=${klt}&fqt=0&end=20500101&lmt=${lmt}&secid=${encodeURIComponent(secid)}`;

        const res = await loadJsonp(url, 'cb', 6500);
        const d = res && res.data;
        if (d && Array.isArray(d.klines) && d.klines.length > 0) {
          const points = d.klines.map((line) => {
            const parts = line.split(',');
            return {
              time: parts[0],
              open: parseNum(parts[1]),
              close: parseNum(parts[2]),
              high: parseNum(parts[3]),
              low: parseNum(parts[4]),
              volume: parseNum(parts[5]),
              turnover: parseNum(parts[6]),
              amplitude: parseNum(parts[7]),
              pct: parseNum(parts[8]),
              change: parseNum(parts[9]),
            };
          }).filter((p) => p.close !== null && p.open !== null);

          if (points.length > 0) {
            return { mode: 'candle', preClose: null, points, fetchedAt: Date.now() };
          }
        }
      } catch (_) {
        // Try alternate secid or fallback below
      }
    }

    // Automatic fallback to Tencent K-line API
    const txPeriod = klt === 101 ? 'day' : klt === 102 ? 'week' : 'month';
    return fetchTencentKline(item, txPeriod, lmt);
  }

  async function loadDetailChart(force = false) {
    const item = INDEX_MAP[state.selectedId];
    const tf = state.timeframe;
    const cacheKey = `${item.id}:${tf}`;
    const cached = state.chartCache[cacheKey];
    const ttl = tf === '1d' ? 25000 : 120000;

    updateChartLegend(tf);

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
      if (tf === '1d') {
        data = await fetchIntradayTrends(item, 1);
        state.sparklines[item.id] = {
          preClose: data.preClose,
          points: data.points,
        };
        updateCardSparkline(item.id);
      } else if (tf === '5d') {
        data = await fetchIntradayTrends(item, 5);
      } else if (tf === 'daily') {
        data = await fetchKline(item, 101, 68);
      } else if (tf === 'weekly') {
        data = await fetchKline(item, 102, 56);
      } else {
        data = await fetchKline(item, 103, 42);
      }

      state.chartCache[cacheKey] = data;
      // Only draw if user hasn't switched away while fetching
      if (state.selectedId === item.id && state.timeframe === tf) {
        state.activeChartData = data;
        els.chartStatus.classList.add('hidden');
        state.hoverIndex = -1;
        els.chartTooltip.hidden = true;
        drawDetailChart();
      }
    } catch (_) {
      if (state.selectedId === item.id && state.timeframe === tf) {
        state.activeChartData = null;
        els.chartStatus.textContent = '走势数据暂不可用，请稍后重试';
        els.chartStatus.classList.remove('hidden');
        clearCanvas();
      }
    }
  }

  async function loadAllSparklines() {
    // Load in gentle batches of 3 to stay friendly to public APIs
    const batchSize = 3;
    for (let i = 0; i < INDICES.length; i += batchSize) {
      const batch = INDICES.slice(i, i + batchSize);
      await Promise.all(
        batch.map(async (item) => {
          if (state.sparklines[item.id] && state.sparklines[item.id].points.length > 0) return;
          try {
            const data = await fetchIntradayTrends(item, 1);
            state.sparklines[item.id] = {
              preClose: data.preClose,
              points: data.points,
            };
            state.chartCache[`${item.id}:1d`] = data;
            updateCardSparkline(item.id);
          } catch (_) {
            // Leave subtle placeholder if unavailable
          }
        })
      );
    }
  }

  // =========================================================================
  // Rendering: Overview, Comparison, Cards, Detail Header
  // =========================================================================

  function renderOverview() {
    const sh = state.quotes.sh000001;
    const sz = state.quotes.sz399001;

    if (sh && sz && sh.turnover && sz.turnover) {
      const total = sh.turnover + sz.turnover;
      els.statATurnover.textContent = fmtTurnover(total);
      els.statATurnoverSub.textContent = `沪市 ${fmtTurnover(sh.turnover)} · 深市 ${fmtTurnover(sz.turnover)}`;
    } else if (sh && sh.turnover) {
      els.statATurnover.textContent = fmtTurnover(sh.turnover);
      els.statATurnoverSub.textContent = '沪市成交额';
    }

    const loadedQuotes = INDICES.map((i) => ({ item: i, q: state.quotes[i.id] })).filter((x) => x.q);
    if (loadedQuotes.length > 0) {
      let up = 0;
      let flat = 0;
      let down = 0;
      loadedQuotes.forEach(({ q }) => {
        if (q.pct > 0) up++;
        else if (q.pct < 0) down++;
        else flat++;
      });
      const total = loadedQuotes.length;
      els.statUpCount.textContent = `涨 ${up}`;
      els.statFlatCount.textContent = `平 ${flat}`;
      els.statDownCount.textContent = `跌 ${down}`;
      els.breadthSegUp.style.width = `${(up / total) * 100}%`;
      els.breadthSegFlat.style.width = `${(flat / total) * 100}%`;
      els.breadthSegDown.style.width = `${(down / total) * 100}%`;

      const sorted = [...loadedQuotes].sort((a, b) => (b.q.pct ?? 0) - (a.q.pct ?? 0));
      const top = sorted[0];
      const bottom = sorted[sorted.length - 1];

      els.statTopGainer.textContent = top.item.name;
      els.statTopGainer.className = `stat-value tabular ${dirClass(top.q.pct)}`;
      els.statTopGainerSub.textContent = `${fmtPrice(top.q.price)} (${fmtSigned(top.q.pct, '%')})`;

      els.statTopLoser.textContent = bottom.item.name;
      els.statTopLoser.className = `stat-value tabular ${dirClass(bottom.q.pct)}`;
      els.statTopLoserSub.textContent = `${fmtPrice(bottom.q.price)} (${fmtSigned(bottom.q.pct, '%')})`;
    }

    if (state.lastUpdated) {
      els.statUpdatedAt.textContent = state.lastUpdated;
    }
  }

  function renderComparison() {
    const entries = INDICES.map((item) => ({ item, q: state.quotes[item.id] }));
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
      return '<span class="sparkline-placeholder">分时加载中</span>';
    }

    const pts = sp.points;
    const pre = sp.preClose ?? (q ? q.prevClose : null) ?? pts[0].close;
    const values = pts.map((p) => p.close);
    let min = Math.min(...values, pre);
    let max = Math.max(...values, pre);
    if (max === min) {
      max += 1;
      min -= 1;
    }

    const W = 220;
    const H = 44;
    const padY = 4;
    const usableH = H - padY * 2;
    const mapY = (v) => padY + (1 - (v - min) / (max - min)) * usableH;

    // Sample down to ~80 points for lightweight SVG
    const step = Math.max(1, Math.floor(pts.length / 80));
    const coords = [];
    for (let i = 0; i < pts.length; i += step) {
      const x = (i / (pts.length - 1)) * W;
      coords.push([x, mapY(pts[i].close)]);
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
    const el = els.cardsGrid.querySelector(`.index-card[data-id="${id}"] .card-sparkline`);
    if (el) {
      el.innerHTML = buildSparklineSvg(id);
    }
  }

  function renderCards() {
    let list = INDICES.filter((item) => state.marketFilter === 'all' || item.market === state.marketFilter);

    if (state.sortBy !== 'default') {
      list = [...list].sort((a, b) => {
        const qa = state.quotes[a.id];
        const qb = state.quotes[b.id];
        if (state.sortBy === 'pct-desc') return (qb?.pct ?? -999) - (qa?.pct ?? -999);
        if (state.sortBy === 'pct-asc') return (qa?.pct ?? 999) - (qb?.pct ?? 999);
        if (state.sortBy === 'turnover-desc') return (qb?.turnover ?? -1) - (qa?.turnover ?? -1);
        return 0;
      });
    }

    els.cardsGrid.innerHTML = list
      .map((item) => {
        const q = state.quotes[item.id];
        const cls = dirClass(q?.pct);
        const tone = dirTone(q?.pct);
        const selected = item.id === state.selectedId ? 'selected' : '';
        const badgeCls = item.market === 'CN' ? 'cn' : 'hk';
        const badgeLabel = item.market === 'CN' ? 'A股' : '港股';

        let rangePos = 50;
        if (q && q.high !== null && q.low !== null && q.high > q.low && q.price !== null) {
          rangePos = Math.max(0, Math.min(100, ((q.price - q.low) / (q.high - q.low)) * 100));
        }

        return `
          <article class="index-card ${tone} ${selected}" data-id="${item.id}" role="button" tabindex="0">
            <div class="card-top">
              <div>
                <div class="card-name">${item.name}</div>
                <div class="card-code">${item.code}</div>
              </div>
              <span class="market-badge ${badgeCls}">${badgeLabel}</span>
            </div>

            <div class="card-price-row tabular">
              <div class="card-price ${cls}">${fmtPrice(q?.price)}</div>
              <div class="card-change-stack">
                <span class="card-pct ${cls}">${fmtSigned(q?.pct, '%')}</span>
                <span class="card-diff ${cls}">${fmtSigned(q?.change)}</span>
              </div>
            </div>

            <div class="card-sparkline">${buildSparklineSvg(item.id)}</div>

            <div class="range-block tabular">
              <div class="range-labels">
                <span>低 ${fmtPrice(q?.low)}</span>
                <span>高 ${fmtPrice(q?.high)}</span>
              </div>
              <div class="range-track">
                <div class="range-fill" style="width:${rangePos.toFixed(1)}%"></div>
                <div class="range-dot" style="left:${rangePos.toFixed(1)}%"></div>
              </div>
            </div>

            <div class="card-footer tabular">
              <span>成交额 ${fmtTurnover(q?.turnover)}</span>
              <span>振幅 ${q && q.amplitude !== null ? q.amplitude.toFixed(2) + '%' : '--'}</span>
            </div>
          </article>
        `;
      })
      .join('');
  }

  function renderDetailHeader() {
    const item = INDEX_MAP[state.selectedId];
    const q = state.quotes[item.id];
    const cls = dirClass(q?.pct);

    els.detailMarketBadge.textContent = item.market === 'CN' ? 'A股' : '港股';
    els.detailMarketBadge.className = `market-badge ${item.market === 'CN' ? 'cn' : 'hk'}`;
    els.detailName.textContent = item.name;
    els.detailCode.textContent = item.code;
    els.detailDesc.textContent = item.desc;

    els.detailPrice.textContent = fmtPrice(q?.price);
    els.detailPrice.className = `detail-price tabular ${cls}`;
    els.detailChange.textContent = fmtSigned(q?.change);
    els.detailChange.className = cls;
    els.detailPct.textContent = fmtSigned(q?.pct, '%');
    els.detailPct.className = `change-pill ${cls}`;

    els.mOpen.textContent = fmtPrice(q?.open);
    els.mPrev.textContent = fmtPrice(q?.prevClose);
    els.mHigh.textContent = fmtPrice(q?.high);
    els.mLow.textContent = fmtPrice(q?.low);
    els.mAmp.textContent = q && q.amplitude !== null ? `${q.amplitude.toFixed(2)}%` : '--';
    els.mTurnover.textContent = fmtTurnover(q?.turnover);
  }

  function updateChartLegend(tf) {
    if (tf === '1d' || tf === '5d') {
      els.chartLegend.innerHTML = `
        <span class="legend-item"><i class="swatch line"></i>分时价</span>
        <span class="legend-item"><i class="swatch avg"></i>均价</span>
        <span class="legend-item"><i class="swatch ref"></i>昨收参考</span>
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
  // High-DPI Interactive Canvas Chart Renderer (Intraday + Candlestick)
  // =========================================================================

  let chartGeom = null;

  function clearCanvas() {
    const canvas = els.detailCanvas;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  }

  function drawDetailChart() {
    const data = state.activeChartData;
    if (!data || !data.points || data.points.length === 0) return;

    const canvas = els.detailCanvas;
    const rect = els.chartStage.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const W = Math.max(200, Math.floor(rect.width));
    const H = Math.max(180, Math.floor(rect.height));

    canvas.width = W * dpr;
    canvas.height = H * dpr;
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);

    const pad = { top: 18, right: 64, bottom: 26, left: 14 };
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

    // Compute min/max for price scale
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
      pts.forEach((p) => {
        if (p.low < minP) minP = p.low;
        if (p.high > maxP) maxP = p.high;
      });
    }

    const span = maxP - minP || 1;
    minP -= span * 0.06;
    maxP += span * 0.06;

    const mapY = (v) => priceTop + (1 - (v - minP) / (maxP - minP)) * priceH;
    const mapX = (i) => {
      if (n <= 1) return pad.left + plotW / 2;
      if (data.mode === 'candle') {
        const step = plotW / n;
        return pad.left + step * (i + 0.5);
      }
      return pad.left + (i / (n - 1)) * plotW;
    };

    chartGeom = { pad, plotW, priceTop, priceH, volTop, volH, n, mapX, mapY };

    // Horizontal grid lines & right Y-axis labels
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
      ctx.fillText(val.toFixed(val >= 1000 ? 0 : 2), W - pad.right + 7, y);
    }

    // X-axis time labels (5 evenly spaced)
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
    const maxVol = Math.max(1, ...pts.map((p) => p.volume || 0));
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
      // Previous close reference line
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

      // Area fill under price line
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

      // Main price line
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

      // Average price line (if available)
      const hasAvg = pts.some((p) => p.avg && p.avg > 0);
      if (hasAvg) {
        ctx.beginPath();
        let started = false;
        pts.forEach((p, i) => {
          if (!p.avg || p.avg <= 0) return;
          const x = mapX(i);
          const y = mapY(p.avg);
          if (!started) {
            ctx.moveTo(x, y);
            started = true;
          } else {
            ctx.lineTo(x, y);
          }
        });
        ctx.strokeStyle = avgColor;
        ctx.lineWidth = 1.3;
        ctx.globalAlpha = 0.85;
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
    } else {
      // Candlestick chart
      const candleW = Math.max(2.5, Math.min(11, (plotW / n) * 0.68));
      pts.forEach((p, i) => {
        const x = mapX(i);
        const openY = mapY(p.open);
        const closeY = mapY(p.close);
        const highY = mapY(p.high);
        const lowY = mapY(p.low);
        const col = p.close >= p.open ? upColor : downColor;

        ctx.strokeStyle = col;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(x, highY);
        ctx.lineTo(x, lowY);
        ctx.stroke();

        const bodyTop = Math.min(openY, closeY);
        const bodyH = Math.max(1.5, Math.abs(closeY - openY));
        ctx.fillStyle = col;
        ctx.fillRect(x - candleW / 2, bodyTop, candleW, bodyH);
      });

      // MA5 line
      ctx.beginPath();
      let started = false;
      for (let i = 4; i < n; i++) {
        let sum = 0;
        for (let k = i - 4; k <= i; k++) sum += pts[k].close;
        const ma = sum / 5;
        const x = mapX(i);
        const y = mapY(ma);
        if (!started) {
          ctx.moveTo(x, y);
          started = true;
        } else {
          ctx.lineTo(x, y);
        }
      }
      ctx.strokeStyle = avgColor;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    // Crosshair if hovering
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
          <span>点位</span><span>${fmtPrice(p.close)}</span>
          <span>较昨收</span><span class="${dirClass(pct)}">${fmtSigned(pct, '%')}</span>
          ${p.avg ? `<span>均价</span><span>${fmtPrice(p.avg)}</span>` : ''}
          ${p.turnover ? `<span>成交额</span><span>${fmtTurnover(p.turnover)}</span>` : ''}
        </div>
      `;
    } else {
      els.chartTooltip.innerHTML = `
        <div class="tooltip-title">${p.time}</div>
        <div class="tooltip-grid">
          <span>开盘</span><span>${fmtPrice(p.open)}</span>
          <span>收盘</span><span>${fmtPrice(p.close)}</span>
          <span>最高</span><span>${fmtPrice(p.high)}</span>
          <span>最低</span><span>${fmtPrice(p.low)}</span>
          <span>涨跌幅</span><span class="${dirClass(pct)}">${fmtSigned(pct, '%')}</span>
          <span>成交额</span><span>${fmtTurnover(p.turnover)}</span>
        </div>
      `;
    }

    els.chartTooltip.hidden = false;
    // Flip tooltip to right side if pointer is near left edge
    if (x < rect.width * 0.45) {
      els.chartTooltip.style.left = 'auto';
      els.chartTooltip.style.right = '74px';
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
  // Interactions & Preferences
  // =========================================================================

  function selectIndex(id) {
    if (!INDEX_MAP[id]) return;
    state.selectedId = id;
    renderDetailHeader();
    renderCards();
    renderComparison();
    loadDetailChart(false);
  }

  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    els.themeIconSun.style.display = theme === 'dark' ? 'block' : 'none';
    els.themeIconMoon.style.display = theme === 'light' ? 'block' : 'none';
    localStorage.setItem('mkt_theme', theme);
    drawDetailChart();
  }

  function applyColorScheme(scheme) {
    document.documentElement.setAttribute('data-color-scheme', scheme);
    els.colorModeLabel.textContent = scheme === 'cn' ? '红涨绿跌' : '绿涨红跌';
    localStorage.setItem('mkt_color_scheme', scheme);
    drawDetailChart();
  }

  function initPreferences() {
    const savedTheme = localStorage.getItem('mkt_theme') || 'dark';
    const savedScheme = localStorage.getItem('mkt_color_scheme') || 'cn';
    applyTheme(savedTheme);
    applyColorScheme(savedScheme);
  }

  function bindEvents() {
    // Cards click
    els.cardsGrid.addEventListener('click', (e) => {
      const card = e.target.closest('.index-card');
      if (card) selectIndex(card.dataset.id);
    });

    // Comparison row click
    els.comparisonList.addEventListener('click', (e) => {
      const row = e.target.closest('.comp-row');
      if (row) selectIndex(row.dataset.id);
    });

    // Market filter tabs
    document.querySelectorAll('.filter-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.filter-btn').forEach((b) => {
          b.classList.remove('active');
          b.setAttribute('aria-selected', 'false');
        });
        btn.classList.add('active');
        btn.setAttribute('aria-selected', 'true');
        state.marketFilter = btn.dataset.market;
        renderCards();
      });
    });

    // Sort selector
    els.sortSelect.addEventListener('change', (e) => {
      state.sortBy = e.target.value;
      renderCards();
    });

    // Timeframe tabs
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

    // Manual refresh
    els.btnRefresh.addEventListener('click', () => {
      state.countdown = state.refreshSec;
      fetchAllQuotes();
      loadDetailChart(true);
    });

    // Refresh interval selector
    els.refreshInterval.addEventListener('change', (e) => {
      state.refreshSec = Number(e.target.value);
      state.countdown = state.refreshSec;
      els.statCountdown.textContent = state.refreshSec > 0 ? `${state.countdown}s 后自动刷新` : '自动刷新已暂停';
    });

    // Color scheme toggle
    els.btnColorMode.addEventListener('click', () => {
      const cur = document.documentElement.getAttribute('data-color-scheme');
      applyColorScheme(cur === 'cn' ? 'intl' : 'cn');
    });

    // Theme toggle
    els.btnTheme.addEventListener('click', () => {
      const cur = document.documentElement.getAttribute('data-theme');
      applyTheme(cur === 'dark' ? 'light' : 'dark');
    });

    // Chart hover / touch
    els.chartStage.addEventListener('mousemove', (e) => handleChartPointer(e.clientX));
    els.chartStage.addEventListener('mouseleave', hideChartHover);
    els.chartStage.addEventListener('touchmove', (e) => {
      if (e.touches && e.touches[0]) handleChartPointer(e.touches[0].clientX);
    }, { passive: true });
    els.chartStage.addEventListener('touchend', hideChartHover);

    // Resize redraw
    let resizeTimer = null;
    window.addEventListener('resize', () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(drawDetailChart, 80);
    });
  }

  // =========================================================================
  // Bootstrap & Auto-Refresh Loop
  // =========================================================================

  function startTimers() {
    updateSessionPills();
    setInterval(() => {
      updateSessionPills();
      if (state.refreshSec <= 0) {
        els.statCountdown.textContent = '自动刷新已暂停';
        return;
      }
      state.countdown -= 1;
      if (state.countdown <= 0) {
        state.countdown = state.refreshSec;
        fetchAllQuotes();
        if (state.timeframe === '1d') {
          loadDetailChart(true);
        }
      }
      els.statCountdown.textContent = `${state.countdown}s 后自动刷新`;
    }, 1000);
  }

  async function init() {
    initPreferences();
    bindEvents();
    renderCards();
    renderComparison();
    renderDetailHeader();
    startTimers();

    await fetchAllQuotes();
    await loadDetailChart(true);
    loadAllSparklines();
  }

  init();
})();
