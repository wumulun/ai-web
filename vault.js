/* ==========================================================================
   Personal Vault Tab (v21) — Spending, Books, Risk Cockpit & Notes
   - Supports Cloudflare D1 Cloud Sync (Offline-First Queue) & Local Mode
   - Zero personal amounts, holdings, or private dates hardcoded in public repo
   ========================================================================== */

(() => {
  'use strict';

  const STORAGE_API_URL = 'aiweb_vault_api_url_v1';
  const STORAGE_TOKEN_LOCAL = 'aiweb_vault_token_local_v1';
  const STORAGE_TOKEN_SESSION = 'aiweb_vault_token_session_v1';
  const STORAGE_LOCAL_DATA = 'aiweb_vault_local_data_v1';
  const STORAGE_MASK_KEY = 'aiweb_vault_mask_v1';
  const STORAGE_FX_KEY = 'aiweb_vault_fx_v1';

  const LEGACY_WORKERS_URL = 'https://ai-web-vault-api.429055295.workers.dev';
  const DEFAULT_API_URL = 'https://43.134.213.133';

  const resolveInitialApiUrl = () => window.AiCore.resolveApiUrl();

  const EXPENSE_CATEGORIES = {
    self_care: { label: '生活品质/爱自己', color: '#14b8a6' },
    food: { label: '餐饮', color: '#f59e0b' },
    transport: { label: '交通', color: '#38bdf8' },
    shopping: { label: '购物', color: '#a855f7' },
    fixed: { label: '固定支出', color: '#ef4444' },
    entertainment: { label: '娱乐', color: '#ec4899' },
    other: { label: '其他', color: '#64748b' },
  };

  const BOOK_STATUSES = {
    reading: { label: '在读', cls: 'st-reading' },
    want: { label: '想读', cls: 'st-want' },
    done: { label: '已读', cls: 'st-done' },
  };

  const ASSET_CATEGORIES = {
    cash: { label: '活期现金', color: '#38bdf8', isLiability: false },
    fixed_income: { label: '稳健理财', color: '#10b981', isLiability: false },
    equity: { label: '股票基金', color: '#f43f5e', isLiability: false },
    crypto: { label: '加密资产', color: '#f59e0b', isLiability: false },
    other_asset: { label: '其他资产', color: '#818cf8', isLiability: false },
    liability: { label: '负债/信用卡', color: '#94a3b8', isLiability: true },
  };

  const RISK_TAGS = {
    tech_corr: { label: '科技关联', color: '#f43f5e' },
    dividend_core: { label: '红利核心', color: '#f59e0b' },
    pure_bond: { label: '纯债底仓', color: '#10b981' },
    overseas_broad: { label: '海外宽基', color: '#3b82f6' },
    gold_watch: { label: '黄金观察', color: '#eab308' },
    other: { label: '其他', color: '#94a3b8' },
  };

  const NOTE_DIMS = {
    growth_ai: { label: '发展&AI', cls: 'nd-growth' },
    wealth: { label: '财富', cls: 'nd-wealth' },
    health: { label: '健康', cls: 'nd-health' },
    relationship: { label: '亲密关系', cls: 'nd-relation' },
  };

  const CURRENCY_SYM = { CNY: '¥', USD: '$', HKD: 'HK$' };
  const TARGET_CAT_KEYS = ['cash', 'fixed_income', 'equity', 'crypto', 'other_asset'];
  const DEFAULT_TARGETS = { cash: 15, fixed_income: 25, equity: 45, crypto: 5, other_asset: 10 };
  const TARGET_TEMPLATES = {
    balanced: { cash: 15, fixed_income: 25, equity: 45, crypto: 5, other_asset: 10 },
    classic: { cash: 10, fixed_income: 30, equity: 45, crypto: 0, other_asset: 15 },
  };

  const DEFAULT_SETTINGS = {
    stage_goal: { name: '', target_date: '', target_amount: 0, saved_amount: 0 },
    monthly_fixed_expense: 0,
    invest_principal: 0,
    max_loss_pct: 20,
    steady_yield_pct: 5,
    reading_year_goal: 12,
    pinned_radar_assets: [],
  };

  function todayStr() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function currentMonthStr() {
    return todayStr().slice(0, 7);
  }

  function dateDaysAgoStr(days) {
    const d = new Date(Date.now() - days * 86400000);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function loadFxRates() {
    try {
      const raw = localStorage.getItem(STORAGE_FX_KEY);
      if (raw) return { CNY: 1, USD: 7.25, HKD: 0.93, ...JSON.parse(raw) };
    } catch (_) {}
    return { CNY: 1, USD: 7.25, HKD: 0.93 };
  }

  function loadLocalData() {
    try {
      const raw = localStorage.getItem(STORAGE_LOCAL_DATA);
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          budgets: parsed.budgets || {},
          expenses: Array.isArray(parsed.expenses) ? parsed.expenses : [],
          books: Array.isArray(parsed.books) ? parsed.books : [],
          assets: Array.isArray(parsed.assets) ? parsed.assets : [],
          assetTargets: parsed.assetTargets && typeof parsed.assetTargets === 'object' ? parsed.assetTargets : null,
          settings: parsed.settings && typeof parsed.settings === 'object' ? parsed.settings : {},
          notes: Array.isArray(parsed.notes) ? parsed.notes : [],
        };
      }
    } catch (_) {}
    return { budgets: {}, expenses: [], books: [], assets: [], assetTargets: null, settings: {}, notes: [] };
  }

  function saveLocalData(data) {
    try { localStorage.setItem(STORAGE_LOCAL_DATA, JSON.stringify(data)); } catch (_) {}
  }

  function genId(prefix) {
    return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  }

  const state = {
    initialized: false,
    mode: 'locked', // 'locked' | 'cloud' | 'local'
    apiUrl: resolveInitialApiUrl(),
    token: '',
    subTab: window.AiCore.getSectionView('vault', ['budget', 'books', 'assets', 'notes']),
    month: currentMonthStr(),
    bookFilter: 'all',
    bookQuery: '',
    noteDim: 'growth_ai',
    noteFilter: 'all',
    exportRange: 'month',
    masked: localStorage.getItem(STORAGE_MASK_KEY) === '1',
    fx: loadFxRates(),
    budgetLimit: 0,
    expenses: [],
    books: [],
    bookRecs: [],
    bookRecsDate: '',
    bookRecsSeed: 0,
    bookRecsLoading: false,
    bookRecsLoaded: false,
    assets: [],
    notes: [],
    assetTargets: { ...DEFAULT_TARGETS },
    settings: { ...DEFAULT_SETTINGS },
    targetsEditorOpen: false,
    stageGoalEditorOpen: false,
    riskParamsOpen: false,
  };

  const $ = (id) => document.getElementById(id);
  const els = {};

  function cacheEls() {
    const ids = [
      'vault-lock-screen', 'vault-workspace', 'vault-login-form', 'vault-api-url',
      'vault-passcode', 'vault-remember', 'vault-login-error', 'vault-btn-unlock',
      'vault-btn-local', 'vault-mode-badge', 'vault-btn-mask', 'vault-mask-label',
      'vault-btn-export', 'vault-btn-sync-up', 'vault-btn-lock',
      'vault-panel-budget', 'vault-panel-books', 'vault-panel-assets', 'vault-panel-notes',
      // Budget + Stage Goal
      'budget-prev-month', 'budget-next-month', 'budget-month-label',
      'budget-limit-val', 'budget-spent-val', 'budget-left-val', 'budget-pct-label',
      'budget-bar-fill', 'budget-limit-form', 'budget-limit-input',
      'budget-cat-bars', 'expense-form', 'exp-date', 'exp-category', 'exp-title',
      'exp-amount', 'exp-note', 'expense-list',
      'btn-toggle-stage-goal', 'stage-goal-summary', 'stage-goal-form',
      'sg-name', 'sg-date', 'sg-target', 'sg-saved',
      // Books + Annual Reading Scale + Daily Recommendations
      'reading-year-title', 'reading-year-sub', 'reading-goal-form', 'reading-goal-input',
      'reading-year-label', 'reading-year-fill',
      'book-recs-card', 'book-recs-date', 'btn-book-recs-refresh', 'book-recs-list',
      'books-stat-total', 'books-stat-reading', 'books-stat-done', 'books-stat-want',
      'book-search', 'book-form', 'book-title', 'book-author', 'book-status',
      'book-rating', 'book-note', 'books-list',
      // Assets + Emergency + Risk Redlines + Rebalance + Yield-to-Life
      'asset-net-worth', 'asset-investable', 'asset-total', 'asset-liability',
      'asset-alloc-bar', 'asset-alloc-legend',
      'emergency-expense-form', 'monthly-fixed-input', 'em-amount-val', 'em-fixed-val', 'em-months-val',
      'btn-toggle-risk-params', 'risk-params-form', 'rp-principal', 'rp-max-loss',
      'rl-principal-status', 'rl-principal-val', 'rl-principal-fill', 'rl-principal-sub',
      'rl-tech-status', 'rl-tech-val', 'rl-tags-list',
      'btn-tpl-balanced', 'btn-tpl-classic', 'btn-toggle-targets-form',
      'asset-targets-form', 'asset-targets-sum', 'btn-save-targets', 'asset-rebalance-list',
      'tgt-cash', 'tgt-fixed_income', 'tgt-equity', 'tgt-crypto', 'tgt-other_asset',
      'yield-rate-form', 'steady-yield-input', 'yl-base-val', 'yl-year-val', 'yl-month-val',
      'asset-form', 'asset-name', 'asset-category', 'asset-currency', 'asset-risk-tag',
      'asset-amount', 'asset-is-emergency', 'asset-note', 'assets-list',
      'fx-usd-input', 'fx-hkd-input', 'fx-save-btn',
      // Notes (闪念)
      'notes-form', 'notes-dim-select', 'notes-content', 'notes-sync-hint',
      'notes-filter-tabs', 'notes-list',
      // Export & Asset Edit Modals
      'vault-export-modal', 'vexp-backdrop', 'vexp-close', 'vexp-range-row', 'vexp-btn-md', 'vexp-btn-json',
      'asset-edit-modal', 'aedit-backdrop', 'aedit-close', 'asset-edit-form',
      'aedit-id', 'aedit-subtitle', 'aedit-amount', 'aedit-risk-tag', 'aedit-is-emergency', 'aedit-note',
    ];
    ids.forEach((id) => { els[id] = $(id); });
  }

  const escapeHtml = (s) => window.AiCore.escapeHtml(s);

  function fmtMoney(amount, currency = 'CNY') {
    if (state.masked) return `${CURRENCY_SYM[currency] || '¥'} ****`;
    const n = Number(amount) || 0;
    const sym = CURRENCY_SYM[currency] || '¥';
    return `${sym}${n.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }

  function fmtMoneyShort(amount) {
    if (state.masked) return '¥****';
    const n = Number(amount) || 0;
    return `¥${Math.round(n).toLocaleString('zh-CN')}`;
  }

  function toCny(amount, currency = 'CNY') {
    return (Number(amount) || 0) * (state.fx[currency] || 1);
  }

  function readSavedToken() {
    return window.AiCore.readToken() || null;
  }

  function clearSavedTokens() {
    state.token = '';
    sessionStorage.removeItem(STORAGE_TOKEN_SESSION);
    localStorage.removeItem(STORAGE_TOKEN_LOCAL);
  }

  async function apiDirect(path, options = {}) {
    if (!state.apiUrl) throw new Error('尚未配置 Cloudflare Worker API 地址');
    const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
    if (state.token) headers.Authorization = `Bearer ${state.token}`;
    const res = await fetch(`${state.apiUrl}${path}`, { ...options, headers });
    const data = await res.json().catch(() => ({}));
    if (res.status === 401) {
      lockVault('会话已过期或口令无效，请重新解锁');
      throw new Error(data.error || '未授权');
    }
    if (!res.ok) throw new Error(data.error || `请求失败 (${res.status})`);
    return data;
  }

  async function cloudWrite(path, method, body, label, dedupeKey = '') {
    if (window.AiCore?.requestOrQueue) {
      return window.AiCore.requestOrQueue(path, { method, body }, { label, dedupeKey });
    }
    return apiDirect(path, { method, body: body !== undefined ? JSON.stringify(body) : undefined });
  }

  function setError(msg) {
    if (!els['vault-login-error']) return;
    els['vault-login-error'].hidden = !msg;
    els['vault-login-error'].textContent = msg || '';
  }

  function updateVaultChrome() {
    const unlocked = state.mode !== 'locked';
    els['vault-lock-screen'].hidden = unlocked;
    els['vault-workspace'].hidden = !unlocked;
    if (unlocked) {
      const isCloud = state.mode === 'cloud';
      els['vault-mode-badge'].textContent = isCloud ? 'D1 云端同步' : '本机隐私模式';
      els['vault-mode-badge'].className = `vault-mode-pill ${isCloud ? 'is-cloud' : 'is-local'}`;
      const local = loadLocalData();
      const hasLocal = local.expenses.length > 0 || local.books.length > 0 || local.assets.length > 0 || local.notes.length > 0;
      els['vault-btn-sync-up'].hidden = !(isCloud && hasLocal);
    }
    if (els['vault-mask-label']) els['vault-mask-label'].textContent = state.masked ? '显示金额' : '金额打码';
    if (els['notes-sync-hint']) {
      els['notes-sync-hint'].textContent = state.mode === 'cloud'
        ? '已解锁云同步 · 支持离线队列与 Markdown 导出'
        : '本机保存模式 · 解锁后可迁至 D1 云端';
    }
  }

  function mergeSettings(raw) {
    return {
      ...DEFAULT_SETTINGS,
      ...(raw && typeof raw === 'object' ? raw : {}),
      stage_goal: {
        ...DEFAULT_SETTINGS.stage_goal,
        ...(raw?.stage_goal && typeof raw.stage_goal === 'object' ? raw.stage_goal : {}),
      },
    };
  }

  async function loadSnapshot() {
    if (state.mode === 'cloud') {
      const snap = await apiDirect(`/api/snapshot?month=${encodeURIComponent(state.month)}`);
      state.budgetLimit = Number(snap.budgetLimit) || 0;
      state.expenses = Array.isArray(snap.expenses) ? snap.expenses : [];
      state.books = Array.isArray(snap.books) ? snap.books : [];
      state.assets = Array.isArray(snap.assets) ? snap.assets : [];
      state.notes = Array.isArray(snap.notes) ? snap.notes : [];
      state.settings = mergeSettings(snap.settings);
      if (snap.settings?.fx_rates && typeof snap.settings.fx_rates === 'object') {
        const usd = Number(snap.settings.fx_rates.USD);
        const hkd = Number(snap.settings.fx_rates.HKD);
        if (Number.isFinite(usd) && usd >= 0.01 && usd <= 1000) state.fx.USD = usd;
        if (Number.isFinite(hkd) && hkd >= 0.01 && hkd <= 1000) state.fx.HKD = hkd;
        try { localStorage.setItem(STORAGE_FX_KEY, JSON.stringify({ USD: state.fx.USD, HKD: state.fx.HKD })); } catch (_) {}
      }
      state.assetTargets = snap.assetTargets && Object.keys(snap.assetTargets).length > 0
        ? { cash: 0, fixed_income: 0, equity: 0, crypto: 0, other_asset: 0, ...snap.assetTargets }
        : { ...DEFAULT_TARGETS };
      window.dispatchEvent(new CustomEvent('aiweb:vault-snapshot-loaded', {
        detail: {
          settings: state.settings,
          weeklyReviews: snap.weeklyReviews || [],
          feedback: snap.feedback || [],
        },
      }));
    } else if (state.mode === 'local') {
      const local = loadLocalData();
      state.budgetLimit = Number(local.budgets[state.month]) || 0;
      state.expenses = local.expenses.filter((e) => e.month === state.month).sort((a, b) => (b.date || '').localeCompare(a.date || ''));
      state.books = [...local.books].sort((a, b) => (b.updated_at || '').localeCompare(a.updated_at || ''));
      state.assets = [...local.assets];
      state.notes = [...local.notes].sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''));
      state.settings = mergeSettings(local.settings);
      state.assetTargets = local.assetTargets && Object.keys(local.assetTargets).length > 0
        ? { cash: 0, fixed_income: 0, equity: 0, crypto: 0, other_asset: 0, ...local.assetTargets }
        : { ...DEFAULT_TARGETS };
    }
    renderAllSubViews();
    if (state.subTab === 'books') loadBookRecommendations({ force: false });
    window.AiCore?.refreshCockpit?.();
  }

  function lockVault(reasonMsg = '') {
    clearSavedTokens();
    state.mode = 'locked';
    state.expenses = [];
    state.books = [];
    state.bookRecs = [];
    state.bookRecsLoaded = false;
    state.assets = [];
    state.notes = [];
    state.budgetLimit = 0;
    if (els['vault-passcode']) els['vault-passcode'].value = '';
    setError(reasonMsg);
    updateVaultChrome();
    window.dispatchEvent(new CustomEvent('aiweb:vault-auth-changed', { detail: { unlocked: false } }));
    window.AiCore?.refreshCockpit?.();
  }

  async function unlockCloud(apiUrl, passcode, remember) {
    setError('');
    const cleanUrl = apiUrl.trim().replace(/\/+$/, '');
    if (!cleanUrl || !/^https?:\/\//i.test(cleanUrl)) {
      setError('请填写有效的 API 地址');
      return;
    }
    if (!passcode) {
      setError('请输入解锁口令');
      return;
    }
    els['vault-btn-unlock'].disabled = true;
    els['vault-btn-unlock'].textContent = '验证中...';
    try {
      state.apiUrl = cleanUrl;
      localStorage.setItem(STORAGE_API_URL, cleanUrl);
      const res = await apiDirect('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ passcode, remember }),
      });
      state.token = res.token;
      const storeVal = JSON.stringify({ token: res.token, expiresAt: res.expiresAt });
      if (remember) localStorage.setItem(STORAGE_TOKEN_LOCAL, storeVal);
      else sessionStorage.setItem(STORAGE_TOKEN_SESSION, storeVal);
      state.mode = 'cloud';
      updateVaultChrome();
      window.dispatchEvent(new CustomEvent('aiweb:vault-auth-changed', { detail: { unlocked: true } }));
      await loadSnapshot();
    } catch (err) {
      setError(err.message || '连接失败，请检查地址与口令');
    } finally {
      els['vault-btn-unlock'].disabled = false;
      els['vault-btn-unlock'].textContent = '解锁云端数据';
    }
  }

  async function enterLocalMode() {
    setError('');
    state.mode = 'local';
    updateVaultChrome();
    await loadSnapshot();
  }

  // =========================================================================
  // Settings Helper
  // =========================================================================

  async function saveSettingsPatch(patch) {
    state.settings = mergeSettings({ ...state.settings, ...patch });
    if (state.mode === 'cloud') {
      await cloudWrite('/api/settings', 'PUT', { settings: patch }, '更新个人配置', `set_${Object.keys(patch).sort().join('_')}`);
    } else if (state.mode === 'local') {
      const local = loadLocalData();
      local.settings = state.settings;
      saveLocalData(local);
    }
    renderAllSubViews();
    window.AiCore?.refreshCockpit?.();
  }

  // =========================================================================
  // Renderers: Budget, Books, Assets, Notes
  // =========================================================================

  function renderAllSubViews() {
    renderBudgetView();
    renderBooksView();
    renderAssetsView();
    renderNotesView();
  }

  function renderBudgetView() {
    const spent = state.expenses.reduce((acc, e) => acc + (Number(e.amount) || 0), 0);

    els['budget-month-label'].textContent = state.month;
    els['budget-limit-input'].value = state.budgetLimit > 0 ? String(state.budgetLimit) : '';

    const limit = state.budgetLimit;
    const left = limit - spent;
    const pct = limit > 0 ? (spent / limit) * 100 : 0;
    els['budget-limit-val'].textContent = limit > 0 ? fmtMoney(limit) : '未设置';
    els['budget-spent-val'].textContent = fmtMoney(spent);
    els['budget-left-val'].textContent = limit > 0 ? fmtMoney(left) : '--';
    els['budget-left-val'].className = `vault-kpi-val tabular ${limit > 0 && left < 0 ? 'is-up' : ''}`;
    els['budget-pct-label'].textContent = limit > 0 ? `已使用 ${pct.toFixed(1)}%` : '设置本月预算后自动跟踪进度';
    els['budget-bar-fill'].style.width = `${Math.min(100, Math.max(0, pct))}%`;
    els['budget-bar-fill'].className = `vault-progress-fill ${pct >= 100 ? 'is-over' : pct >= 80 ? 'is-warn' : ''}`;

    const catTotals = {};
    state.expenses.forEach((e) => {
      const k = EXPENSE_CATEGORIES[e.category] ? e.category : 'other';
      catTotals[k] = (catTotals[k] || 0) + (Number(e.amount) || 0);
    });
    const catEntries = Object.entries(catTotals).sort((a, b) => b[1] - a[1]);
    els['budget-cat-bars'].innerHTML = catEntries.length === 0
      ? '<div class="vault-empty-inline">本月暂无消费分类统计</div>'
      : catEntries.map(([k, val]) => {
          const meta = EXPENSE_CATEGORIES[k];
          const share = spent > 0 ? (val / spent) * 100 : 0;
          return `
            <div class="cat-stat-row tabular">
              <span class="cat-dot-label"><i style="background:${meta.color}"></i>${meta.label}</span>
              <div class="cat-mini-track"><div style="width:${share.toFixed(1)}%;background:${meta.color}"></div></div>
              <span class="cat-amount">${fmtMoney(val)}</span>
            </div>`;
        }).join('');

    els['expense-list'].innerHTML = state.expenses.length === 0
      ? (window.AiCore?.emptyStateHtml
          ? window.AiCore.emptyStateHtml('本月暂无消费记录，上方可快速记一笔', { tag: 'li', className: 'event-empty calm-empty' })
          : '<li class="event-empty">本月暂无消费记录，上方可快速记一笔</li>')
      : state.expenses.map((e) => {
          const meta = EXPENSE_CATEGORIES[e.category] || EXPENSE_CATEGORIES.other;
          return `
            <li class="vault-row" data-exp-id="${escapeHtml(e.id)}">
              <div class="vault-row-main">
                <span class="vault-cat-chip" style="color:${meta.color};border-color:${meta.color}44;background:${meta.color}18">${meta.label}</span>
                <div class="vault-row-text">
                  <strong>${escapeHtml(e.title)}</strong>
                  <span class="vault-row-sub tabular">${escapeHtml(e.date)}${e.note ? ' · ' + escapeHtml(e.note) : ''}</span>
                </div>
              </div>
              <div class="vault-row-right tabular">
                <span class="vault-row-amt">-${fmtMoney(e.amount)}</span>
                <button class="event-del" type="button" data-del-exp="${escapeHtml(e.id)}" aria-label="删除记录">×</button>
              </div>
            </li>`;
        }).join('');

    // Stage goal budget calculator
    const sg = state.settings.stage_goal || {};
    if (els['stage-goal-form']) els['stage-goal-form'].hidden = !state.stageGoalEditorOpen;
    if (els['sg-name']) els['sg-name'].value = sg.name || '';
    if (els['sg-date']) els['sg-date'].value = sg.target_date || '';
    if (els['sg-target']) els['sg-target'].value = sg.target_amount ? String(sg.target_amount) : '';
    if (els['sg-saved']) els['sg-saved'].value = sg.saved_amount ? String(sg.saved_amount) : '';
    if (els['stage-goal-summary']) {
      const targetAmt = Number(sg.target_amount) || 0;
      const savedAmt = Number(sg.saved_amount) || 0;
      if (!sg.name && targetAmt <= 0) {
        els['stage-goal-summary'].textContent = '暂未设定阶段目标，点击「编辑目标」自由配置。';
      } else {
        const gap = Math.max(0, targetAmt - savedAmt);
        let timeTxt = '';
        let monthlyNeedTxt = '';
        if (sg.target_date) {
          const daysLeft = Math.ceil((new Date(`${sg.target_date}T00:00:00`) - new Date(`${today}T00:00:00`)) / 86400000);
          timeTxt = daysLeft > 0 ? `距目标日剩余 ${daysLeft} 天` : '已到目标日';
          if (daysLeft > 0 && gap > 0) {
            const months = Math.max(1, daysLeft / 30.4);
            monthlyNeedTxt = ` · 参考月增预留 ${fmtMoneyShort(gap / months)}/月`;
          }
        }
        els['stage-goal-summary'].innerHTML =
          `<strong>${escapeHtml(sg.name || '阶段目标')}</strong>：目标 ${fmtMoneyShort(targetAmt)} / 已备 ${fmtMoneyShort(savedAmt)} / 差额 <strong>${fmtMoneyShort(gap)}</strong>${timeTxt ? `（${timeTxt}${monthlyNeedTxt}）` : ''}`;
      }
    }
  }

  function countDoneBooksThisYear() {
    const yr = String(new Date().getFullYear());
    return state.books.filter((b) => b.status === 'done' && String(b.updated_at || '').startsWith(yr)).length;
  }

  const LOCAL_BOOK_REC_POOL = [
    { title: '金钱心理学', author: '摩根·豪泽尔', tag: '投资', reason: '讲透情绪、耐心与运气如何左右长期财富结果，帮人在波动中保持定力。' },
    { title: '穷查理宝典', author: '彼得·考夫曼', tag: '思维', reason: '系统梳理多元思维模型与反向思考，适合反复翻阅来校准关键决策。' },
    { title: '置身事内', author: '兰小欢', tag: '历史', reason: '平实拆解地方政府与宏观经济互动，理解中国资产周期的底色。' },
    { title: '思考，快与慢', author: '丹尼尔·卡尼曼', tag: '思维', reason: '拆解直觉与理性的常见偏差，识别日常判断和交易里的认知陷阱。' },
    { title: '原则', author: '瑞·达利欧', tag: '思维', reason: '把个人复盘与系统决策写得具体可操作，很适合搭配周复盘。' },
    { title: '芯片战争', author: '克里斯·米勒', tag: 'AI科技', reason: '讲清半导体产业链演变，有助于理解 AI 算力背后的约束。' },
    { title: 'AI 3.0', author: '梅拉妮·米歇尔', tag: 'AI科技', reason: '冷静分析机器学习能力边界与幻觉根源，不制造焦虑。' },
    { title: '纳瓦尔宝典', author: '埃里克·乔根森', tag: '生活', reason: '聚焦杠杆、专长与内心平静，短篇结构适合通勤随手读几页。' },
    { title: '被讨厌的勇气', author: '岸见一郎 / 古贺史健', tag: '生活', reason: '对话形式讲透课题分离，减轻日常社交与工作中的内耗。' },
    { title: '深度工作', author: '卡尔·纽波特', tag: '思维', reason: '在碎片通知时代重建单线程专注力，提供可落地的保护策略。' },
    { title: '原子习惯', author: '詹姆斯·克利尔', tag: '生活', reason: '把习惯拆成微小提示与反馈，用系统代替脆弱的意志力。' },
    { title: '聪明的投资者', author: '本杰明·格雷厄姆', tag: '投资', reason: '安全边际与“市场先生”两大隐喻依然是逆向风控的压舱石。' },
  ];

  function normBookTitle(t) {
    return String(t || '').replace(/[《》「」『』"'“”‘’]/g, '').replace(/\s+/g, '').toLowerCase();
  }

  function isBookOwned(title) {
    const norm = normBookTitle(title);
    return state.books.some((b) => normBookTitle(b.title) === norm);
  }

  function pickLocalBookRecs(seedOffset = 0) {
    const today = todayStr();
    let h = 2166136261;
    for (let i = 0; i < today.length; i++) {
      h ^= today.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    const filtered = LOCAL_BOOK_REC_POOL.filter((b) => !isBookOwned(b.title));
    const pool = filtered.length >= 3 ? filtered : LOCAL_BOOK_REC_POOL;
    const start = ((h >>> 0) + seedOffset * 3) % pool.length;
    return [0, 1, 2].map((i) => ({ ...pool[(start + i) % pool.length] }));
  }

  function renderBookRecs() {
    if (!els['book-recs-list']) return;
    if (els['btn-book-recs-refresh']) {
      els['btn-book-recs-refresh'].disabled = state.bookRecsLoading;
      els['btn-book-recs-refresh'].textContent = state.bookRecsLoading ? '加载中…' : '换一批';
    }
    if (els['book-recs-date']) {
      els['book-recs-date'].textContent = state.bookRecsDate ? `${state.bookRecsDate} 更新` : '今日精选';
    }
    if (state.bookRecsLoading && state.bookRecs.length === 0) {
      els['book-recs-list'].innerHTML = '<div class="book-recs-loading">正在为你挑选今日书单…</div>';
      return;
    }
    if (state.bookRecs.length === 0) {
      els['book-recs-list'].innerHTML = '<div class="book-recs-loading">暂无推荐，点击右上角「换一批」获取</div>';
      return;
    }
    els['book-recs-list'].innerHTML = state.bookRecs.map((b, idx) => {
      const owned = isBookOwned(b.title);
      return `
        <article class="book-rec-item">
          <div class="book-rec-top">
            <span class="book-rec-tag">${escapeHtml(b.tag || '思维')}</span>
            <span class="book-rec-author">${escapeHtml(b.author || '')}</span>
          </div>
          <h4 class="book-rec-title">《${escapeHtml(b.title)}》</h4>
          <p class="book-rec-reason">${escapeHtml(b.reason || '')}</p>
          <button type="button" class="chip-btn book-rec-btn ${owned ? 'is-owned' : 'accent-chip'}" data-collect-rec="${idx}" ${owned ? 'disabled' : ''}>
            ${owned ? '✓ 已在书单' : '+ 收藏到想读'}
          </button>
        </article>`;
    }).join('');
  }

  async function loadBookRecommendations({ force = false } = {}) {
    if (state.mode === 'locked' || state.bookRecsLoading) return;
    if (!force && state.bookRecsLoaded && state.bookRecs.length > 0 && state.bookRecsDate === todayStr()) {
      renderBookRecs();
      return;
    }
    state.bookRecsLoading = true;
    renderBookRecs();
    try {
      if (state.mode === 'cloud') {
        const res = await apiDirect(`/api/books/recommendations${force ? '?refresh=1' : ''}`);
        state.bookRecs = Array.isArray(res.books) ? res.books.slice(0, 3) : [];
        state.bookRecsDate = res.date || todayStr();
        state.bookRecsLoaded = true;
      } else {
        if (force) state.bookRecsSeed += 1;
        state.bookRecs = pickLocalBookRecs(state.bookRecsSeed);
        state.bookRecsDate = todayStr();
        state.bookRecsLoaded = true;
      }
    } catch (err) {
      if (state.bookRecs.length === 0) {
        state.bookRecs = pickLocalBookRecs(state.bookRecsSeed);
        state.bookRecsDate = todayStr();
      }
      window.AiCore?.showGlobalToast?.(err?.message || '拉取每日推荐失败，已展示精选备选', true);
    } finally {
      state.bookRecsLoading = false;
      renderBookRecs();
    }
  }

  async function collectRecommendedBook(idx) {
    const item = state.bookRecs[idx];
    if (!item || isBookOwned(item.title)) return;
    await addBook({
      title: item.title,
      author: item.author || '',
      status: 'want',
      progress: 0,
      rating: 0,
      note: item.reason ? `每日推荐：${item.reason}` : '每日推荐收藏',
    });
    window.AiCore?.showGlobalToast?.(`已将《${item.title}》加入想读书单`);
    renderBookRecs();
  }

  function renderBooksView() {
    const counts = { total: state.books.length, reading: 0, done: 0, want: 0 };
    state.books.forEach((b) => { if (counts[b.status] !== undefined) counts[b.status]++; });
    els['books-stat-total'].textContent = String(counts.total);
    els['books-stat-reading'].textContent = String(counts.reading);
    els['books-stat-done'].textContent = String(counts.done);
    els['books-stat-want'].textContent = String(counts.want);

    const goal = Math.max(1, Number(state.settings.reading_year_goal) || 12);
    const doneThisYr = countDoneBooksThisYear();
    const yrPct = Math.min(100, Math.round((doneThisYr / goal) * 100));
    if (els['reading-year-title']) els['reading-year-title'].textContent = `${new Date().getFullYear()} 年度阅读刻度`;
    if (els['reading-goal-input']) els['reading-goal-input'].value = String(goal);
    if (els['reading-year-label']) els['reading-year-label'].textContent = `今年已读 ${doneThisYr} / ${goal} 本（${yrPct}%）`;
    if (els['reading-year-fill']) els['reading-year-fill'].style.width = `${yrPct}%`;

    const q = state.bookQuery.trim().toLowerCase();
    const filtered = state.books.filter((b) => {
      if (state.bookFilter !== 'all' && b.status !== state.bookFilter) return false;
      if (q && !(`${b.title} ${b.author} ${b.note}`).toLowerCase().includes(q)) return false;
      return true;
    });
    if (filtered.length === 0) {
      els['books-list'].innerHTML = window.AiCore?.emptyStateHtml
        ? window.AiCore.emptyStateHtml('当前筛选下暂无书籍记录', { className: 'event-empty calm-empty' })
        : '<div class="event-empty">当前筛选下暂无书籍记录</div>';
      renderBookRecs();
      return;
    }
    els['books-list'].innerHTML = filtered.map((b) => {
      const st = BOOK_STATUSES[b.status] || BOOK_STATUSES.want;
      const stars = b.rating > 0 ? '★'.repeat(b.rating) + '☆'.repeat(5 - b.rating) : '未评分';
      const prog = Number(b.progress) || 0;
      return `
        <article class="book-card" data-book-id="${escapeHtml(b.id)}">
          <div class="book-card-head">
            <div class="book-title-wrap">
              <h4>${escapeHtml(b.title)}</h4>
              <span class="book-author">${escapeHtml(b.author || '未知作者')} · <span class="book-stars">${stars}</span></span>
            </div>
            <div class="book-head-actions">
              <select class="book-status-sel ${st.cls}" data-book-status="${escapeHtml(b.id)}" aria-label="切换阅读状态">
                <option value="want" ${b.status === 'want' ? 'selected' : ''}>想读</option>
                <option value="reading" ${b.status === 'reading' ? 'selected' : ''}>在读</option>
                <option value="done" ${b.status === 'done' ? 'selected' : ''}>已读</option>
              </select>
              <button class="event-del" type="button" data-del-book="${escapeHtml(b.id)}" aria-label="删除书籍">×</button>
            </div>
          </div>
          <div class="book-prog-row tabular">
            <span>进度 ${prog}%</span>
            <input type="range" min="0" max="100" step="5" value="${prog}" data-book-prog="${escapeHtml(b.id)}" aria-label="阅读进度" />
          </div>
          ${b.note ? `<p class="book-note">${escapeHtml(b.note)}</p>` : ''}
        </article>`;
    }).join('');
    renderBookRecs();
  }

  function syncTargetInputs() {
    TARGET_CAT_KEYS.forEach((k) => {
      const el = els[`tgt-${k}`];
      if (el) el.value = String(Number(state.assetTargets?.[k]) || 0);
    });
    updateTargetSumLabel();
  }

  function updateTargetSumLabel() {
    if (!els['asset-targets-sum']) return 0;
    let sum = 0;
    TARGET_CAT_KEYS.forEach((k) => {
      const v = Number(els[`tgt-${k}`]?.value || 0);
      if (Number.isFinite(v)) sum += v;
    });
    const ok = Math.abs(sum - 100) <= 0.05;
    els['asset-targets-sum'].textContent = `合计 ${sum.toFixed(1)}%${ok ? ' ✓' : '（需等于 100%）'}`;
    els['asset-targets-sum'].className = `rebalance-sum tabular ${ok ? 'is-ok' : 'is-err'}`;
    return sum;
  }

  function renderRebalanceDashboard(allocMap, investableCny) {
    if (!els['asset-rebalance-list']) return;
    if (els['asset-targets-form']) els['asset-targets-form'].hidden = !state.targetsEditorOpen;
    syncTargetInputs();

    els['asset-rebalance-list'].innerHTML = TARGET_CAT_KEYS.map((k) => {
      const meta = ASSET_CATEGORIES[k] || ASSET_CATEGORIES.other_asset;
      const curVal = allocMap[k] || 0;
      const curPct = investableCny > 0 ? (curVal / investableCny) * 100 : 0;
      const tgtPct = Number(state.assetTargets?.[k]) || 0;
      const devPct = curPct - tgtPct;
      const diffCny = investableCny > 0 ? ((tgtPct - curPct) / 100) * investableCny : 0;
      const absDiff = Math.abs(diffCny);
      let actionText = '等待录入可投资产';
      let actionCls = 'rb-flat';
      if (investableCny > 0) {
        if (Math.abs(devPct) < 1.0 && absDiff < 500) { actionText = '基本达标'; actionCls = 'rb-ok'; }
        else if (diffCny > 0) { actionText = `需补充 ${fmtMoneyShort(absDiff)}`; actionCls = 'rb-buy'; }
        else { actionText = `需减持 ${fmtMoneyShort(absDiff)}`; actionCls = 'rb-sell'; }
      }
      const maxBar = Math.max(curPct, tgtPct, 1);
      const curW = Math.min(100, (curPct / Math.max(maxBar, 60)) * 100);
      const tgtPos = Math.min(100, (tgtPct / Math.max(maxBar, 60)) * 100);
      return `
        <div class="rebalance-row">
          <div class="rebalance-row-top tabular">
            <span class="rb-name"><i style="background:${meta.color}"></i>${meta.label}</span>
            <span class="rb-pct">当前 <strong>${curPct.toFixed(1)}%</strong> / 目标 ${tgtPct.toFixed(0)}%</span>
            <span class="rb-dev ${devPct > 1 ? 'is-high' : devPct < -1 ? 'is-low' : ''}">${devPct >= 0 ? '+' : ''}${devPct.toFixed(1)}pp</span>
            <span class="rb-action ${actionCls}">${actionText}</span>
          </div>
          <div class="rebalance-bar-track" aria-hidden="true">
            <div class="rebalance-bar-actual" style="width:${curW.toFixed(1)}%;background:${meta.color}"></div>
            <div class="rebalance-bar-target" style="left:${tgtPos.toFixed(1)}%"></div>
          </div>
        </div>`;
    }).join('');
  }

  function renderAssetsView() {
    els['fx-usd-input'].value = String(state.fx.USD);
    els['fx-hkd-input'].value = String(state.fx.HKD);

    let totalAssetCny = 0;
    let totalLiabCny = 0;
    let emergencyCny = 0;
    let investableCny = 0;
    let equityCny = 0;
    let steadyBaseCny = 0;
    const allocMap = {};
    const riskTagMap = {};

    state.assets.forEach((a) => {
      const meta = ASSET_CATEGORIES[a.category] || ASSET_CATEGORIES.other_asset;
      const cnyVal = toCny(a.amount, a.currency);
      if (meta.isLiability) {
        totalLiabCny += cnyVal;
      } else {
        totalAssetCny += cnyVal;
        if (Number(a.is_emergency) === 1) {
          emergencyCny += cnyVal;
        } else {
          investableCny += cnyVal;
          allocMap[a.category] = (allocMap[a.category] || 0) + cnyVal;
          if (a.category === 'equity' || a.category === 'crypto') equityCny += cnyVal;
          const rTag = RISK_TAGS[a.risk_tag] ? a.risk_tag : 'other';
          riskTagMap[rTag] = (riskTagMap[rTag] || 0) + cnyVal;
          if (a.category === 'fixed_income' || rTag === 'pure_bond') steadyBaseCny += cnyVal;
        }
      }
    });

    const netWorth = totalAssetCny - totalLiabCny;
    els['asset-net-worth'].textContent = fmtMoney(netWorth, 'CNY');
    if (els['asset-investable']) els['asset-investable'].textContent = fmtMoney(investableCny, 'CNY');
    els['asset-total'].textContent = fmtMoney(totalAssetCny, 'CNY');
    els['asset-liability'].textContent = `负债 ${fmtMoney(totalLiabCny, 'CNY')}`;

    // Isolated Emergency Fund
    const fixedExp = Math.max(0, Number(state.settings.monthly_fixed_expense) || 0);
    if (els['monthly-fixed-input']) els['monthly-fixed-input'].value = fixedExp > 0 ? String(fixedExp) : '';
    if (els['em-amount-val']) els['em-amount-val'].textContent = fmtMoney(emergencyCny, 'CNY');
    if (els['em-fixed-val']) els['em-fixed-val'].textContent = fixedExp > 0 ? fmtMoneyShort(fixedExp) : '未设置';
    if (els['em-months-val']) {
      els['em-months-val'].textContent = fixedExp > 0 ? `${(emergencyCny / fixedExp).toFixed(1)} 个月` : '--';
    }

    // Risk Redline ①: Principal cushion
    const principal = Math.max(0, Number(state.settings.invest_principal) || 0);
    const maxLossPct = Math.max(1, Math.min(80, Number(state.settings.max_loss_pct) || 20));
    if (els['risk-params-form']) els['risk-params-form'].hidden = !state.riskParamsOpen;
    if (els['rp-principal']) els['rp-principal'].value = principal > 0 ? String(principal) : '';
    if (els['rp-max-loss']) els['rp-max-loss'].value = String(maxLossPct);
    if (els['rl-principal-val']) {
      if (principal > 0) {
        const pnl = investableCny - principal;
        const pnlPct = (pnl / principal) * 100;
        const floorVal = principal * (1 - maxLossPct / 100);
        const cushion = investableCny - floorVal;
        const usedRatio = Math.max(0, Math.min(100, pnl < 0 ? ((-pnlPct) / maxLossPct) * 100 : 0));
        els['rl-principal-val'].textContent = `${state.masked ? '¥****' : `${pnl >= 0 ? '+' : ''}${Math.round(pnl).toLocaleString('zh-CN')}`} (${pnlPct >= 0 ? '+' : ''}${pnlPct.toFixed(1)}%)`;
        els['rl-principal-fill'].style.width = `${usedRatio.toFixed(1)}%`;
        els['rl-principal-fill'].className = `vault-progress-fill ${usedRatio >= 80 ? 'is-over' : usedRatio >= 50 ? 'is-warn' : ''}`;
        els['rl-principal-status'].textContent = cushion <= 0 ? '触及红线' : usedRatio >= 50 ? '留意回撤' : '安全区间';
        els['rl-principal-sub'].textContent = `红线值 ${fmtMoneyShort(floorVal)}（-${maxLossPct}%） · 剩余安全垫 ${fmtMoneyShort(Math.max(0, cushion))}`;
      } else {
        els['rl-principal-val'].textContent = '未设基准';
        els['rl-principal-fill'].style.width = '0%';
        els['rl-principal-status'].textContent = '待配置';
        els['rl-principal-sub'].textContent = '填入「分析本金基准」后自动计算相对盈亏与剩余容忍空间。';
      }
    }

    // Risk Redline ②: Correlated Exposure (highlighting 科技关联)
    const techVal = riskTagMap.tech_corr || 0;
    const techOfTotal = investableCny > 0 ? (techVal / investableCny) * 100 : 0;
    const techOfEq = equityCny > 0 ? (techVal / equityCny) * 100 : 0;
    if (els['rl-tech-val']) {
      els['rl-tech-val'].textContent = `科技关联 ${techOfTotal.toFixed(1)}%（占权益 ${techOfEq.toFixed(1)}%）`;
    }
    if (els['rl-tech-status']) {
      els['rl-tech-status'].textContent = techOfTotal >= 35 ? '偏集中' : techOfTotal >= 20 ? '适中' : '分散';
      els['rl-tech-status'].className = `redline-status ${techOfTotal >= 35 ? 'is-warn' : techOfTotal >= 20 ? 'is-caution' : 'is-ok'}`;
    }
    if (els['rl-tags-list']) {
      const entries = Object.entries(riskTagMap).sort((a, b) => b[1] - a[1]);
      els['rl-tags-list'].innerHTML = entries.length === 0
        ? '<span class="panel-sub">录入带风险标签的可投资产后自动合并计算</span>'
        : entries.map(([k, val]) => {
            const tm = RISK_TAGS[k] || RISK_TAGS.other;
            const p = investableCny > 0 ? (val / investableCny) * 100 : 0;
            return `<span class="risk-tag-chip"><i style="background:${tm.color}"></i>${tm.label} ${p.toFixed(1)}%</span>`;
          }).join('');
    }

    // Steady yield to life calculator
    const yieldPct = Math.max(0, Math.min(20, Number(state.settings.steady_yield_pct) ?? 5));
    if (els['steady-yield-input']) els['steady-yield-input'].value = String(yieldPct);
    const annualYield = steadyBaseCny * (yieldPct / 100);
    if (els['yl-base-val']) els['yl-base-val'].textContent = fmtMoney(steadyBaseCny, 'CNY');
    if (els['yl-year-val']) els['yl-year-val'].textContent = fmtMoney(annualYield, 'CNY');
    if (els['yl-month-val']) els['yl-month-val'].textContent = fmtMoney(annualYield / 12, 'CNY');

    // Allocation bar (investable)
    const allocEntries = Object.entries(allocMap).sort((a, b) => b[1] - a[1]);
    if (investableCny <= 0 || allocEntries.length === 0) {
      els['asset-alloc-bar'].innerHTML = '<div style="width:100%;background:var(--bg-subtle)"></div>';
      els['asset-alloc-legend'].innerHTML = '<span class="panel-sub">录入可投资产项后自动生成配置占比</span>';
    } else {
      els['asset-alloc-bar'].innerHTML = allocEntries.map(([k, val]) => {
        const meta = ASSET_CATEGORIES[k] || ASSET_CATEGORIES.other_asset;
        return `<div style="width:${((val / investableCny) * 100).toFixed(2)}%;background:${meta.color}"></div>`;
      }).join('');
      els['asset-alloc-legend'].innerHTML = allocEntries.map(([k, val]) => {
        const meta = ASSET_CATEGORIES[k] || ASSET_CATEGORIES.other_asset;
        return `<span class="alloc-chip tabular"><i style="background:${meta.color}"></i>${meta.label} ${((val / investableCny) * 100).toFixed(1)}%</span>`;
      }).join('');
    }

    renderRebalanceDashboard(allocMap, investableCny);

    els['assets-list'].innerHTML = state.assets.length === 0
      ? (window.AiCore?.emptyStateHtml
          ? window.AiCore.emptyStateHtml('暂无资产或负债条目，可在上方录入', { tag: 'li', className: 'event-empty calm-empty' })
          : '<li class="event-empty">暂无资产或负债条目，可在上方录入</li>')
      : state.assets.map((a) => {
          const meta = ASSET_CATEGORIES[a.category] || ASSET_CATEGORIES.other_asset;
          const rMeta = RISK_TAGS[a.risk_tag] || RISK_TAGS.other;
          const cnyVal = toCny(a.amount, a.currency);
          const showConv = a.currency && a.currency !== 'CNY';
          const badges = [
            Number(a.is_emergency) === 1 ? '<span class="asset-mini-badge is-em">保障金</span>' : '',
            !meta.isLiability && a.risk_tag && a.risk_tag !== 'other' ? `<span class="asset-mini-badge">${rMeta.label}</span>` : '',
          ].join('');
          return `
            <li class="vault-row" data-asset-id="${escapeHtml(a.id)}">
              <div class="vault-row-main">
                <span class="vault-cat-chip" style="color:${meta.color};border-color:${meta.color}44;background:${meta.color}18">${meta.label}</span>
                <div class="vault-row-text">
                  <strong>${escapeHtml(a.name)} ${badges}</strong>
                  <span class="vault-row-sub tabular">${showConv ? `折合 ${fmtMoney(cnyVal, 'CNY')}` : '人民币账户'}${a.note ? ' · ' + escapeHtml(a.note) : ''}</span>
                </div>
              </div>
              <div class="vault-row-right tabular">
                <span class="vault-row-amt ${meta.isLiability ? 'is-down' : ''}">${meta.isLiability ? '-' : ''}${fmtMoney(a.amount, a.currency)}</span>
                <button class="chip-btn mini-edit-btn" type="button" data-edit-asset="${escapeHtml(a.id)}">改</button>
                <button class="event-del" type="button" data-del-asset="${escapeHtml(a.id)}" aria-label="删除资产">×</button>
              </div>
            </li>`;
        }).join('');
  }

  function renderNotesView() {
    if (!els['notes-list']) return;
    const filtered = state.notes.filter((n) => state.noteFilter === 'all' || n.dimension === state.noteFilter);
    if (filtered.length === 0) {
      els['notes-list'].innerHTML = window.AiCore?.emptyStateHtml
        ? window.AiCore.emptyStateHtml('暂无闪念记录，上方可随时记下一句话灵感', { className: 'event-empty calm-empty' })
        : '<div class="event-empty">暂无闪念记录，上方可随时记下一句话灵感</div>';
      return;
    }
    els['notes-list'].innerHTML = filtered.map((n) => {
      const dm = NOTE_DIMS[n.dimension] || NOTE_DIMS.growth_ai;
      return `
        <article class="note-card" data-note-id="${escapeHtml(n.id)}">
          <div class="note-card-head">
            <span class="note-dim-badge ${dm.cls}">${dm.label}</span>
            <span class="note-time tabular">${escapeHtml(window.AiCore?.formatBeijingShort?.(n.created_at) || String(n.created_at || '').slice(0, 16))}</span>
            <button type="button" class="event-del" data-del-note="${escapeHtml(n.id)}" aria-label="删除闪念">×</button>
          </div>
          <p class="note-content">${escapeHtml(n.content)}</p>
        </article>`;
    }).join('');
  }

  // =========================================================================
  // Mutations (Optimistic + Offline-First Queue)
  // =========================================================================

  async function saveAssetTargets(nextTargets) {
    let sum = 0;
    const clean = {};
    TARGET_CAT_KEYS.forEach((k) => {
      const val = Math.max(0, Math.min(100, Number(nextTargets[k]) || 0));
      clean[k] = Math.round(val * 100) / 100;
      sum += clean[k];
    });
    if (Math.abs(sum - 100) > 0.05) {
      window.AiCore?.showGlobalToast?.(`目标比例总和需等于 100%（当前 ${sum.toFixed(1)}%）`, true);
      return;
    }
    state.assetTargets = clean;
    state.targetsEditorOpen = false;
    renderAssetsView();
    if (state.mode === 'cloud') {
      await cloudWrite('/api/asset-targets', 'PUT', { targets: clean }, '保存目标配比', 'asset_targets');
    } else {
      const local = loadLocalData();
      local.assetTargets = clean;
      saveLocalData(local);
    }
  }

  async function saveBudgetLimit(limitAmount) {
    state.budgetLimit = limitAmount;
    renderBudgetView();
    if (state.mode === 'cloud') {
      await cloudWrite(`/api/budgets/${encodeURIComponent(state.month)}`, 'PUT', { limit_amount: limitAmount }, '保存月预算', `budget_${state.month}`);
    } else {
      const local = loadLocalData();
      local.budgets[state.month] = limitAmount;
      saveLocalData(local);
    }
  }

  async function addExpense(payload) {
    const item = { id: genId('exp'), month: payload.date.slice(0, 7), ...payload, created_at: new Date().toISOString() };
    if (item.month === state.month) state.expenses.unshift(item);
    state.expenses.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    renderBudgetView();
    window.AiCore?.refreshCockpit?.();
    if (state.mode === 'cloud') {
      await cloudWrite('/api/expenses', 'POST', item, '记录消费');
    } else {
      const local = loadLocalData();
      local.expenses.unshift(item);
      saveLocalData(local);
    }
  }

  async function deleteExpense(id) {
    state.expenses = state.expenses.filter((e) => e.id !== id);
    renderBudgetView();
    window.AiCore?.refreshCockpit?.();
    if (state.mode === 'cloud') {
      await cloudWrite(`/api/expenses/${encodeURIComponent(id)}`, 'DELETE', undefined, '删除消费');
    } else {
      const local = loadLocalData();
      local.expenses = local.expenses.filter((e) => e.id !== id);
      saveLocalData(local);
    }
  }

  async function addBook(payload) {
    const item = { id: genId('bk'), ...payload, progress: payload.status === 'done' ? 100 : 0, updated_at: new Date().toISOString() };
    state.books.unshift(item);
    renderBooksView();
    window.AiCore?.refreshCockpit?.();
    if (state.mode === 'cloud') {
      await cloudWrite('/api/books', 'POST', item, '添加书目');
    } else {
      const local = loadLocalData();
      local.books.unshift(item);
      saveLocalData(local);
    }
  }

  async function updateBook(id, patch) {
    const nowIso = new Date().toISOString();
    state.books = state.books.map((b) => (b.id === id ? { ...b, ...patch, updated_at: nowIso } : b));
    renderBooksView();
    window.AiCore?.refreshCockpit?.();
    if (state.mode === 'cloud') {
      await cloudWrite(`/api/books/${encodeURIComponent(id)}`, 'PUT', patch, '更新书目进度', `bk_${id}`);
    } else {
      const local = loadLocalData();
      local.books = local.books.map((b) => (b.id === id ? { ...b, ...patch, updated_at: nowIso } : b));
      saveLocalData(local);
    }
  }

  async function deleteBook(id) {
    state.books = state.books.filter((b) => b.id !== id);
    renderBooksView();
    window.AiCore?.refreshCockpit?.();
    if (state.mode === 'cloud') {
      await cloudWrite(`/api/books/${encodeURIComponent(id)}`, 'DELETE', undefined, '删除书目');
    } else {
      const local = loadLocalData();
      local.books = local.books.filter((b) => b.id !== id);
      saveLocalData(local);
    }
  }

  async function addAsset(payload) {
    const item = { id: genId('ast'), ...payload, updated_at: new Date().toISOString() };
    state.assets.push(item);
    renderAssetsView();
    if (state.mode === 'cloud') {
      await cloudWrite('/api/assets', 'POST', item, '录入资产');
    } else {
      const local = loadLocalData();
      local.assets.push(item);
      saveLocalData(local);
    }
  }

  async function updateAsset(id, patch) {
    const nowIso = new Date().toISOString();
    state.assets = state.assets.map((a) => (a.id === id ? { ...a, ...patch, updated_at: nowIso } : a));
    renderAssetsView();
    if (state.mode === 'cloud') {
      await cloudWrite(`/api/assets/${encodeURIComponent(id)}`, 'PUT', patch, '更新资产', `ast_${id}`);
    } else {
      const local = loadLocalData();
      local.assets = local.assets.map((a) => (a.id === id ? { ...a, ...patch, updated_at: nowIso } : a));
      saveLocalData(local);
    }
  }

  async function deleteAsset(id) {
    state.assets = state.assets.filter((a) => a.id !== id);
    renderAssetsView();
    if (state.mode === 'cloud') {
      await cloudWrite(`/api/assets/${encodeURIComponent(id)}`, 'DELETE', undefined, '删除资产');
    } else {
      const local = loadLocalData();
      local.assets = local.assets.filter((a) => a.id !== id);
      saveLocalData(local);
    }
  }

  async function addNote(content, dimension) {
    const nowIso = new Date().toISOString();
    const item = { id: genId('note'), dimension, content, created_at: nowIso, updated_at: nowIso };
    state.notes.unshift(item);
    renderNotesView();
    if (state.mode === 'cloud') {
      await cloudWrite('/api/notes', 'POST', item, '记录闪念');
    } else {
      const local = loadLocalData();
      local.notes.unshift(item);
      saveLocalData(local);
    }
  }

  async function deleteNote(id) {
    state.notes = state.notes.filter((n) => n.id !== id);
    renderNotesView();
    if (state.mode === 'cloud') {
      await cloudWrite(`/api/notes/${encodeURIComponent(id)}`, 'DELETE', undefined, '删除闪念');
    } else {
      const local = loadLocalData();
      local.notes = local.notes.filter((n) => n.id !== id);
      saveLocalData(local);
    }
  }

  // =========================================================================
  // Knowledge Snapshot Export (Markdown / JSON)
  // =========================================================================

  function downloadFile(content, filename, mime) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function fetchExportData(range) {
    if (state.mode === 'cloud' && navigator.onLine) {
      return apiDirect(`/api/export?range=${encodeURIComponent(range)}`);
    }
    const local = loadLocalData();
    const since = range === 'week' ? dateDaysAgoStr(6) : range === 'month' ? `${currentMonthStr()}-01` : '';
    const expenses = since ? (state.mode === 'local' ? local.expenses : state.expenses).filter((e) => (e.date || '') >= since) : (state.mode === 'local' ? local.expenses : state.expenses);
    const notes = since ? state.notes.filter((n) => String(n.created_at || '').slice(0, 10) >= since) : state.notes;
    return {
      exportedAt: new Date().toISOString(),
      range,
      sinceDate: since || null,
      budgets: state.mode === 'local' ? local.budgets : { [state.month]: state.budgetLimit },
      expenses,
      books: state.books,
      assets: state.assets,
      assetTargets: state.assetTargets,
      settings: state.settings,
      notes,
      weeklyReviews: window.AppShell?.getLocalReviews?.() || [],
      feedback: window.AiCore?.getFeedbackList?.() || [],
    };
  }

  function buildMarkdownSnapshot(data) {
    const rangeTxt = data.range === 'week' ? '本周' : data.range === 'month' ? '本月' : '全部';
    const lines = [
      `# AI Assistant 个人知识快照（${rangeTxt}）`,
      ``,
      `> 导出时间：${data.exportedAt}`,
      ``,
    ];
    // Expenses
    const expTotal = (data.expenses || []).reduce((a, e) => a + (Number(e.amount) || 0), 0);
    lines.push(`## 一、消费记录（共 ${(data.expenses || []).length} 笔，合计 ¥${expTotal.toFixed(2)}）`);
    for (const e of data.expenses || []) {
      const cat = EXPENSE_CATEGORIES[e.category]?.label || e.category;
      lines.push(`- \`${e.date}\` [${cat}] **${e.title}**：¥${Number(e.amount).toFixed(2)}${e.note ? `（${e.note}）` : ''}`);
    }
    // Assets
    let investable = 0;
    let emergency = 0;
    let liab = 0;
    for (const a of data.assets || []) {
      const val = toCny(a.amount, a.currency);
      if (a.category === 'liability') liab += val;
      else if (Number(a.is_emergency) === 1) emergency += val;
      else investable += val;
    }
    lines.push(``, `## 二、资产结构快照`);
    lines.push(`- 净资产：¥${(investable + emergency - liab).toFixed(2)} | 可投资：¥${investable.toFixed(2)} | 保障金：¥${emergency.toFixed(2)} | 负债：¥${liab.toFixed(2)}`);
    for (const a of data.assets || []) {
      const cm = ASSET_CATEGORIES[a.category]?.label || a.category;
      const rt = RISK_TAGS[a.risk_tag]?.label || '';
      lines.push(`- [${cm}${Number(a.is_emergency) === 1 ? '·保障金' : ''}${rt ? `·${rt}` : ''}] ${a.name}：${a.currency} ${Number(a.amount).toFixed(2)}`);
    }
    // Books
    const doneCount = (data.books || []).filter((b) => b.status === 'done').length;
    lines.push(``, `## 三、书单进度（共 ${(data.books || []).length} 本，已读 ${doneCount} 本）`);
    for (const b of data.books || []) {
      lines.push(`- [${BOOK_STATUSES[b.status]?.label || b.status}] 《${b.title}》${b.author ? ` · ${b.author}` : ''}（${b.progress || 0}%）${b.note ? ` — ${b.note}` : ''}`);
    }
    // Notes
    lines.push(``, `## 四、思考闪念（共 ${(data.notes || []).length} 条）`);
    for (const n of data.notes || []) {
      const dl = NOTE_DIMS[n.dimension]?.label || n.dimension;
      lines.push(`- \`${String(n.created_at || '').slice(0, 10)}\` **[${dl}]** ${n.content}`);
    }
    // Weekly Reviews
    lines.push(``, `## 五、周末四维复盘`);
    const stLbl = { good: '良好', steady: '持平', adjust: '需调整' };
    for (const w of data.weeklyReviews || []) {
      lines.push(`- **${w.week_key}**：健康(${stLbl[w.health_status] || '持平'}) / 财富(${stLbl[w.wealth_status] || '持平'}) / 发展&AI(${stLbl[w.growth_status] || '持平'}) / 关系(${stLbl[w.relation_status] || '持平'})`);
      if (w.summary) lines.push(`  - 总结：${w.summary}`);
      if (w.next_focus) lines.push(`  - 下周聚焦：${w.next_focus}`);
    }
    return lines.join('\n') + '\n';
  }

  async function syncLocalToCloud() {
    if (state.mode !== 'cloud') return;
    const local = loadLocalData();
    els['vault-btn-sync-up'].disabled = true;
    els['vault-btn-sync-up'].textContent = '迁移中...';
    try {
      await apiDirect('/api/import', { method: 'POST', body: JSON.stringify(local) });
      localStorage.removeItem(STORAGE_LOCAL_DATA);
      updateVaultChrome();
      await loadSnapshot();
      window.AiCore?.showGlobalToast?.('本地数据已迁移至 Cloudflare D1');
    } catch (err) {
      window.AiCore?.showGlobalToast?.(err.message || '迁移失败', true);
    } finally {
      els['vault-btn-sync-up'].disabled = false;
      els['vault-btn-sync-up'].textContent = '迁移至云端';
    }
  }

  // =========================================================================
  // UI Navigation & Event Bindings
  // =========================================================================

  function switchSubTab(sub, remember = true) {
    const valid = ['budget', 'books', 'assets', 'notes'].includes(sub) ? sub : 'budget';
    state.subTab = valid;
    if (remember) window.AiCore.rememberSectionView('vault', valid);
    document.querySelectorAll('#vault-workspace .vault-subtab').forEach((btn) => {
      const act = btn.dataset.subtab === valid;
      btn.classList.toggle('active', act);
      btn.setAttribute('aria-selected', String(act));
    });
    if (els['vault-panel-budget']) els['vault-panel-budget'].hidden = valid !== 'budget';
    if (els['vault-panel-books']) els['vault-panel-books'].hidden = valid !== 'books';
    if (els['vault-panel-assets']) els['vault-panel-assets'].hidden = valid !== 'assets';
    if (els['vault-panel-notes']) els['vault-panel-notes'].hidden = valid !== 'notes';
    if (valid === 'books') loadBookRecommendations({ force: false });
  }

  function shiftMonth(delta) {
    const [y, m] = state.month.split('-').map(Number);
    const d = new Date(y, m - 1 + delta, 1);
    state.month = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    loadSnapshot();
  }

  function bindEvents() {
    els['vault-login-form'].addEventListener('submit', (e) => {
      e.preventDefault();
      unlockCloud(els['vault-api-url'].value, els['vault-passcode'].value, els['vault-remember'].checked);
    });
    els['vault-btn-local'].addEventListener('click', enterLocalMode);
    els['vault-btn-lock'].addEventListener('click', () => lockVault(''));
    els['vault-btn-sync-up'].addEventListener('click', syncLocalToCloud);
    els['vault-btn-mask'].addEventListener('click', () => {
      state.masked = !state.masked;
      localStorage.setItem(STORAGE_MASK_KEY, state.masked ? '1' : '0');
      updateVaultChrome();
      renderBudgetView();
      renderAssetsView();
      window.AiCore?.refreshCockpit?.();
    });

    document.querySelectorAll('#vault-workspace .vault-subtab').forEach((btn) => {
      btn.addEventListener('click', () => switchSubTab(btn.dataset.subtab));
    });

    // Export modal
    const closeExportModal = (fromPopState = false) => window.AiCore.modalStack.close('vault-export', { fromPopState });
    if (els['vault-btn-export']) {
      els['vault-btn-export'].addEventListener('click', () => {
        if (els['vault-export-modal']) {
          window.AiCore.modalStack.open('vault-export', els['vault-export-modal'], closeExportModal);
        }
      });
    }
    if (els['vexp-close']) els['vexp-close'].addEventListener('click', () => closeExportModal(false));
    if (els['vexp-backdrop']) els['vexp-backdrop'].addEventListener('click', () => closeExportModal(false));
    if (els['vexp-range-row']) {
      els['vexp-range-row'].addEventListener('click', (e) => {
        const b = e.target.closest('[data-exp-range]');
        if (!b) return;
        state.exportRange = b.dataset.expRange;
        els['vexp-range-row'].querySelectorAll('[data-exp-range]').forEach((x) => x.classList.toggle('active', x === b));
      });
    }
    if (els['vexp-btn-md']) {
      els['vexp-btn-md'].addEventListener('click', async () => {
        try {
          const data = await fetchExportData(state.exportRange);
          downloadFile(buildMarkdownSnapshot(data), `ai-assistant-snapshot-${state.exportRange}-${todayStr()}.md`, 'text/markdown;charset=utf-8');
          closeExportModal(false);
          window.AiCore?.showGlobalToast?.('已下载 Markdown 复盘包');
        } catch (err) {
          window.AiCore?.showGlobalToast?.(err.message || '导出失败', true);
        }
      });
    }
    if (els['vexp-btn-json']) {
      els['vexp-btn-json'].addEventListener('click', async () => {
        try {
          const data = await fetchExportData(state.exportRange);
          downloadFile(JSON.stringify(data, null, 2), `ai-assistant-backup-${state.exportRange}-${todayStr()}.json`, 'application/json');
          closeExportModal(false);
          window.AiCore?.showGlobalToast?.('已下载 JSON 完整备份');
        } catch (err) {
          window.AiCore?.showGlobalToast?.(err.message || '导出失败', true);
        }
      });
    }

    // Stage Goal & Book Recommendations
    if (els['btn-book-recs-refresh']) {
      els['btn-book-recs-refresh'].addEventListener('click', () => loadBookRecommendations({ force: true }));
    }
    if (els['book-recs-list']) {
      els['book-recs-list'].addEventListener('click', (e) => {
        const btn = e.target.closest('[data-collect-rec]');
        if (!btn) return;
        collectRecommendedBook(Number(btn.dataset.collectRec));
      });
    }
    if (els['btn-toggle-stage-goal']) {
      els['btn-toggle-stage-goal'].addEventListener('click', () => {
        state.stageGoalEditorOpen = !state.stageGoalEditorOpen;
        if (els['stage-goal-form']) els['stage-goal-form'].hidden = !state.stageGoalEditorOpen;
      });
    }
    if (els['stage-goal-form']) {
      els['stage-goal-form'].addEventListener('submit', (e) => {
        e.preventDefault();
        state.stageGoalEditorOpen = false;
        saveSettingsPatch({
          stage_goal: {
            name: (els['sg-name']?.value || '').trim(),
            target_date: els['sg-date']?.value || '',
            target_amount: Math.max(0, Number(els['sg-target']?.value) || 0),
            saved_amount: Math.max(0, Number(els['sg-saved']?.value) || 0),
          },
        });
        window.AiCore?.showGlobalToast?.('已保存阶段目标试算');
      });
    }

    // Reading year goal
    if (els['reading-goal-form']) {
      els['reading-goal-form'].addEventListener('submit', (e) => {
        e.preventDefault();
        const g = Math.max(1, Math.min(365, Math.round(Number(els['reading-goal-input']?.value) || 12)));
        saveSettingsPatch({ reading_year_goal: g });
        window.AiCore?.showGlobalToast?.(`年度阅读目标已设为 ${g} 本`);
      });
    }

    // Emergency fund & Risk redlines & Yield rate
    if (els['emergency-expense-form']) {
      els['emergency-expense-form'].addEventListener('submit', (e) => {
        e.preventDefault();
        const fx = Math.max(0, Number(els['monthly-fixed-input']?.value) || 0);
        saveSettingsPatch({ monthly_fixed_expense: fx });
        window.AiCore?.showGlobalToast?.('已更新月固定支出基准');
      });
    }
    if (els['btn-toggle-risk-params']) {
      els['btn-toggle-risk-params'].addEventListener('click', () => {
        state.riskParamsOpen = !state.riskParamsOpen;
        if (els['risk-params-form']) els['risk-params-form'].hidden = !state.riskParamsOpen;
      });
    }
    if (els['risk-params-form']) {
      els['risk-params-form'].addEventListener('submit', (e) => {
        e.preventDefault();
        state.riskParamsOpen = false;
        saveSettingsPatch({
          invest_principal: Math.max(0, Number(els['rp-principal']?.value) || 0),
          max_loss_pct: Math.max(1, Math.min(80, Number(els['rp-max-loss']?.value) || 20)),
        });
        window.AiCore?.showGlobalToast?.('已保存风险红线参数');
      });
    }
    if (els['yield-rate-form']) {
      els['yield-rate-form'].addEventListener('submit', (e) => {
        e.preventDefault();
        const r = Math.max(0, Math.min(20, Number(els['steady-yield-input']?.value) || 5));
        saveSettingsPatch({ steady_yield_pct: r });
        window.AiCore?.showGlobalToast?.(`已按 ${r}% 更新静态测算`);
      });
    }

    // Targets
    if (els['btn-toggle-targets-form']) {
      els['btn-toggle-targets-form'].addEventListener('click', () => {
        state.targetsEditorOpen = !state.targetsEditorOpen;
        if (els['asset-targets-form']) els['asset-targets-form'].hidden = !state.targetsEditorOpen;
        if (state.targetsEditorOpen) syncTargetInputs();
      });
    }
    if (els['btn-tpl-balanced']) els['btn-tpl-balanced'].addEventListener('click', () => saveAssetTargets(TARGET_TEMPLATES.balanced));
    if (els['btn-tpl-classic']) els['btn-tpl-classic'].addEventListener('click', () => saveAssetTargets(TARGET_TEMPLATES.classic));
    if (els['asset-targets-form']) {
      els['asset-targets-form'].addEventListener('input', updateTargetSumLabel);
      els['asset-targets-form'].addEventListener('submit', (e) => {
        e.preventDefault();
        const next = {};
        TARGET_CAT_KEYS.forEach((k) => { next[k] = Number(els[`tgt-${k}`]?.value || 0); });
        saveAssetTargets(next);
      });
    }

    // Budget
    els['budget-prev-month'].addEventListener('click', () => shiftMonth(-1));
    els['budget-next-month'].addEventListener('click', () => shiftMonth(1));
    els['budget-limit-form'].addEventListener('submit', (e) => {
      e.preventDefault();
      const val = Number(els['budget-limit-input'].value);
      if (Number.isFinite(val) && val >= 0) saveBudgetLimit(val);
    });
    els['expense-form'].addEventListener('submit', (e) => {
      e.preventDefault();
      const title = els['exp-title'].value.trim();
      const amount = Number(els['exp-amount'].value);
      if (!title || !Number.isFinite(amount) || amount <= 0) return;
      addExpense({
        date: els['exp-date'].value || todayStr(),
        category: els['exp-category'].value,
        title,
        amount,
        note: els['exp-note'].value.trim(),
      });
      els['exp-title'].value = '';
      els['exp-amount'].value = '';
      els['exp-note'].value = '';
    });
    els['expense-list'].addEventListener('click', (e) => {
      const btn = e.target.closest('[data-del-exp]');
      if (btn) deleteExpense(btn.dataset.delExp);
    });

    // Books
    document.querySelectorAll('.book-filter-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.book-filter-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        state.bookFilter = btn.dataset.bookFilter;
        renderBooksView();
      });
    });
    els['book-search'].addEventListener('input', (e) => { state.bookQuery = e.target.value; renderBooksView(); });
    els['book-form'].addEventListener('submit', (e) => {
      e.preventDefault();
      const title = els['book-title'].value.trim();
      if (!title) return;
      addBook({
        title,
        author: els['book-author'].value.trim(),
        status: els['book-status'].value,
        rating: Number(els['book-rating'].value) || 0,
        note: els['book-note'].value.trim(),
      });
      els['book-title'].value = '';
      els['book-author'].value = '';
      els['book-note'].value = '';
    });
    els['books-list'].addEventListener('change', (e) => {
      const sel = e.target.closest('[data-book-status]');
      if (sel) {
        const status = sel.value;
        updateBook(sel.dataset.bookStatus, { status, ...(status === 'done' ? { progress: 100 } : {}) });
        return;
      }
      const rng = e.target.closest('[data-book-prog]');
      if (rng) {
        const progress = Number(rng.value);
        updateBook(rng.dataset.bookProg, { progress, ...(progress === 100 ? { status: 'done' } : progress > 0 ? { status: 'reading' } : {}) });
      }
    });
    els['books-list'].addEventListener('click', (e) => {
      const del = e.target.closest('[data-del-book]');
      if (del) deleteBook(del.dataset.delBook);
    });

    // Assets + Edit Modal
    els['asset-form'].addEventListener('submit', (e) => {
      e.preventDefault();
      const name = els['asset-name'].value.trim();
      const amount = Number(els['asset-amount'].value);
      if (!name || !Number.isFinite(amount) || amount < 0) return;
      addAsset({
        name,
        category: els['asset-category'].value,
        amount,
        currency: els['asset-currency'].value,
        risk_tag: els['asset-risk-tag']?.value || 'other',
        is_emergency: els['asset-is-emergency']?.checked ? 1 : 0,
        note: els['asset-note'].value.trim(),
      });
      els['asset-name'].value = '';
      els['asset-amount'].value = '';
      els['asset-note'].value = '';
      if (els['asset-is-emergency']) els['asset-is-emergency'].checked = false;
    });
    const closeAssetEditModal = (fromPopState = false) => window.AiCore.modalStack.close('asset-edit', { fromPopState });
    els['assets-list'].addEventListener('click', (e) => {
      const del = e.target.closest('[data-del-asset]');
      if (del) { deleteAsset(del.dataset.delAsset); return; }
      const edit = e.target.closest('[data-edit-asset]');
      if (edit) {
        const item = state.assets.find((a) => a.id === edit.dataset.editAsset);
        if (!item || !els['asset-edit-modal']) return;
        els['aedit-id'].value = item.id;
        els['aedit-subtitle'].textContent = `${item.name}（${item.currency}）`;
        els['aedit-amount'].value = String(item.amount);
        els['aedit-risk-tag'].value = item.risk_tag || 'other';
        els['aedit-is-emergency'].checked = Number(item.is_emergency) === 1;
        els['aedit-note'].value = item.note || '';
        window.AiCore.modalStack.open('asset-edit', els['asset-edit-modal'], closeAssetEditModal);
      }
    });
    if (els['aedit-close']) els['aedit-close'].addEventListener('click', () => closeAssetEditModal(false));
    if (els['aedit-backdrop']) els['aedit-backdrop'].addEventListener('click', () => closeAssetEditModal(false));
    if (els['asset-edit-form']) {
      els['asset-edit-form'].addEventListener('submit', (e) => {
        e.preventDefault();
        const id = els['aedit-id'].value;
        const amount = Number(els['aedit-amount'].value);
        if (!id || !Number.isFinite(amount) || amount < 0) return;
        updateAsset(id, {
          amount,
          risk_tag: els['aedit-risk-tag'].value,
          is_emergency: els['aedit-is-emergency'].checked ? 1 : 0,
          note: els['aedit-note'].value.trim(),
        });
        closeAssetEditModal(false);
      });
    }
    els['fx-save-btn'].addEventListener('click', () => {
      const usd = Number(els['fx-usd-input'].value);
      const hkd = Number(els['fx-hkd-input'].value);
      if (Number.isFinite(usd) && usd >= 0.01 && usd <= 1000) state.fx.USD = Math.round(usd * 10000) / 10000;
      if (Number.isFinite(hkd) && hkd >= 0.01 && hkd <= 1000) state.fx.HKD = Math.round(hkd * 10000) / 10000;
      localStorage.setItem(STORAGE_FX_KEY, JSON.stringify({ USD: state.fx.USD, HKD: state.fx.HKD }));
      saveSettingsPatch({ fx_rates: { USD: state.fx.USD, HKD: state.fx.HKD } });
      renderAssetsView();
    });

    // Notes (闪念)
    if (els['notes-dim-select']) {
      els['notes-dim-select'].addEventListener('click', (e) => {
        const b = e.target.closest('[data-ndim]');
        if (!b) return;
        state.noteDim = b.dataset.ndim;
        els['notes-dim-select'].querySelectorAll('[data-ndim]').forEach((x) => x.classList.toggle('active', x === b));
      });
    }
    if (els['notes-filter-tabs']) {
      els['notes-filter-tabs'].addEventListener('click', (e) => {
        const b = e.target.closest('[data-nfilter]');
        if (!b) return;
        state.noteFilter = b.dataset.nfilter;
        els['notes-filter-tabs'].querySelectorAll('[data-nfilter]').forEach((x) => x.classList.toggle('active', x === b));
        renderNotesView();
      });
    }
    if (els['notes-form']) {
      els['notes-form'].addEventListener('submit', (e) => {
        e.preventDefault();
        const text = (els['notes-content']?.value || '').trim();
        if (!text) return;
        addNote(text, state.noteDim);
        if (els['notes-content']) els['notes-content'].value = '';
        window.AiCore?.showGlobalToast?.('已记下闪念');
      });
    }
    if (els['notes-list']) {
      els['notes-list'].addEventListener('click', (e) => {
        const del = e.target.closest('[data-del-note]');
        if (del) deleteNote(del.dataset.delNote);
      });
    }

    window.addEventListener('aiweb:auth-expired', (ev) => lockVault(ev?.detail?.message || '会话已过期，请重新解锁'));
    window.addEventListener('aiweb:sync-flushed', () => { if (state.mode === 'cloud') loadSnapshot().catch(() => {}); });
    window.addEventListener('aiweb:api-route-changed', (ev) => {
      const nextUrl = ev?.detail?.url || resolveInitialApiUrl();
      state.apiUrl = nextUrl;
      if (els['vault-api-url']) els['vault-api-url'].value = nextUrl;
    });
  }

  async function activate() {
    if (!state.initialized) {
      state.initialized = true;
      cacheEls();
      els['vault-api-url'].value = state.apiUrl;
      els['exp-date'].value = todayStr();
      bindEvents();
      switchSubTab(state.subTab, false);
      const savedToken = readSavedToken();
      if (savedToken && state.apiUrl) {
        state.token = savedToken;
        state.mode = 'cloud';
        updateVaultChrome();
        try { await loadSnapshot(); } catch (_) {}
      } else {
        updateVaultChrome();
      }
    }
  }

  function openSubTab(sub) {
    activate().then(() => switchSubTab(sub));
  }

  function getCockpitSummary() {
    if (state.mode === 'locked') return { unlocked: false };
    return {
      unlocked: true,
      masked: state.masked,
      doneThisYear: countDoneBooksThisYear(),
      readingGoal: Math.max(1, Number(state.settings.reading_year_goal) || 12),
    };
  }

  window.VaultApp = {
    activate,
    openAssets: () => openSubTab('assets'),
    openSubTab,
    getSubTab: () => state.subTab,
    getSettings: () => state.settings,
    saveSettingsPatch,
    getCockpitSummary,
  };
})();
