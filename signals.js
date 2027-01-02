/* ==========================================================================
   AI Assistant — Investment Signal Radar (投资信号雷达 · BOLL(20, 2))
   Permission Model A:
     - Built-in 31 radar signals load without login via HK Caddy proxy.
     - Custom watchlist add/delete syncs to Cloudflare D1 once unlocked in "记录".
   ========================================================================== */

(() => {
  'use strict';

  const STORAGE_API_URL = 'aiweb_vault_api_url_v1';
  const STORAGE_TOKEN_LOCAL = 'aiweb_vault_token_local_v1';
  const STORAGE_TOKEN_SESSION = 'aiweb_vault_token_session_v1';
  const STORAGE_PINS_LOCAL = 'aiweb_radar_pins_v1';
  const STORAGE_FOCUS_OPEN = 'aiweb_radar_focus_open_v1';
  const DEFAULT_API_URL = 'https://43.134.213.133';
  const MAX_PINS = 8;

  const HORIZON_CLS = {
    long: 'hz-long',
    mid: 'hz-mid',
    bond: 'hz-bond',
    tail: 'hz-tail',
  };

  const SIGNAL_TYPE_CLS = {
    opportunity: 'sig-opp',
    left_watch: 'sig-left',
    risk: 'sig-risk',
    risk_high: 'sig-risk-high',
    neutral: 'sig-neutral',
    error: 'sig-neutral',
  };

  const SIGNAL_SORT_ORDER = {
    risk_high: 0,
    opportunity: 1,
    left_watch: 2,
    risk: 3,
    neutral: 4,
    error: 5,
  };

  const CODE_NAME_MAP = {
    '513500': '标普500ETF', '513100': '纳指ETF', '513130': '恒生科技ETF',
    '513690': '港股红利ETF', '159892': '恒生医药ETF', '510300': '沪深300ETF',
    '510310': '沪深300ETF', '510050': '上证50ETF', '510500': '中证500ETF',
    '512100': '中证1000ETF', '159915': '创业板ETF', '588000': '科创50ETF',
    '515100': '红利低波100ETF', '512480': '半导体ETF', '159819': '人工智能ETF',
    '562500': '机器人ETF', '516160': '新能源ETF', '515880': '通信算力ETF',
    '512660': '军工ETF', '512170': '医疗ETF', '159928': '消费ETF',
    '512800': '银行ETF', '512880': '证券ETF', '512400': '有色金属ETF',
    '515220': '煤炭能源ETF', '511090': '30年国债ETF', '511260': '10年国债ETF',
    '511360': '短融ETF', '518880': '黄金ETF', 'HSI': '恒生指数',
    'SPX': '标普500', 'NDX': '纳斯达克100', 'DJIA': '道琼斯', 'SOX': '费城半导体', 'N225': '日经225',
  };

  function humanizeCodes(text) {
    const s = String(text || '');
    if (!s) return '';
    return s.replace(/\b(\d{6}|HSI|SPX|NDX|DJIA|SOX|N225)\b/g, (m) => CODE_NAME_MAP[m] || m);
  }

  function loadLocalPins() {
    try {
      const raw = JSON.parse(localStorage.getItem(STORAGE_PINS_LOCAL) || '[]');
      return Array.isArray(raw) ? raw.slice(0, MAX_PINS) : [];
    } catch (_) {
      return [];
    }
  }

  function saveLocalPins(pins) {
    try { localStorage.setItem(STORAGE_PINS_LOCAL, JSON.stringify((pins || []).slice(0, MAX_PINS))); } catch (_) {}
  }

  const state = {
    initialized: false,
    mode: 'radar', // 'radar' (default) | 'board'
    loadedPublic: false,
    loadedCustom: false,
    isLoading: false,
    isRefreshing: false,
    customDrawerOpen: false,
    focusOpen: localStorage.getItem(STORAGE_FOCUS_OPEN) !== '0',
    apiUrl: DEFAULT_API_URL,
    token: '',
    publicSignals: [],
    customSignals: [],
    customWatchlist: [],
    pinnedAssets: loadLocalPins(), // [{ asset_id, pullback_pct }]
    groups: [],
    macro: null,
    etfPulse: null,
    todayFocus: null,
    strategy: null,
    lastRefreshedAt: '',
    typeFilter: 'all', // all | opportunity | left_watch | risk | neutral
    groupFilter: 'all',
    // Standalone BOLL K-Line modal state
    rkAsset: null,
    rkTf: 'daily',
    rkShowBoll: true,
    rkBars: [],
    rkBoll: null,
    rkHoverIdx: -1,
    rkGeom: null,
    rkHistoryPushed: false,
    rkReqSeq: 0,
    pinHistoryPushed: false,
    rulesHistoryPushed: false,
  };

  const $ = (id) => document.getElementById(id);
  const els = {};

  function cacheEls() {
    const ids = [
      'markets-mode-board', 'markets-mode-radar', 'markets-board-view', 'markets-radar-view',
      'radar-active-count', 'radar-quick-meta',
      'radar-focus-toggle', 'radar-focus-body', 'radar-focus-headline', 'radar-focus-updated',
      'radar-focus-attitude', 'radar-focus-actions', 'radar-focus-gaps',
      'radar-gate-pill', 'radar-gate-summary', 'radar-macro-fold-sum',
      'radar-vix-chip', 'radar-hs300-chip', 'radar-spx-chip', 'radar-updated-chip',
      'radar-pinned-count', 'radar-pinned-fold-sum', 'radar-pinned-grid', 'btn-radar-manage-pins',
      'radar-pulse-badge', 'radar-pulse-summary', 'radar-pulse-date', 'radar-pulse-grid',
      'radar-signals-fold-sum',
      'radar-ai-brief-card', 'radar-ai-brief-meta', 'btn-radar-ai-brief', 'btn-radar-ai-brief-force', 'radar-ai-brief-content',
      'btn-radar-rules', 'btn-radar-custom', 'radar-custom-count', 'btn-radar-refresh',
      'radar-toast', 'radar-custom-drawer', 'radar-custom-hint', 'btn-radar-goto-vault',
      'radar-custom-form', 'radar-cw-code', 'radar-cw-name', 'radar-cw-market', 'radar-cw-horizon', 'radar-cw-submit',
      'radar-custom-list',
      'radar-type-tabs', 'radar-group-chips', 'radar-cards-list',
      'cnt-st-all', 'cnt-st-opportunity', 'cnt-st-left_watch', 'cnt-st-risk', 'cnt-st-neutral',
      'radar-rules-modal', 'radar-rules-backdrop', 'radar-rules-close', 'radar-rules-subtitle', 'radar-rules-body',
      // Standalone BOLL K-Line modal
      'radar-kline-modal', 'rk-backdrop', 'rk-close', 'rk-title', 'rk-code', 'rk-subtitle',
      'rk-tf-daily', 'rk-tf-weekly', 'rk-boll-toggle',
      'rk-m-pctb', 'rk-m-bw', 'rk-m-bands', 'rk-m-vol',
      'rk-stage', 'radar-kline-canvas', 'rk-status', 'rk-tooltip',
      // Pin manager modal
      'radar-pin-modal', 'rpin-backdrop', 'rpin-close', 'rpin-list', 'rpin-selected-hint', 'rpin-save-btn',
    ];
    ids.forEach((id) => {
      const key = id.replace(/[-_]([a-z])/g, (_, c) => c.toUpperCase());
      els[key] = $(id);
    });
  }

  function escapeHtml(s) {
    return String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function resolveApiUrl() {
    if (window.AiCore?.resolveApiUrl) return window.AiCore.resolveApiUrl();
    try {
      const route = localStorage.getItem('aiweb_api_route_v1');
      if (route === 'cf') return 'https://ai-web-vault-api.429055295.workers.dev';
      const saved = (localStorage.getItem(STORAGE_API_URL) || '').trim().replace(/\/+$/, '');
      return saved || DEFAULT_API_URL;
    } catch (_) {
      return DEFAULT_API_URL;
    }
  }

  function readToken() {
    const raw = sessionStorage.getItem(STORAGE_TOKEN_SESSION) || localStorage.getItem(STORAGE_TOKEN_LOCAL);
    if (!raw) return '';
    try {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.token && (!parsed.expiresAt || Date.now() < parsed.expiresAt)) {
        return parsed.token;
      }
    } catch (_) {}
    return '';
  }

  function showToast(msg, isError = false) {
    if (!els.radarToast) return;
    els.radarToast.textContent = msg;
    els.radarToast.classList.toggle('is-error', isError);
    els.radarToast.hidden = false;
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => {
      if (els.radarToast) els.radarToast.hidden = true;
    }, 3600);
  }

  async function apiFetch(path, options = {}) {
    state.apiUrl = resolveApiUrl();
    const url = `${state.apiUrl}${path}`;
    const headers = {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...(options.auth && state.token ? { Authorization: `Bearer ${state.token}` } : {}),
      ...(options.headers || {}),
    };
    const res = await fetch(url, { ...options, headers });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data.error || `HTTP ${res.status}`);
      err.status = res.status;
      throw err;
    }
    return data;
  }

  function fmtBeijingTime(iso) {
    if (!iso) return '--';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '--';
    const bj = new Date(d.getTime() + 8 * 3600 * 1000);
    const mo = String(bj.getUTCMonth() + 1).padStart(2, '0');
    const da = String(bj.getUTCDate()).padStart(2, '0');
    const hh = String(bj.getUTCHours()).padStart(2, '0');
    const mm = String(bj.getUTCMinutes()).padStart(2, '0');
    return `${mo}-${da} ${hh}:${mm}`;
  }

  function fmtPrice(v) {
    if (v === null || v === undefined || !Number.isFinite(Number(v))) return '--';
    const n = Number(v);
    return n >= 100 ? n.toFixed(2) : n.toFixed(3);
  }

  function fmtPctBText(v) {
    if (v === null || v === undefined || !Number.isFinite(Number(v))) return '--';
    return `${(Number(v) * 100).toFixed(1)}%`;
  }

  function pctBMeterHtml(label, pctB, statusTag, extraText) {
    const hasVal = pctB !== null && pctB !== undefined && Number.isFinite(Number(pctB));
    const pctNum = hasVal ? Number(pctB) * 100 : 50;
    const clamped = Math.max(0, Math.min(100, pctNum));
    const zoneCls = !hasVal
      ? 'pb-none'
      : pctNum <= 0
      ? 'pb-below'
      : pctNum >= 100
      ? 'pb-above'
      : pctNum <= 25
      ? 'pb-low'
      : pctNum >= 80
      ? 'pb-high'
      : 'pb-mid';
    return `
      <div class="radar-meter">
        <div class="radar-meter-head tabular">
          <span class="radar-meter-lbl">${escapeHtml(label)}${statusTag ? ` <em>${escapeHtml(statusTag)}</em>` : ''}</span>
          <span class="radar-meter-val ${zoneCls}">${hasVal ? `${pctNum.toFixed(1)}%` : '--'}${extraText ? ` · ${escapeHtml(extraText)}` : ''}</span>
        </div>
        <div class="radar-meter-track" aria-hidden="true">
          <div class="radar-meter-midline"></div>
          ${hasVal ? `<div class="radar-meter-dot ${zoneCls}" style="left:${clamped.toFixed(1)}%"></div>` : ''}
        </div>
      </div>
    `;
  }

  function getAllSignals() {
    return [...state.publicSignals, ...state.customSignals];
  }

  function matchesTypeFilter(sig, filter) {
    if (filter === 'all') return true;
    if (filter === 'risk') return sig.signal_type === 'risk' || sig.signal_type === 'risk_high';
    return sig.signal_type === filter;
  }

  function setMode(mode) {
    state.mode = mode === 'radar' ? 'radar' : 'board';
    const isRadar = state.mode === 'radar';
    if (els.marketsModeBoard) {
      els.marketsModeBoard.classList.toggle('active', !isRadar);
      els.marketsModeBoard.setAttribute('aria-selected', String(!isRadar));
    }
    if (els.marketsModeRadar) {
      els.marketsModeRadar.classList.toggle('active', isRadar);
      els.marketsModeRadar.setAttribute('aria-selected', String(isRadar));
    }
    if (els.marketsBoardView) els.marketsBoardView.hidden = isRadar;
    if (els.marketsRadarView) els.marketsRadarView.hidden = !isRadar;
    if (els.radarQuickMeta) els.radarQuickMeta.hidden = !isRadar;

    if (isRadar) {
      if (!state.loadedPublic) loadPublicSignals();
      else renderAll();
      if (state.token && !state.loadedCustom) loadCustomWatchlist();
    } else if (window.MarketApp) {
      if (typeof window.MarketApp.activateBoard === 'function') window.MarketApp.activateBoard();
      else if (typeof window.MarketApp.redraw === 'function') requestAnimationFrame(() => window.MarketApp.redraw());
    }
  }

  function renderTodayFocus() {
    const tf = state.todayFocus;
    if (els.radarFocusBody) els.radarFocusBody.hidden = !state.focusOpen;
    if (els.radarFocusToggle) els.radarFocusToggle.setAttribute('aria-expanded', String(state.focusOpen));
    if (els.radarFocusHeadline) {
      els.radarFocusHeadline.textContent = humanizeCodes(tf?.headline || '风险门检测中');
    }
    if (els.radarFocusUpdated) {
      const stamp = state.lastRefreshedAt || tf?.updatedAt;
      const updated = window.AiCore?.formatUpdateTime?.(stamp);
      els.radarFocusUpdated.textContent = updated ? `更新于 ${updated}` : '更新时间待定';
      if (updated) els.radarFocusUpdated.dateTime = stamp;
      else els.radarFocusUpdated.removeAttribute('datetime');
    }
    if (els.radarFocusAttitude) {
      els.radarFocusAttitude.textContent = humanizeCodes(tf?.attitude || (tf?.bullets?.[0]?.text || '加载信号后自动生成 30 秒极简定性。'));
    }
    if (els.radarFocusActions) {
      const actions = Array.isArray(tf?.actions) && tf.actions.length > 0
        ? tf.actions
        : (Array.isArray(tf?.bullets) ? tf.bullets.map((b) => ({ tier: b.kind === 'opp' ? 'focus' : b.kind === 'risk' ? 'hold' : 'watch', label: b.kind === 'opp' ? '重点关注' : b.kind === 'risk' ? '暂不行动' : '可以观察', text: b.text })) : []);
      if (actions.length === 0) {
        els.radarFocusActions.innerHTML = '<li><span class="rf-tier t-watch">可以观察</span><span>暂无重点异动，维持常规观察</span></li>';
      } else {
        els.radarFocusActions.innerHTML = actions
          .slice(0, 5)
          .map((a) => `<li><span class="rf-tier t-${escapeHtml(a.tier || 'watch')}">${escapeHtml(a.label || '观察')}</span><span>${escapeHtml(humanizeCodes(a.text))}</span></li>`)
          .join('');
      }
    }
    if (els.radarFocusGaps) {
      els.radarFocusGaps.textContent = humanizeCodes(tf?.gateGaps || 'PE/PB 估值分位暂缺公开直连，需人工核验。');
    }
  }

  function renderPinnedSection() {
    if (!els.radarPinnedGrid) return;
    const all = getAllSignals();
    const sigMap = new Map(all.map((s) => [s.asset_id, s]));
    const activePins = state.pinnedAssets.filter((p) => p && p.asset_id);
    if (els.radarPinnedCount) els.radarPinnedCount.textContent = `${activePins.length}/${MAX_PINS}`;
    if (els.radarPinnedFoldSum) {
      const triggeredCount = activePins.reduce((acc, pin) => {
        const sig = sigMap.get(pin.asset_id);
        const dd = sig && sig.drawdown_20d_pct !== null && Number.isFinite(Number(sig.drawdown_20d_pct)) ? Number(sig.drawdown_20d_pct) : null;
        const thr = Number(pin.pullback_pct) > 0 ? Number(pin.pullback_pct) : 0;
        return acc + (thr > 0 && dd !== null && dd <= -thr ? 1 : 0);
      }, 0);
      els.radarPinnedFoldSum.textContent = triggeredCount > 0 ? `${triggeredCount} 只触发回调观察` : activePins.length > 0 ? '暂无触发回调' : '';
    }
    if (activePins.length === 0) {
      els.radarPinnedGrid.innerHTML = '<div class="radar-pinned-empty">点击右上角「管理置顶」勾选最多 8 只核心标的，可设回调观察阈值。</div>';
      return;
    }
    els.radarPinnedGrid.innerHTML = activePins
      .map((pin) => {
        const sig = sigMap.get(pin.asset_id);
        if (!sig) return '';
        const dd = sig.drawdown_20d_pct !== null && sig.drawdown_20d_pct !== undefined && Number.isFinite(Number(sig.drawdown_20d_pct))
          ? Number(sig.drawdown_20d_pct)
          : null;
        const thr = Number(pin.pullback_pct) > 0 ? Number(pin.pullback_pct) : 0;
        const triggered = thr > 0 && dd !== null && dd <= -thr;
        const chg = Number(sig.change_pct);
        const chgCls = !Number.isFinite(chg) || chg === 0 ? 'is-flat' : chg > 0 ? 'is-up' : 'is-down';
        return `
          <button type="button" class="radar-pin-tile ${triggered ? 'is-triggered' : ''}" data-open-kline="${escapeHtml(sig.asset_id)}">
            <div class="rpt-top">
              <strong>${escapeHtml(sig.name)}</strong>
              <span class="rpt-chg tabular ${chgCls}">${Number.isFinite(chg) ? `${chg > 0 ? '+' : ''}${chg.toFixed(2)}%` : '--'}</span>
            </div>
            <div class="rpt-mid tabular">
              <span>${fmtPrice(sig.close_price)}</span>
              <span>%B ${fmtPctBText(sig.daily_pct_b)}</span>
            </div>
            <div class="rpt-bot tabular">
              <span>20日回撤 ${dd !== null ? `${dd.toFixed(1)}%` : '--'}</span>
              ${triggered ? `<span class="rpt-alert-badge">触发回调观察(-${thr}%)</span>` : thr > 0 ? `<span class="rpt-thr">阈值 -${thr}%</span>` : ''}
            </div>
          </button>
        `;
      })
      .join('') || '<div class="radar-pinned-empty">正在等待信号数据加载...</div>';
  }

  function renderEtfPulse() {
    const ep = state.etfPulse;
    if (!els.radarPulseGrid) return;
    if (!ep || !Array.isArray(ep.items) || ep.items.length === 0) {
      if (els.radarPulseBadge) {
        els.radarPulseBadge.textContent = '待更新';
        els.radarPulseBadge.className = 'radar-pulse-badge is-unknown';
      }
      if (els.radarPulseSummary) els.radarPulseSummary.textContent = ep?.pulse_summary || '份额数据暂未更新';
      if (els.radarPulseDate) els.radarPulseDate.textContent = '--';
      els.radarPulseGrid.innerHTML = '';
      return;
    }
    const statusCls = ep.pulse_status === 'inflow' ? 'is-inflow' : ep.pulse_status === 'outflow' ? 'is-outflow' : 'is-neutral';
    const badgeText = ep.pulse_status === 'inflow' ? '显著净申购' : ep.pulse_status === 'outflow' ? '显著净赎回' : '资金平稳';
    if (els.radarPulseBadge) {
      els.radarPulseBadge.textContent = badgeText;
      els.radarPulseBadge.className = `radar-pulse-badge ${statusCls}`;
    }
    if (els.radarPulseSummary) {
      const s1 = ep.total_1d_yi !== null && Number.isFinite(Number(ep.total_1d_yi))
        ? `1日 ${Number(ep.total_1d_yi) >= 0 ? '+' : ''}${Number(ep.total_1d_yi).toFixed(1)}亿`
        : '1日 --';
      const s5 = ep.total_5d_yi !== null && Number.isFinite(Number(ep.total_5d_yi))
        ? ` · 5日 ${Number(ep.total_5d_yi) >= 0 ? '+' : ''}${Number(ep.total_5d_yi).toFixed(1)}亿`
        : '';
      els.radarPulseSummary.textContent = `${s1}${s5}`;
    }
    if (els.radarPulseDate) els.radarPulseDate.textContent = ep.trade_date || '--';

    els.radarPulseGrid.innerHTML = ep.items
      .map((it) => {
        const f1 = it.flow_1d_yi;
        const f5 = it.flow_5d_yi;
        const f1Txt = f1 !== null && Number.isFinite(Number(f1)) ? `${Number(f1) >= 0 ? '+' : ''}${Number(f1).toFixed(1)}亿` : '--';
        const f5Txt = f5 !== null && Number.isFinite(Number(f5)) ? `${Number(f5) >= 0 ? '+' : ''}${Number(f5).toFixed(1)}亿` : '--';
        const f1Cls = f1 === null ? '' : Number(f1) > 0 ? 'is-up' : Number(f1) < 0 ? 'is-down' : '';
        const tagCls = it.pulse_tag === '显著净申购' ? 'is-inflow' : it.pulse_tag === '显著净赎回' ? 'is-outflow' : '';
        return `
          <div class="radar-pulse-item tabular">
            <div class="rpi-top">
              <strong>${escapeHtml(it.index || CODE_NAME_MAP[it.code] || it.code)}</strong>
              <span class="rpi-tag ${tagCls}">${escapeHtml(it.pulse_tag || '平稳')}</span>
            </div>
            <div class="rpi-sub">${escapeHtml(it.code)} · ${it.shares_yi !== null ? `${Number(it.shares_yi).toFixed(0)}亿份` : '--'}</div>
            <div class="rpi-flow"><span class="${f1Cls}">1日 ${f1Txt}</span><span>5日 ${f5Txt}</span></div>
          </div>
        `;
      })
      .join('');
  }

  function renderMacroBanner() {
    const m = state.macro;
    if (!m) return;
    const blocked = Boolean(m.gate_blocked);
    if (els.radarGatePill) {
      els.radarGatePill.textContent = blocked ? '系统性风险门拦截' : '风险门正常';
      els.radarGatePill.className = `radar-gate-pill ${blocked ? 'is-blocked' : 'is-normal'}`;
    }
    if (els.radarGateSummary) {
      els.radarGateSummary.textContent = m.gate_summary || (blocked ? '检测到宏观共振破位或恐慌' : '沪深300与标普500未共振破位');
    }
    if (els.radarVixChip) {
      const vix = m.vix_close;
      const lbl = m.vix_status === 'panic' ? '恐慌' : m.vix_status === 'elevated' ? '偏高' : '正常';
      els.radarVixChip.textContent = Number.isFinite(Number(vix)) ? `VIX: ${Number(vix).toFixed(2)} (${lbl})` : 'VIX: --';
      els.radarVixChip.className = `radar-meta-chip ${m.vix_status === 'panic' ? 'is-warn' : m.vix_status === 'elevated' ? 'is-caution' : ''}`;
    }
    if (els.radarHs300Chip) {
      const h = m.hs300_weekly_pct_b;
      els.radarHs300Chip.textContent = `沪深300 周%B: ${fmtPctBText(h)}`;
      els.radarHs300Chip.className = `radar-meta-chip ${m.hs300_below_weekly_lower ? 'is-warn' : ''}`;
    }
    if (els.radarSpxChip) {
      const s = m.spx_weekly_pct_b;
      els.radarSpxChip.textContent = `标普500 周%B: ${fmtPctBText(s)}`;
      els.radarSpxChip.className = `radar-meta-chip ${m.spx_below_weekly_lower ? 'is-warn' : ''}`;
    }
    if (els.radarUpdatedChip) {
      els.radarUpdatedChip.textContent = `更新: ${fmtBeijingTime(state.lastRefreshedAt || m.updated_at)}`;
    }
    if (els.radarMacroFoldSum) {
      const vix = m.vix_close;
      els.radarMacroFoldSum.textContent = Number.isFinite(Number(vix)) ? `VIX ${Number(vix).toFixed(1)}` : 'VIX --';
    }
  }

  function renderCountsAndFilters() {
    const all = getAllSignals();
    const opp = all.filter((s) => s.signal_type === 'opportunity').length;
    const left = all.filter((s) => s.signal_type === 'left_watch').length;
    const risk = all.filter((s) => s.signal_type === 'risk' || s.signal_type === 'risk_high').length;
    const neu = all.filter((s) => s.signal_type === 'neutral').length;

    if (els.cntStAll) els.cntStAll.textContent = String(all.length);
    if (els.cntStOpportunity) els.cntStOpportunity.textContent = String(opp);
    if (els.cntStLeftWatch) els.cntStLeftWatch.textContent = String(left);
    if (els.cntStRisk) els.cntStRisk.textContent = String(risk);
    if (els.cntStNeutral) els.cntStNeutral.textContent = String(neu);
    if (els.radarActiveCount) els.radarActiveCount.textContent = all.length ? String(opp + risk + left) : '31';
    if (els.radarSignalsFoldSum) {
      els.radarSignalsFoldSum.textContent = all.length ? `${all.length} 只 · ${opp} 机会 / ${risk} 风险` : '31 只标的 · 点击展开';
    }
    if (els.radarCustomCount) els.radarCustomCount.textContent = String(state.customWatchlist.length);

    // Group filter chips
    if (els.radarGroupChips) {
      const groups = state.groups.length
        ? state.groups
        : [
            { key: 'cn_broad', label: 'A股宽基与红利' },
            { key: 'hk', label: '港股' },
            { key: 'global', label: '美股与海外' },
            { key: 'tech', label: '行业·科技制造' },
            { key: 'sector', label: '行业·消费金融周期' },
            { key: 'bond', label: '债券与避险' },
            { key: 'custom', label: '自定义监控' },
          ];
      const presentKeys = new Set(all.map((s) => s.group_key));
      const html = [
        `<button class="radar-gchip ${state.groupFilter === 'all' ? 'active' : ''}" data-gkey="all" type="button">全部板块</button>`,
        ...groups
          .filter((g) => g.key !== 'custom' || presentKeys.has('custom'))
          .map((g) => {
            const cnt = all.filter((s) => s.group_key === g.key).length;
            return `<button class="radar-gchip ${state.groupFilter === g.key ? 'active' : ''}" data-gkey="${escapeHtml(g.key)}" type="button">${escapeHtml(g.label)} <span class="count-tag">${cnt}</span></button>`;
          }),
      ].join('');
      els.radarGroupChips.innerHTML = html;
    }
  }

  function scoreGaugeHtml(label, rawVal, kind, emphasized) {
    const val = Math.max(0, Math.min(100, Math.round(Number(rawVal) || 0)));
    const lvlCls =
      kind === 'opp'
        ? val >= 70
          ? 'is-strong'
          : val >= 45
          ? 'is-mid'
          : 'is-low'
        : val >= 60
        ? 'is-strong'
        : val >= 35
        ? 'is-mid'
        : 'is-low';
    return `
      <div class="radar-score-pill ${kind === 'opp' ? 'is-opp' : 'is-risk'} ${lvlCls} ${emphasized ? 'is-emph' : ''}">
        <div class="radar-score-top tabular">
          <span>${escapeHtml(label)}</span>
          <strong>${val}%</strong>
        </div>
        <div class="radar-score-track" aria-hidden="true">
          <div class="radar-score-fill" style="width:${val}%"></div>
        </div>
      </div>
    `;
  }

  function renderSignalCard(sig) {
    const typeCls = SIGNAL_TYPE_CLS[sig.signal_type] || 'sig-neutral';
    const hzCls = HORIZON_CLS[sig.horizon] || 'hz-mid';
    const chg = Number(sig.change_pct);
    const chgCls = !Number.isFinite(chg) || chg === 0 ? 'is-flat' : chg > 0 ? 'is-up' : 'is-down';
    const chgStr = Number.isFinite(chg) ? `${chg > 0 ? '+' : ''}${chg.toFixed(2)}%` : '--';
    const dailyTag = sig.bar_status === 'intraday' ? '盘中观察' : '收盘确认';
    const wkTag =
      sig.weekly_bar_status === 'intraday'
        ? '周中观察'
        : sig.weekly_bar_status === 'insufficient'
        ? '样本不足'
        : '周收确认';
    const bwExtra = Number.isFinite(Number(sig.daily_bw)) ? `BW ${Number(sig.daily_bw).toFixed(2)}%` : '';
    const biasExtra = Number.isFinite(Number(sig.weekly_bias_pct))
      ? `乖离 ${Number(sig.weekly_bias_pct) > 0 ? '+' : ''}${Number(sig.weekly_bias_pct).toFixed(1)}%`
      : '';
    const reasons = Array.isArray(sig.reasons) ? sig.reasons : [];
    const oppScore = Number.isFinite(Number(sig.opportunity_score)) ? Math.round(Number(sig.opportunity_score)) : 0;
    const riskScore = Number.isFinite(Number(sig.risk_score)) ? Math.round(Number(sig.risk_score)) : 0;
    const emphOpp = sig.signal_type === 'opportunity' || sig.signal_type === 'left_watch';
    const emphRisk = sig.signal_type === 'risk' || sig.signal_type === 'risk_high';
    const phaseKey = sig.phase_key || 'range_watch';
    const phaseLabel = sig.phase_label || '区间整理';
    const pctVal = sig.price_percentile !== null && sig.price_percentile !== undefined && Number.isFinite(Number(sig.price_percentile))
      ? `${Number(sig.price_percentile).toFixed(1)}%`
      : '--';
    const crowdNum = sig.crowding_ratio !== null && sig.crowding_ratio !== undefined && Number.isFinite(Number(sig.crowding_ratio))
      ? Number(sig.crowding_ratio)
      : null;
    const isHighCrowd = crowdNum !== null && crowdNum > 1.8;
    const crowdHtml = `<span class="radar-3d-chip ${isHighCrowd ? 'is-alert' : ''}">拥挤度 ${crowdNum !== null ? `${crowdNum.toFixed(2)}×${isHighCrowd ? ' 高' : ''}` : '--'}</span>`;

    let premHtml = '';
    if (sig.premium_status && sig.premium_status !== 'none') {
      if (sig.premium_pct !== null && sig.premium_pct !== undefined && Number.isFinite(Number(sig.premium_pct))) {
        const pv = Number(sig.premium_pct);
        const pCls = sig.premium_status === 'high' ? 'prem-high' : sig.premium_status === 'mid' ? 'prem-mid' : 'prem-normal';
        const pTxt = sig.premium_status === 'high' ? '高溢价·暂停追高' : sig.premium_status === 'mid' ? '轻度溢价' : '溢价正常';
        const premName = CODE_NAME_MAP[sig.premium_etf_code] || sig.premium_etf_code || '';
        premHtml = `<span class="radar-3d-chip ${pCls}">${escapeHtml(premName)} 溢价 ${pv >= 0 ? '+' : ''}${pv.toFixed(2)}% · ${pTxt}</span>`;
      } else {
        premHtml = `<span class="radar-3d-chip prem-unknown">溢价待核验</span>`;
      }
    }

    return `
      <article class="panel radar-card ${typeCls}" data-asset-id="${escapeHtml(sig.asset_id)}">
        <div class="radar-card-head">
          <div class="radar-card-title-col">
            <div class="radar-card-title-row">
              <h3>${escapeHtml(sig.name)}</h3>
              <span class="radar-hz-badge ${hzCls}">${escapeHtml(sig.horizon_label || '中期关注')}</span>
              <span class="radar-phase-badge ph-${escapeHtml(phaseKey)}">${escapeHtml(phaseLabel)}</span>
              ${sig.is_builtin ? '' : '<span class="radar-custom-tag">自选</span>'}
            </div>
            <div class="radar-card-sub tabular">
              <span>${escapeHtml(sig.display_code || sig.code)}</span>
              <span>·</span>
              <span>${escapeHtml(sig.bar_date || '--')}</span>
              <span class="radar-bar-tag ${sig.bar_status === 'intraday' ? 'is-live' : ''}">${dailyTag}</span>
            </div>
          </div>
          <div class="radar-card-price-col tabular">
            <div class="radar-price">${fmtPrice(sig.close_price)}</div>
            <div class="radar-chg ${chgCls}">${chgStr}</div>
          </div>
        </div>

        <div class="radar-signal-row">
          <span class="radar-sig-pill ${typeCls}">${escapeHtml(sig.signal_label || '区间运行')}</span>
          <span class="radar-band-nums tabular">下 ${fmtPrice(sig.daily_lower)} / 中 ${fmtPrice(sig.daily_mid)} / 上 ${fmtPrice(sig.daily_upper)}</span>
        </div>

        <div class="radar-3d-strip tabular">
          <span class="radar-3d-chip" title="基于最近 ${escapeHtml(String(sig.percentile_days || 220))} 根完整日K">历史分位 ${pctVal}</span>
          ${crowdHtml}
          ${premHtml}
        </div>

        <div class="radar-scores-row" aria-label="机会与风险程度百分比">
          ${scoreGaugeHtml('机会程度', oppScore, 'opp', emphOpp)}
          ${scoreGaugeHtml('风险程度', riskScore, 'risk', emphRisk)}
        </div>
        ${sig.score_detail ? `<div class="radar-score-detail">${escapeHtml(sig.score_detail)}</div>` : ''}

        <div class="radar-meters-grid">
          ${pctBMeterHtml('日线 %B', sig.daily_pct_b, '', bwExtra)}
          ${pctBMeterHtml('周线 %B', sig.weekly_pct_b, wkTag, biasExtra)}
        </div>

        <ul class="radar-reasons">
          ${reasons.map((r) => `<li>${escapeHtml(r)}</li>`).join('')}
        </ul>

        <div class="radar-card-foot-meta">
          <div class="radar-hint-line"><strong>动作参考：</strong>${escapeHtml(sig.action_hint || '--')}</div>
          <div class="radar-invalid-line">${escapeHtml(sig.invalidation_cond || '')} · <em>${escapeHtml(sig.valuation_note || '估值待核验')}</em></div>
        </div>

        <div class="radar-card-actions">
          <button class="chip-btn radar-kline-btn" type="button" data-open-kline="${escapeHtml(sig.asset_id)}">查看 BOLL K线 ↗</button>
          ${sig.is_builtin ? '' : `<button class="chip-btn radar-del-btn" type="button" data-del-cw="${escapeHtml(sig.asset_id)}">删除</button>`}
        </div>
      </article>
    `;
  }

  function renderCards() {
    if (!els.radarCardsList) return;
    if (state.isLoading && !state.loadedPublic) {
      els.radarCardsList.innerHTML = `<div class="panel radar-empty">正在加载布林带信号雷达...</div>`;
      return;
    }

    const filtered = getAllSignals()
      .filter((s) => matchesTypeFilter(s, state.typeFilter))
      .filter((s) => state.groupFilter === 'all' || s.group_key === state.groupFilter);

    filtered.sort((a, b) => {
      const oa = SIGNAL_SORT_ORDER[a.signal_type] ?? 9;
      const ob = SIGNAL_SORT_ORDER[b.signal_type] ?? 9;
      if (oa !== ob) return oa - ob;
      if (a.signal_type === 'opportunity' || a.signal_type === 'left_watch') {
        const diff = (Number(b.opportunity_score) || 0) - (Number(a.opportunity_score) || 0);
        if (diff !== 0) return diff;
      } else if (a.signal_type === 'risk' || a.signal_type === 'risk_high') {
        const diff = (Number(b.risk_score) || 0) - (Number(a.risk_score) || 0);
        if (diff !== 0) return diff;
      }
      const pa = Number.isFinite(Number(a.daily_pct_b)) ? Number(a.daily_pct_b) : 0.5;
      const pb = Number.isFinite(Number(b.daily_pct_b)) ? Number(b.daily_pct_b) : 0.5;
      return pa - pb;
    });

    if (filtered.length === 0) {
      els.radarCardsList.innerHTML = `<div class="panel radar-empty">当前筛选条件下暂无匹配标的</div>`;
      return;
    }
    els.radarCardsList.innerHTML = filtered.map(renderSignalCard).join('');
  }

  function renderCustomDrawer() {
    const unlocked = Boolean(state.token);
    if (els.btnRadarGotoVault) els.btnRadarGotoVault.hidden = unlocked;
    if (els.radarCustomForm) els.radarCustomForm.hidden = !unlocked;
    if (els.radarCustomHint) {
      els.radarCustomHint.textContent = unlocked
        ? '已解锁云端同步。支持 A股 ETF/指数（510300、000300）、港股（02800、HSI）、美股/海外（QQQ、SPY、AAPL），提交时实时探测 K 线有效性。'
        : '内置 31 只标的免登录可直接浏览。解锁「记录」口令后，可添加/删除并云端同步个人自定义监控标的。';
    }
    if (els.radarCustomList) {
      if (!unlocked) {
        els.radarCustomList.innerHTML = '';
        return;
      }
      if (state.customWatchlist.length === 0) {
        els.radarCustomList.innerHTML = `<div class="radar-cw-empty">暂未添加自定义监控标的</div>`;
        return;
      }
      els.radarCustomList.innerHTML = state.customWatchlist
        .map(
          (w) => `
          <div class="radar-cw-chip">
            <span><strong>${escapeHtml(w.name)}</strong> <small>${escapeHtml(w.display_code || w.code)}</small></span>
            <button type="button" data-del-cw="${escapeHtml(w.id)}" aria-label="删除 ${escapeHtml(w.name)}">×</button>
          </div>`
        )
        .join('');
    }
  }

  function renderRulesModal() {
    if (!els.radarRulesBody) return;
    const st = state.strategy;
    const p = st?.params || { period: 20, stdMult: 2, dailyBars: 60, weeklyBars: 40, lookbackBars: 3, vixElevated: 22, vixPanic: 30 };
    const schedule = st?.schedule || [
      { time: '11:40', label: 'A股午盘观察（不覆盖完整收盘确认）' },
      { time: '15:20', label: 'A股 / 行业ETF / 债券 / 黄金收盘确认' },
      { time: '16:25', label: '港股（恒生指数）收盘确认' },
      { time: '次日 06:15', label: '美股 / 日经225 / VIX 收盘确认' },
    ];
    const horizons = st?.horizons || [];
    els.radarRulesBody.innerHTML = `
      <section class="radar-rule-block">
        <h4>一、核心参数</h4>
        <div class="radar-rule-chips tabular">
          <span>BOLL(${p.period}, ${p.stdMult})</span>
          <span>日线窗口 ${p.dailyBars} 根完整K</span>
          <span>周线窗口 ${p.weeklyBars} 根完整K</span>
          <span>回溯 ${p.lookbackBars} 根确认</span>
          <span>VIX 警戒 ${p.vixElevated} / 恐慌 ${p.vixPanic}</span>
        </div>
        <p>所有指标采用总体标准差（经典券商口径）。未收盘交易时段仅标「盘中观察 / 周中观察」，不覆盖完整收盘确认。</p>
      </section>
      <section class="radar-rule-block">
        <h4>二、机会信号与系统性风险门</h4>
        <p>${escapeHtml(st?.opportunityRule || '')}</p>
        <p>补充防误报保护：对于超低波现金/短债 ETF（带宽 BW &lt; 0.25%）自动标「低波稳健运行」；触及下轨后若已快速拉升至通道高位（日 %B &gt; 72%），不作为下轨企稳机会提示。</p>
      </section>
      <section class="radar-rule-block">
        <h4>三、风险信号与脱离基本面校验</h4>
        <p>${escapeHtml(st?.riskRule || '')}</p>
      </section>
      <section class="radar-rule-block">
        <h4>四、机会 / 风险程度百分比口径（0–100%）</h4>
        <p>${escapeHtml(st?.scoringRule || '机会程度综合日线低位、下轨收回形态、周线共振与周期属性；风险程度综合日线高位、上轨回落/破位、周线乖离、放量滞涨、高拥挤度、跨境高溢价及宏观风险门。')}</p>
      </section>
      <section class="radar-rule-block">
        <h4>五、跨境 ETF 溢价率红绿灯</h4>
        <p>${escapeHtml(st?.premiumRule || '> 3.5% 红灯（高溢价 · 暂停追高），1.5%–3.5% 黄灯（轻度溢价 · 留意），< 1.5% 绿灯（溢价正常）；净值源缺失时标「溢价待核验」。')}</p>
      </section>
      <section class="radar-rule-block">
        <h4>六、历史价格分位、成交拥挤度与宽基脉冲</h4>
        <p>${escapeHtml(st?.percentileCrowdingRule || '复用已有日K计算历史价格分位与近 20 日均量 / 可用历史均量（>1.8× 高拥挤警示），映射阶段标签。')}</p>
        <p>${escapeHtml(st?.etfPulseRule || '每日跟踪 6 只核心宽基 ETF 份额变化与净申赎估算。')}</p>
      </section>
      <section class="radar-rule-block">
        <h4>七、周期定位口径</h4>
        <ul class="radar-rule-list">
          ${horizons.map((h) => `<li><strong>${escapeHtml(h.label)}</strong>：${escapeHtml(h.desc)}</li>`).join('')}
        </ul>
      </section>
      <section class="radar-rule-block">
        <h4>八、北京时间自动更新计划</h4>
        <ul class="radar-rule-list tabular">
          ${schedule.map((s) => `<li><strong>${escapeHtml(s.time)}</strong>：${escapeHtml(s.label)}</li>`).join('')}
        </ul>
      </section>
      <p class="radar-rule-disclaimer">${escapeHtml(st?.disclaimer || '所有信号均为观察级提示，不构成投资建议，不触发自动交易。')}</p>
    `;
  }

  function syncAiBriefVisibility() {
    if (els.radarAiBriefCard) {
      els.radarAiBriefCard.hidden = !Boolean(window.AiCore?.isCloudUnlocked?.());
    }
  }

  async function handleGeneratePortfolioBrief(force = false) {
    if (!window.AiCore?.isCloudUnlocked?.()) {
      showToast('请先在「记录」解锁口令', true);
      return;
    }
    const btn = force ? els.btnRadarAiBriefForce : els.btnRadarAiBrief;
    if (btn) { btn.disabled = true; btn.textContent = '解读中...'; }
    if (els.radarAiBriefContent) els.radarAiBriefContent.innerHTML = '<div class="rab-loading">正在基于精确快照生成 30 秒解读...</div>';
    try {
      state.apiUrl = resolveApiUrl();
      const res = await fetch(`${state.apiUrl}/api/ai/portfolio-brief`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${window.AiCore.readToken()}`,
        },
        body: JSON.stringify({ force: Boolean(force) }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      if (els.radarAiBriefMeta) {
        const modelLabel = data.provider === 'workers_ai' ? 'Workers AI' : data.model || '已生成';
        els.radarAiBriefMeta.textContent = `${modelLabel}${data.cached ? ' · 当日缓存' : ''}`;
      }
      if (els.btnRadarAiBriefForce) els.btnRadarAiBriefForce.hidden = false;
      if (data.dailyUsage) {
        window.dispatchEvent(new CustomEvent('aiweb:ai-usage-updated', { detail: data.dailyUsage }));
      }
      const mkList = (arr, cls, lbl) => (Array.isArray(arr) && arr.length > 0
        ? arr.map((t) => `<li><span class="rf-tier ${cls}">${lbl}</span><span>${escapeHtml(t)}</span></li>`).join('')
        : '');
      if (els.radarAiBriefContent) {
        els.radarAiBriefContent.innerHTML = `
          <div class="rf-section"><span class="rf-sec-label">① 当前总体态度</span><p class="rf-sec-text">${escapeHtml(data.attitude || '')}</p></div>
          <div class="rf-section"><span class="rf-sec-label">② 分级动作</span><ul class="radar-focus-actions">${mkList(data.actions?.must, 't-focus', '必须')}${mkList(data.actions?.can, 't-watch', '可以')}${mkList(data.actions?.avoid, 't-hold', '不应')}</ul></div>
          <div class="rf-section"><span class="rf-sec-label">③ 缺口与提醒</span><p class="rf-sec-text rf-gap-text">${escapeHtml(data.gaps || '')}</p></div>
        `;
      }
    } catch (err) {
      if (els.radarAiBriefContent) els.radarAiBriefContent.textContent = `解读失败：${err.message}`;
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = force ? '强制重算' : '生成 30 秒解读'; }
    }
  }

  function renderAll() {
    renderTodayFocus();
    syncAiBriefVisibility();
    renderMacroBanner();
    renderPinnedSection();
    renderEtfPulse();
    renderCountsAndFilters();
    renderCards();
    renderCustomDrawer();
    window.AiCore?.refreshCockpit?.();
  }

  async function loadPublicSignals({ force = false } = {}) {
    state.isLoading = true;
    renderCards();
    try {
      const ttlMs = window.AiCore?.isTradingHoursBeijing?.() ? 5 * 60 * 1000 : 30 * 60 * 1000;
      const res = window.AiCore?.cachedGetJson
        ? await window.AiCore.cachedGetJson('/api/signals/public', { cacheKey: 'signals_public', ttlMs, force })
        : { data: await apiFetch('/api/signals/public') };
      const data = res?.data || {};
      state.publicSignals = Array.isArray(data.signals) ? data.signals : [];
      state.groups = Array.isArray(data.groups) ? data.groups : [];
      state.macro = data.macro || null;
      state.etfPulse = data.etfPulse || null;
      state.todayFocus = data.todayFocus || null;
      state.strategy = data.strategy || null;
      state.lastRefreshedAt = data.lastRefreshedAt || '';
      state.loadedPublic = true;
      renderAll();
    } catch (err) {
      if (els.radarCardsList) {
        els.radarCardsList.innerHTML = `<div class="panel radar-empty">信号加载失败：${escapeHtml(err.message)}</div>`;
      }
    } finally {
      state.isLoading = false;
    }
  }

  async function loadCustomWatchlist() {
    state.token = readToken();
    if (!state.token) {
      state.customWatchlist = [];
      state.customSignals = [];
      state.loadedCustom = false;
      renderAll();
      return;
    }
    try {
      const data = await apiFetch('/api/signals/watchlist', { auth: true });
      state.customWatchlist = Array.isArray(data.watchlist) ? data.watchlist : [];
      state.customSignals = Array.isArray(data.signals) ? data.signals : [];
      state.loadedCustom = true;
      renderAll();
    } catch (err) {
      if (err.status === 401) {
        state.token = '';
        state.customWatchlist = [];
        state.customSignals = [];
        renderAll();
      }
    }
  }

  async function handleRefresh() {
    if (state.isRefreshing) return;
    state.isRefreshing = true;
    if (els.btnRadarRefresh) els.btnRadarRefresh.classList.add('is-spinning');
    try {
      if (state.token) {
        await apiFetch('/api/signals/refresh', { method: 'POST', auth: true, body: JSON.stringify({ batch: 'all' }) });
        if (state.customWatchlist.length > 0) {
          await apiFetch('/api/signals/refresh', { method: 'POST', auth: true, body: JSON.stringify({ batch: 'custom' }) });
        }
        await Promise.all([loadPublicSignals({ force: true }), loadCustomWatchlist()]);
        showToast('已刷新全部监控信号');
      } else {
        const res = await apiFetch('/api/signals/public/refresh', { method: 'POST' });
        await loadPublicSignals({ force: true });
        showToast(res.skipped ? res.reason || '刚刚已刷新' : '已刷新 31 只内置标的信号');
      }
    } catch (err) {
      showToast(`刷新失败：${err.message}`, true);
    } finally {
      state.isRefreshing = false;
      if (els.btnRadarRefresh) els.btnRadarRefresh.classList.remove('is-spinning');
    }
  }

  async function handleAddCustom(e) {
    e.preventDefault();
    if (!state.token) {
      showToast('请先在「记录」页签解锁口令', true);
      return;
    }
    const code = (els.radarCwCode?.value || '').trim();
    const name = (els.radarCwName?.value || '').trim();
    const market = els.radarCwMarket?.value || 'auto';
    const horizon = els.radarCwHorizon?.value || 'mid';
    if (!code) return;

    if (els.radarCwSubmit) {
      els.radarCwSubmit.disabled = true;
      els.radarCwSubmit.textContent = '校验 K 线中...';
    }
    try {
      const res = await apiFetch('/api/signals/watchlist', {
        method: 'POST',
        auth: true,
        body: JSON.stringify({ code, name, market, horizon }),
      });
      if (els.radarCwCode) els.radarCwCode.value = '';
      if (els.radarCwName) els.radarCwName.value = '';
      showToast(`已添加监控：${res.asset?.name || code}`);
      await loadCustomWatchlist();
    } catch (err) {
      showToast(err.message || '添加失败', true);
    } finally {
      if (els.radarCwSubmit) {
        els.radarCwSubmit.disabled = false;
        els.radarCwSubmit.textContent = '+ 添加监控';
      }
    }
  }

  async function handleDeleteCustom(id) {
    if (!id || !state.token) return;
    try {
      await apiFetch(`/api/signals/watchlist/${encodeURIComponent(id)}`, { method: 'DELETE', auth: true });
      showToast('已移除自定义监控标的');
      await loadCustomWatchlist();
    } catch (err) {
      showToast(`删除失败：${err.message}`, true);
    }
  }

  function openRulesModal() {
    renderRulesModal();
    if (els.radarRulesModal) {
      els.radarRulesModal.hidden = false;
      document.body.style.overflow = 'hidden';
    }
  }

  function closeRulesModal() {
    if (els.radarRulesModal) {
      els.radarRulesModal.hidden = true;
      document.body.style.overflow = '';
    }
  }

  // =========================================================================
  // Core Pinned Watchlist Manager Modal
  // =========================================================================

  function renderPinModalList() {
    if (!els.rpinList) return;
    const all = getAllSignals();
    const pinMap = new Map(state.pinnedAssets.map((p) => [p.asset_id, p]));
    const selectedCount = state.pinnedAssets.filter((p) => p && p.asset_id).length;
    if (els.rpinSelectedHint) els.rpinSelectedHint.textContent = `已选 ${selectedCount} / ${MAX_PINS}`;
    els.rpinList.innerHTML = all
      .map((sig) => {
        const curPin = pinMap.get(sig.asset_id);
        const checked = Boolean(curPin);
        const thr = curPin && Number(curPin.pullback_pct) > 0 ? String(curPin.pullback_pct) : '';
        return `
          <div class="rpin-row ${checked ? 'is-checked' : ''}" data-pin-row="${escapeHtml(sig.asset_id)}">
            <label class="rpin-check">
              <input type="checkbox" data-pin-chk="${escapeHtml(sig.asset_id)}" ${checked ? 'checked' : ''} />
              <span class="rpin-name"><strong>${escapeHtml(sig.name)}</strong><small>${escapeHtml(sig.display_code || sig.code)}</small></span>
            </label>
            <input class="rpin-thr-input tabular" type="number" min="0" max="50" step="0.5" placeholder="回调%" value="${escapeHtml(thr)}" data-pin-thr="${escapeHtml(sig.asset_id)}" aria-label="回调观察阈值百分比" />
          </div>
        `;
      })
      .join('');
  }

  function openPinModal() {
    if (!els.radarPinModal) return;
    renderPinModalList();
    els.radarPinModal.hidden = false;
    document.body.style.overflow = 'hidden';
    if (!state.pinHistoryPushed) {
      try { history.pushState({ aiwebModal: 'radar-pin' }, ''); state.pinHistoryPushed = true; } catch (_) {}
    }
  }

  function closePinModal(fromPopState = false) {
    if (!els.radarPinModal || els.radarPinModal.hidden) return;
    els.radarPinModal.hidden = true;
    document.body.style.overflow = '';
    if (state.pinHistoryPushed && !fromPopState) {
      state.pinHistoryPushed = false;
      try { if (history.state && history.state.aiwebModal === 'radar-pin') history.back(); } catch (_) {}
    } else if (fromPopState) {
      state.pinHistoryPushed = false;
    }
  }

  async function savePinnedAssetsFromModal() {
    if (!els.rpinList) return;
    const nextPins = [];
    els.rpinList.querySelectorAll('[data-pin-chk]:checked').forEach((chk) => {
      const id = chk.dataset.pinChk;
      const thrEl = els.rpinList.querySelector(`[data-pin-thr="${id}"]`);
      const thrVal = Number(thrEl?.value || 0);
      nextPins.push({ asset_id: id, pullback_pct: Number.isFinite(thrVal) && thrVal > 0 ? Math.min(50, thrVal) : 0 });
    });
    if (nextPins.length > MAX_PINS) {
      showToast(`最多只能置顶 ${MAX_PINS} 只核心标的`, true);
      return;
    }
    state.pinnedAssets = nextPins;
    saveLocalPins(nextPins);
    if (window.VaultApp?.saveSettingsPatch) {
      await window.VaultApp.saveSettingsPatch({ pinned_radar_assets: nextPins }).catch(() => {});
    }
    renderPinnedSection();
    closePinModal(false);
    showToast(`已保存 ${nextPins.length} 只核心置顶标的`);
  }

  // =========================================================================
  // Standalone BOLL(20,2) K-Line Overlay Modal (preserves exact scroll position)
  // =========================================================================

  function computeBollSeries(bars, period = 20, mult = 2) {
    const n = bars.length;
    const upper = new Array(n).fill(null);
    const mid = new Array(n).fill(null);
    const lower = new Array(n).fill(null);
    const pctB = new Array(n).fill(null);
    const bw = new Array(n).fill(null);
    for (let i = period - 1; i < n; i++) {
      let sum = 0;
      for (let j = i - period + 1; j <= i; j++) sum += bars[j].close;
      const ma = sum / period;
      let variance = 0;
      for (let j = i - period + 1; j <= i; j++) {
        const d = bars[j].close - ma;
        variance += d * d;
      }
      const sd = Math.sqrt(variance / period);
      const u = ma + mult * sd;
      const l = ma - mult * sd;
      mid[i] = ma;
      upper[i] = u;
      lower[i] = l;
      pctB[i] = u > l ? (bars[i].close - l) / (u - l) : 0.5;
      bw[i] = ma > 0 ? ((u - l) / ma) * 100 : 0;
    }
    return { upper, mid, lower, pctB, bw };
  }

  function updateRkMetrics() {
    const bars = state.rkBars || [];
    const boll = state.rkBoll;
    const n = bars.length;
    if (n === 0 || !boll) {
      if (els.rkMPctb) els.rkMPctb.textContent = '--';
      if (els.rkMBw) els.rkMBw.textContent = '--';
      if (els.rkMBands) els.rkMBands.textContent = '--';
      if (els.rkMVol) els.rkMVol.textContent = '--';
      return;
    }
    const last = n - 1;
    const pB = boll.pctB[last];
    const bW = boll.bw[last];
    if (els.rkMPctb) els.rkMPctb.textContent = pB !== null ? `${(pB * 100).toFixed(1)}%` : '--';
    if (els.rkMBw) els.rkMBw.textContent = bW !== null ? `${bW.toFixed(2)}%` : '--';
    if (els.rkMBands) {
      els.rkMBands.textContent = boll.upper[last] !== null
        ? `${fmtPrice(boll.upper[last])}/${fmtPrice(boll.mid[last])}/${fmtPrice(boll.lower[last])}`
        : '--';
    }
    let vSum = 0;
    let vCnt = 0;
    for (let j = Math.max(0, last - 20); j < last; j++) {
      if (bars[j].volume > 0) { vSum += bars[j].volume; vCnt++; }
    }
    const vr = vCnt > 0 && bars[last].volume > 0 ? bars[last].volume / (vSum / vCnt) : null;
    if (els.rkMVol) els.rkMVol.textContent = vr !== null ? `${vr.toFixed(2)}×` : '--';
  }

  function drawRkChart() {
    const canvas = els.radarKlineCanvas;
    const stage = els.rkStage;
    const bars = state.rkBars || [];
    if (!canvas || !stage || bars.length === 0) return;

    const rect = stage.getBoundingClientRect();
    const W = Math.max(260, Math.floor(rect.width));
    const H = Math.max(200, Math.floor(rect.height));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    canvas.style.width = `${W}px`;
    canvas.style.height = `${H}px`;

    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);

    const cs = getComputedStyle(document.documentElement);
    const upColor = cs.getPropertyValue('--up').trim() || '#ef4444';
    const downColor = cs.getPropertyValue('--down').trim() || '#10b981';
    const accentColor = cs.getPropertyValue('--md-primary').trim() || '#60a5fa';
    const textMuted = cs.getPropertyValue('--md-on-surface-variant').trim() || '#94a3b8';
    const textMain = cs.getPropertyValue('--md-on-surface').trim() || '#e2e8f0';
    const gridColor = cs.getPropertyValue('--grid-line').trim() || 'rgba(148,163,184,0.12)';

    const viewBars = bars.slice(-70);
    const offsetIdx = bars.length - viewBars.length;
    const n = viewBars.length;
    const pad = { top: 14, right: 56, bottom: 24, left: 8 };
    const plotW = W - pad.left - pad.right;
    const totalH = H - pad.top - pad.bottom;
    const priceH = totalH * 0.78;
    const volTop = pad.top + priceH + 8;
    const volH = totalH - priceH - 8;

    let minP = Infinity;
    let maxP = -Infinity;
    const boll = state.rkShowBoll ? state.rkBoll : null;
    for (let i = 0; i < n; i++) {
      const b = viewBars[i];
      if (b.low < minP) minP = b.low;
      if (b.high > maxP) maxP = b.high;
      if (boll) {
        const gi = offsetIdx + i;
        if (boll.upper[gi] !== null && boll.upper[gi] > maxP) maxP = boll.upper[gi];
        if (boll.lower[gi] !== null && boll.lower[gi] < minP) minP = boll.lower[gi];
      }
    }
    if (!Number.isFinite(minP) || maxP <= minP) { minP = 0; maxP = 1; }
    const padP = (maxP - minP) * 0.08;
    minP -= padP;
    maxP += padP;

    const mapX = (i) => pad.left + (n === 1 ? plotW / 2 : (i / (n - 1)) * plotW);
    const mapY = (p) => pad.top + ((maxP - p) / (maxP - minP)) * priceH;
    state.rkGeom = { pad, plotW, n, offsetIdx, viewBars };

    // Grid & Y labels
    ctx.font = '10.5px ui-monospace, monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    for (let g = 0; g <= 4; g++) {
      const ratio = g / 4;
      const y = pad.top + ratio * priceH;
      const val = maxP - ratio * (maxP - minP);
      ctx.strokeStyle = gridColor;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(pad.left, y);
      ctx.lineTo(W - pad.right, y);
      ctx.stroke();
      ctx.fillStyle = textMuted;
      ctx.fillText(fmtPrice(val), W - pad.right + 5, y);
    }

    // X labels
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    const ticks = Math.min(4, n);
    for (let t = 0; t < ticks; t++) {
      const idx = ticks === 1 ? 0 : Math.round((t / (ticks - 1)) * (n - 1));
      const x = mapX(idx);
      ctx.fillStyle = textMuted;
      ctx.fillText((viewBars[idx].date || '').slice(5), Math.max(pad.left + 18, Math.min(W - pad.right - 18, x)), H - pad.bottom + 7);
    }

    // Volume bars
    const maxVol = Math.max(1e-9, ...viewBars.map((b) => b.volume || 0));
    const barW = Math.max(1.5, Math.min(8, (plotW / n) * 0.65));
    viewBars.forEach((b, i) => {
      if (!b.volume) return;
      const h = Math.max(1, (b.volume / maxVol) * (volH - 1));
      ctx.fillStyle = b.close >= b.open ? upColor : downColor;
      ctx.globalAlpha = 0.3;
      ctx.fillRect(mapX(i) - barW / 2, volTop + volH - h, barW, h);
    });
    ctx.globalAlpha = 1;

    // BOLL channel & bands
    if (boll) {
      let firstIdx = -1;
      for (let i = 0; i < n; i++) {
        if (boll.upper[offsetIdx + i] !== null) { firstIdx = i; break; }
      }
      if (firstIdx >= 0) {
        ctx.save();
        ctx.beginPath();
        for (let i = firstIdx; i < n; i++) {
          const x = mapX(i);
          const y = mapY(boll.upper[offsetIdx + i]);
          if (i === firstIdx) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        for (let i = n - 1; i >= firstIdx; i--) {
          ctx.lineTo(mapX(i), mapY(boll.lower[offsetIdx + i]));
        }
        ctx.closePath();
        ctx.fillStyle = accentColor;
        ctx.globalAlpha = 0.09;
        ctx.fill();
        ctx.restore();

        const drawBand = (arr, color, width, dash = []) => {
          ctx.save();
          ctx.strokeStyle = color;
          ctx.lineWidth = width;
          if (dash.length) ctx.setLineDash(dash);
          ctx.beginPath();
          let started = false;
          for (let i = firstIdx; i < n; i++) {
            const v = arr[offsetIdx + i];
            if (v === null) continue;
            const x = mapX(i);
            const y = mapY(v);
            if (!started) { ctx.moveTo(x, y); started = true; } else ctx.lineTo(x, y);
          }
          ctx.stroke();
          ctx.restore();
        };
        drawBand(boll.upper, '#f59e0b', 1.25, [4, 3]);
        drawBand(boll.mid, accentColor, 1.5);
        drawBand(boll.lower, '#14b8a6', 1.25, [4, 3]);
      }
    }

    // Candlesticks
    const cW = Math.max(2, Math.min(9, (plotW / n) * 0.66));
    viewBars.forEach((b, i) => {
      const x = mapX(i);
      const col = b.close >= b.open ? upColor : downColor;
      ctx.strokeStyle = col;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(x, mapY(b.high));
      ctx.lineTo(x, mapY(b.low));
      ctx.stroke();
      const top = Math.min(mapY(b.open), mapY(b.close));
      const h = Math.max(1.5, Math.abs(mapY(b.close) - mapY(b.open)));
      ctx.fillStyle = col;
      ctx.fillRect(x - cW / 2, top, cW, h);
    });

    // Crosshair
    if (state.rkHoverIdx >= 0 && state.rkHoverIdx < n) {
      const b = viewBars[state.rkHoverIdx];
      const cx = mapX(state.rkHoverIdx);
      const cy = mapY(b.close);
      ctx.save();
      ctx.strokeStyle = textMain;
      ctx.globalAlpha = 0.35;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(cx, pad.top);
      ctx.lineTo(cx, volTop + volH);
      ctx.moveTo(pad.left, cy);
      ctx.lineTo(W - pad.right, cy);
      ctx.stroke();
      ctx.restore();
    }
  }

  function handleRkPointer(clientX) {
    if (!state.rkGeom || !els.rkStage || !els.rkTooltip) return;
    const rect = els.rkStage.getBoundingClientRect();
    const { pad, plotW, n, offsetIdx, viewBars } = state.rkGeom;
    const ratio = (clientX - rect.left - pad.left) / plotW;
    if (ratio < -0.02 || ratio > 1.02) {
      state.rkHoverIdx = -1;
      els.rkTooltip.hidden = true;
      drawRkChart();
      return;
    }
    const idx = Math.max(0, Math.min(n - 1, Math.round(ratio * (n - 1))));
    state.rkHoverIdx = idx;
    drawRkChart();
    const b = viewBars[idx];
    const gi = offsetIdx + idx;
    const bo = state.rkBoll;
    const hasB = bo && bo.upper[gi] !== null;
    els.rkTooltip.innerHTML =
      `<strong>${escapeHtml(b.date)}</strong>` +
      `<span>开 ${fmtPrice(b.open)} · 收 ${fmtPrice(b.close)}</span>` +
      `<span>高 ${fmtPrice(b.high)} · 低 ${fmtPrice(b.low)}</span>` +
      (hasB ? `<span>%B ${(bo.pctB[gi] * 100).toFixed(1)}% · BW ${bo.bw[gi].toFixed(2)}%</span>` : '');
    els.rkTooltip.hidden = false;
    els.rkTooltip.style.left = ratio < 0.5 ? 'auto' : '10px';
    els.rkTooltip.style.right = ratio < 0.5 ? '62px' : 'auto';
  }

  async function loadRkKline(tf) {
    if (!state.rkAsset) return;
    state.rkTf = tf === 'weekly' ? 'weekly' : 'daily';
    if (els.rkTfDaily) els.rkTfDaily.classList.toggle('active', state.rkTf === 'daily');
    if (els.rkTfWeekly) els.rkTfWeekly.classList.toggle('active', state.rkTf === 'weekly');
    if (els.rkStatus) {
      els.rkStatus.hidden = false;
      els.rkStatus.textContent = '正在加载 K线...';
    }
    const seq = ++state.rkReqSeq;
    try {
      const kPath = `/api/signals/kline/${encodeURIComponent(state.rkAsset.asset_id)}?tf=${state.rkTf}`;
      const kKey = `kline_${state.rkAsset.asset_id}_${state.rkTf}`;
      const res = window.AiCore?.cachedGetJson
        ? await window.AiCore.cachedGetJson(kPath, {
            cacheKey: kKey,
            isStillFresh: (entry) => {
              if (!entry || !entry.data) return false;
              const bjToday = window.AiCore.getBeijingDateStr();
              if (entry.data.bar_status === 'closed' && entry.bjDate === bjToday) return true;
              return Date.now() - (Number(entry.ts) || 0) < 5 * 60 * 1000;
            },
          })
        : { data: await apiFetch(kPath) };
      const data = res?.data || {};
      if (seq !== state.rkReqSeq) return;
      state.rkBars = Array.isArray(data.bars) ? data.bars : [];
      state.rkBoll = computeBollSeries(state.rkBars, 20, 2);
      state.rkHoverIdx = -1;
      if (els.rkTooltip) els.rkTooltip.hidden = true;
      if (els.rkStatus) els.rkStatus.hidden = state.rkBars.length > 0;
      if (state.rkBars.length === 0 && els.rkStatus) els.rkStatus.textContent = '暂无足够 K线数据';
      if (els.rkSubtitle) {
        els.rkSubtitle.textContent = `${state.rkTf === 'weekly' ? '周K' : '日K'} · ${data.bar_status === 'intraday' ? '未收盘观察' : '完整收盘口径'} · ${state.rkBars.length} 根样本`;
      }
      updateRkMetrics();
      requestAnimationFrame(drawRkChart);
    } catch (err) {
      if (seq !== state.rkReqSeq) return;
      if (els.rkStatus) {
        els.rkStatus.hidden = false;
        els.rkStatus.textContent = `加载失败：${err.message}`;
      }
    }
  }

  function openKlineModal(sig) {
    if (!sig || !els.radarKlineModal) return;
    state.rkAsset = sig;
    state.rkShowBoll = true;
    if (els.rkTitle) els.rkTitle.textContent = sig.name;
    if (els.rkCode) els.rkCode.textContent = sig.display_code || sig.code;
    if (els.rkSubtitle) els.rkSubtitle.textContent = `${sig.signal_label || '区间运行'} · BOLL(20, 2)`;
    if (els.rkBollToggle) {
      els.rkBollToggle.classList.add('accent-chip');
      els.rkBollToggle.setAttribute('aria-pressed', 'true');
    }
    els.radarKlineModal.hidden = false;
    document.body.style.overflow = 'hidden';
    if (!state.rkHistoryPushed) {
      try { history.pushState({ aiwebModal: 'radar-kline' }, ''); state.rkHistoryPushed = true; } catch (_) {}
    }
    loadRkKline('daily');
  }

  function closeKlineModal(fromPopState = false) {
    if (!els.radarKlineModal || els.radarKlineModal.hidden) return;
    els.radarKlineModal.hidden = true;
    document.body.style.overflow = '';
    if (els.rkTooltip) els.rkTooltip.hidden = true;
    if (state.rkHistoryPushed && !fromPopState) {
      state.rkHistoryPushed = false;
      try { if (history.state && history.state.aiwebModal === 'radar-kline') history.back(); } catch (_) {}
    } else if (fromPopState) {
      state.rkHistoryPushed = false;
    }
  }

  function bindEvents() {
    if (els.marketsModeBoard) els.marketsModeBoard.addEventListener('click', () => setMode('board'));
    if (els.marketsModeRadar) els.marketsModeRadar.addEventListener('click', () => setMode('radar'));
    if (els.btnRadarRefresh) els.btnRadarRefresh.addEventListener('click', handleRefresh);
    if (els.btnRadarRules) els.btnRadarRules.addEventListener('click', openRulesModal);
    if (els.radarRulesClose) els.radarRulesClose.addEventListener('click', closeRulesModal);
    if (els.radarRulesBackdrop) els.radarRulesBackdrop.addEventListener('click', closeRulesModal);

    if (els.radarFocusToggle) {
      els.radarFocusToggle.addEventListener('click', () => {
        state.focusOpen = !state.focusOpen;
        localStorage.setItem(STORAGE_FOCUS_OPEN, state.focusOpen ? '1' : '0');
        renderTodayFocus();
      });
    }

    // Collapsible Radar Accordions (ALL default collapsed; only 今日一屏摘要 starts expanded!)
    document.querySelectorAll('[data-radar-fold]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.dataset.radarFold;
        const body = document.getElementById(`radar-fold-body-${key}`);
        if (!body) return;
        const willOpen = body.hidden;
        body.hidden = !willOpen;
        btn.setAttribute('aria-expanded', String(willOpen));
      });
    });

    if (els.btnRadarAiBrief) {
      els.btnRadarAiBrief.addEventListener('click', () => handleGeneratePortfolioBrief(false));
    }
    if (els.btnRadarAiBriefForce) {
      els.btnRadarAiBriefForce.addEventListener('click', () => handleGeneratePortfolioBrief(true));
    }
    window.addEventListener('aiweb:api-route-changed', () => {
      state.apiUrl = resolveApiUrl();
    });

    if (els.btnRadarManagePins) els.btnRadarManagePins.addEventListener('click', openPinModal);
    if (els.rpinClose) els.rpinClose.addEventListener('click', () => closePinModal(false));
    if (els.rpinBackdrop) els.rpinBackdrop.addEventListener('click', () => closePinModal(false));
    if (els.rpinSaveBtn) els.rpinSaveBtn.addEventListener('click', savePinnedAssetsFromModal);
    if (els.rpinList) {
      els.rpinList.addEventListener('change', (e) => {
        const chk = e.target.closest('[data-pin-chk]');
        if (!chk) return;
        const checked = els.rpinList.querySelectorAll('[data-pin-chk]:checked');
        if (checked.length > MAX_PINS) {
          chk.checked = false;
          showToast(`最多选择 ${MAX_PINS} 只核心置顶标的`, true);
          return;
        }
        const row = chk.closest('.rpin-row');
        if (row) row.classList.toggle('is-checked', chk.checked);
        if (els.rpinSelectedHint) els.rpinSelectedHint.textContent = `已选 ${checked.length} / ${MAX_PINS}`;
      });
    }
    if (els.radarPinnedGrid) {
      els.radarPinnedGrid.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-open-kline]');
        if (!btn) return;
        const sig = getAllSignals().find((s) => s.asset_id === btn.dataset.openKline);
        if (sig) openKlineModal(sig);
      });
    }

    // Standalone BOLL K-Line modal controls
    if (els.rkClose) els.rkClose.addEventListener('click', () => closeKlineModal(false));
    if (els.rkBackdrop) els.rkBackdrop.addEventListener('click', () => closeKlineModal(false));
    if (els.rkTfDaily) els.rkTfDaily.addEventListener('click', () => loadRkKline('daily'));
    if (els.rkTfWeekly) els.rkTfWeekly.addEventListener('click', () => loadRkKline('weekly'));
    if (els.rkBollToggle) {
      els.rkBollToggle.addEventListener('click', () => {
        state.rkShowBoll = !state.rkShowBoll;
        els.rkBollToggle.classList.toggle('accent-chip', state.rkShowBoll);
        els.rkBollToggle.setAttribute('aria-pressed', String(state.rkShowBoll));
        drawRkChart();
      });
    }
    if (els.rkStage) {
      els.rkStage.addEventListener('mousemove', (e) => handleRkPointer(e.clientX));
      els.rkStage.addEventListener('mouseleave', () => {
        state.rkHoverIdx = -1;
        if (els.rkTooltip) els.rkTooltip.hidden = true;
        drawRkChart();
      });
      els.rkStage.addEventListener('touchmove', (e) => {
        if (e.touches && e.touches[0]) handleRkPointer(e.touches[0].clientX);
      }, { passive: true });
      els.rkStage.addEventListener('touchend', () => {
        state.rkHoverIdx = -1;
        if (els.rkTooltip) els.rkTooltip.hidden = true;
        drawRkChart();
      });
    }
    window.addEventListener('popstate', () => {
      if (els.radarKlineModal && !els.radarKlineModal.hidden) closeKlineModal(true);
      if (els.radarPinModal && !els.radarPinModal.hidden) closePinModal(true);
    });
    window.addEventListener('resize', () => {
      if (els.radarKlineModal && !els.radarKlineModal.hidden) drawRkChart();
    });

    if (els.btnRadarCustom) {
      els.btnRadarCustom.addEventListener('click', () => {
        state.customDrawerOpen = !state.customDrawerOpen;
        if (els.radarCustomDrawer) els.radarCustomDrawer.hidden = !state.customDrawerOpen;
        renderCustomDrawer();
      });
    }

    if (els.btnRadarGotoVault) {
      els.btnRadarGotoVault.addEventListener('click', () => {
        const vaultTab = document.getElementById('tab-vault');
        if (vaultTab) vaultTab.click();
      });
    }

    if (els.radarCustomForm) els.radarCustomForm.addEventListener('submit', handleAddCustom);

    if (els.radarTypeTabs) {
      els.radarTypeTabs.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-stype]');
        if (!btn) return;
        els.radarTypeTabs.querySelectorAll('[data-stype]').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        state.typeFilter = btn.dataset.stype;
        renderCards();
      });
    }

    if (els.radarGroupChips) {
      els.radarGroupChips.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-gkey]');
        if (!btn) return;
        state.groupFilter = btn.dataset.gkey;
        renderCountsAndFilters();
        renderCards();
      });
    }

    if (els.radarCardsList) {
      els.radarCardsList.addEventListener('click', (e) => {
        const delBtn = e.target.closest('[data-del-cw]');
        if (delBtn) {
          handleDeleteCustom(delBtn.dataset.delCw);
          return;
        }
        const kBtn = e.target.closest('[data-open-kline]');
        if (kBtn) {
          const assetId = kBtn.dataset.openKline;
          const sig = getAllSignals().find((s) => s.asset_id === assetId);
          if (sig) openKlineModal(sig);
        }
      });
    }

    if (els.radarCustomList) {
      els.radarCustomList.addEventListener('click', (e) => {
        const delBtn = e.target.closest('[data-del-cw]');
        if (delBtn) handleDeleteCustom(delBtn.dataset.delCw);
      });
    }

    window.addEventListener('aiweb:vault-auth-changed', () => {
      state.token = readToken();
      state.loadedCustom = false;
      if (state.token) loadCustomWatchlist();
      else {
        state.customWatchlist = [];
        state.customSignals = [];
        renderAll();
      }
    });

    window.addEventListener('aiweb:vault-snapshot-loaded', (ev) => {
      const pins = ev?.detail?.settings?.pinned_radar_assets;
      if (Array.isArray(pins)) {
        state.pinnedAssets = pins.slice(0, MAX_PINS);
        saveLocalPins(state.pinnedAssets);
        renderPinnedSection();
      }
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (els.radarKlineModal && !els.radarKlineModal.hidden) closeKlineModal(false);
        else if (els.radarPinModal && !els.radarPinModal.hidden) closePinModal(false);
        else if (els.radarRulesModal && !els.radarRulesModal.hidden) closeRulesModal();
      }
    });
  }

  function init() {
    if (state.initialized) return;
    state.initialized = true;
    state.apiUrl = resolveApiUrl();
    state.token = readToken();
    cacheEls();
    bindEvents();

    // Silently prefetch public count badge when user opens Markets tab
    const marketsTab = document.getElementById('tab-markets');
    if (marketsTab) {
      marketsTab.addEventListener('click', () => {
        if (!state.loadedPublic && !state.isLoading) loadPublicSignals();
      });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  function onMarketsActivated() {
    if (!state.initialized) init();
    if (!state.loadedPublic && !state.isLoading) loadPublicSignals();
  }

  function getSummary() {
    if (!state.loadedPublic) return null;
    const all = getAllSignals();
    return {
      oppCount: all.filter((s) => s.signal_type === 'opportunity').length,
      riskCount: all.filter((s) => s.signal_type === 'risk' || s.signal_type === 'risk_high').length,
      blocked: Boolean(state.macro?.gate_blocked),
      headline: state.todayFocus?.headline || state.macro?.gate_summary || '',
      updatedAt: state.lastRefreshedAt || state.todayFocus?.updatedAt || '',
    };
  }

  window.SignalRadarApp = {
    setMode,
    getMode: () => state.mode,
    getSummary,
    openKlineModal,
    refresh: handleRefresh,
    loadPublicSignals,
    onMarketsActivated,
  };
})();
