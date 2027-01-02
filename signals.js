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
  const DEFAULT_API_URL = 'https://43.134.213.133';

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

  const state = {
    initialized: false,
    mode: 'board', // 'board' | 'radar'
    loadedPublic: false,
    loadedCustom: false,
    isLoading: false,
    isRefreshing: false,
    customDrawerOpen: false,
    apiUrl: DEFAULT_API_URL,
    token: '',
    publicSignals: [],
    customSignals: [],
    customWatchlist: [],
    groups: [],
    macro: null,
    etfPulse: null,
    todayFocus: null,
    strategy: null,
    lastRefreshedAt: '',
    typeFilter: 'all', // all | opportunity | left_watch | risk | neutral
    groupFilter: 'all',
  };

  const $ = (id) => document.getElementById(id);
  const els = {};

  function cacheEls() {
    const ids = [
      'markets-mode-board', 'markets-mode-radar', 'markets-board-view', 'markets-radar-view',
      'radar-active-count', 'radar-quick-meta',
      'radar-focus-headline', 'radar-focus-bullets',
      'radar-gate-pill', 'radar-gate-summary',
      'radar-vix-chip', 'radar-hs300-chip', 'radar-spx-chip', 'radar-updated-chip',
      'radar-pulse-badge', 'radar-pulse-summary', 'radar-pulse-date', 'radar-pulse-grid',
      'btn-radar-rules', 'btn-radar-custom', 'radar-custom-count', 'btn-radar-refresh',
      'radar-toast', 'radar-custom-drawer', 'radar-custom-hint', 'btn-radar-goto-vault',
      'radar-custom-form', 'radar-cw-code', 'radar-cw-name', 'radar-cw-market', 'radar-cw-horizon', 'radar-cw-submit',
      'radar-custom-list',
      'radar-type-tabs', 'radar-group-chips', 'radar-cards-list',
      'cnt-st-all', 'cnt-st-opportunity', 'cnt-st-left_watch', 'cnt-st-risk', 'cnt-st-neutral',
      'radar-rules-modal', 'radar-rules-backdrop', 'radar-rules-close', 'radar-rules-subtitle', 'radar-rules-body',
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
    try {
      const saved = (localStorage.getItem(STORAGE_API_URL) || '').trim().replace(/\/+$/, '');
      if (!saved || saved === 'https://ai-web-vault-api.429055295.workers.dev') {
        return DEFAULT_API_URL;
      }
      return saved;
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
    } else if (window.MarketApp && typeof window.MarketApp.redraw === 'function') {
      requestAnimationFrame(() => window.MarketApp.redraw());
    }
  }

  function renderTodayFocus() {
    const tf = state.todayFocus;
    if (els.radarFocusHeadline) {
      els.radarFocusHeadline.textContent = tf?.headline || '风险门检测中';
    }
    if (els.radarFocusBullets) {
      const bullets = Array.isArray(tf?.bullets) ? tf.bullets : [];
      if (bullets.length === 0) {
        els.radarFocusBullets.innerHTML = '<li>暂无重点异动，维持常规观察</li>';
      } else {
        els.radarFocusBullets.innerHTML = bullets
          .slice(0, 3)
          .map((b) => `<li class="rf-${escapeHtml(b.kind || 'neutral')}">${escapeHtml(b.text)}</li>`)
          .join('');
      }
    }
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
              <strong>${escapeHtml(it.index || it.code)}</strong>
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
        premHtml = `<span class="radar-3d-chip ${pCls}">${escapeHtml(sig.premium_etf_code || '')} 溢价 ${pv >= 0 ? '+' : ''}${pv.toFixed(2)}% · ${pTxt}</span>`;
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

  function renderAll() {
    renderTodayFocus();
    renderMacroBanner();
    renderEtfPulse();
    renderCountsAndFilters();
    renderCards();
    renderCustomDrawer();
  }

  async function loadPublicSignals() {
    state.isLoading = true;
    renderCards();
    try {
      const data = await apiFetch('/api/signals/public');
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
        await Promise.all([loadPublicSignals(), loadCustomWatchlist()]);
        showToast('已刷新全部监控信号');
      } else {
        const res = await apiFetch('/api/signals/public/refresh', { method: 'POST' });
        await loadPublicSignals();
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
    if (els.radarRulesModal) els.radarRulesModal.hidden = false;
  }

  function closeRulesModal() {
    if (els.radarRulesModal) els.radarRulesModal.hidden = true;
  }

  function bindEvents() {
    if (els.marketsModeBoard) els.marketsModeBoard.addEventListener('click', () => setMode('board'));
    if (els.marketsModeRadar) els.marketsModeRadar.addEventListener('click', () => setMode('radar'));
    if (els.btnRadarRefresh) els.btnRadarRefresh.addEventListener('click', handleRefresh);
    if (els.btnRadarRules) els.btnRadarRules.addEventListener('click', openRulesModal);
    if (els.radarRulesClose) els.radarRulesClose.addEventListener('click', closeRulesModal);
    if (els.radarRulesBackdrop) els.radarRulesBackdrop.addEventListener('click', closeRulesModal);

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
          if (sig && window.MarketApp && typeof window.MarketApp.openRadarAsset === 'function') {
            setMode('board');
            window.MarketApp.openRadarAsset(sig, 'daily');
          }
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

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && els.radarRulesModal && !els.radarRulesModal.hidden) {
        closeRulesModal();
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

  window.SignalRadarApp = {
    setMode,
    refresh: handleRefresh,
    loadPublicSignals,
    onMarketsActivated,
  };
})();
