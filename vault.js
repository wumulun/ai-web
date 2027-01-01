/* ==========================================================================
   Personal Vault Tab — Spending Quota, Reading List Sync & Real Asset Sheet
   Supports: Cloudflare Workers + D1 Cloud Sync (Passcode Auth) & Local Mode
   Zero personal data or secrets are stored in the public repository.
   ========================================================================== */

(() => {
  'use strict';

  const STORAGE_API_URL = 'aiweb_vault_api_url_v1';
  const STORAGE_TOKEN_LOCAL = 'aiweb_vault_token_local_v1';
  const STORAGE_TOKEN_SESSION = 'aiweb_vault_token_session_v1';
  const STORAGE_LOCAL_DATA = 'aiweb_vault_local_data_v1';
  const STORAGE_MASK_KEY = 'aiweb_vault_mask_v1';
  const STORAGE_FX_KEY = 'aiweb_vault_fx_v1';

  const LEGACY_WORKERS_URLS = [
    'https://ai-web-vault-api.429055295.workers.dev',
  ];

  // Public Hong Kong HTTPS reverse-proxy endpoint forwarding to Cloudflare Worker + D1
  const DEFAULT_API_URL = 'https://43.134.213.133';

  function resolveInitialApiUrl() {
    let stored = '';
    try {
      stored = (localStorage.getItem(STORAGE_API_URL) || '').trim().replace(/\/+$/, '');
    } catch (_) { /* ignore */ }
    if (!stored || LEGACY_WORKERS_URLS.includes(stored)) {
      try {
        localStorage.setItem(STORAGE_API_URL, DEFAULT_API_URL);
      } catch (_) { /* ignore */ }
      return DEFAULT_API_URL;
    }
    return stored;
  }

  const EXPENSE_CATEGORIES = {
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

  const CURRENCY_SYM = { CNY: '¥', USD: '$', HKD: 'HK$' };

  function todayStr() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function currentMonthStr() {
    return todayStr().slice(0, 7);
  }

  function loadFxRates() {
    try {
      const raw = localStorage.getItem(STORAGE_FX_KEY);
      if (raw) return { CNY: 1, USD: 7.25, HKD: 0.93, ...JSON.parse(raw) };
    } catch (_) { /* ignore */ }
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
        };
      }
    } catch (_) { /* ignore */ }
    return { budgets: {}, expenses: [], books: [], assets: [] };
  }

  function saveLocalData(data) {
    try {
      localStorage.setItem(STORAGE_LOCAL_DATA, JSON.stringify(data));
    } catch (_) { /* ignore */ }
  }

  const state = {
    initialized: false,
    mode: 'locked', // 'locked' | 'cloud' | 'local'
    apiUrl: resolveInitialApiUrl(),
    token: '',
    subTab: 'budget', // 'budget' | 'books' | 'assets'
    month: currentMonthStr(),
    bookFilter: 'all',
    bookQuery: '',
    masked: localStorage.getItem(STORAGE_MASK_KEY) === '1',
    fx: loadFxRates(),
    budgetLimit: 0,
    expenses: [],
    books: [],
    assets: [],
  };

  const $ = (id) => document.getElementById(id);
  const els = {};

  function cacheEls() {
    const ids = [
      'vault-lock-screen', 'vault-workspace', 'vault-login-form', 'vault-api-url', 'vault-btn-reset-api',
      'vault-passcode', 'vault-remember', 'vault-login-error', 'vault-btn-unlock',
      'vault-btn-local', 'vault-mode-badge', 'vault-btn-mask', 'vault-mask-label',
      'vault-btn-export', 'vault-btn-sync-up', 'vault-btn-lock',
      'vault-panel-budget', 'vault-panel-books', 'vault-panel-assets',
      'budget-prev-month', 'budget-next-month', 'budget-month-label',
      'budget-limit-val', 'budget-spent-val', 'budget-left-val', 'budget-pct-label',
      'budget-bar-fill', 'budget-limit-form', 'budget-limit-input',
      'budget-cat-bars', 'expense-form', 'exp-date', 'exp-category', 'exp-title',
      'exp-amount', 'exp-note', 'expense-list',
      'books-stat-total', 'books-stat-reading', 'books-stat-done', 'books-stat-want',
      'book-search', 'book-form', 'book-title', 'book-author', 'book-status',
      'book-rating', 'book-note', 'books-list',
      'asset-net-worth', 'asset-total', 'asset-liability', 'asset-alloc-bar',
      'asset-alloc-legend', 'asset-form', 'asset-name', 'asset-category',
      'asset-amount', 'asset-currency', 'asset-note', 'assets-list',
      'fx-usd-input', 'fx-hkd-input', 'fx-save-btn',
    ];
    ids.forEach((id) => { els[id] = $(id); });
  }

  function escapeHtml(s) {
    return String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function fmtMoney(amount, currency = 'CNY') {
    if (state.masked) return `${CURRENCY_SYM[currency] || '¥'} ****`;
    const n = Number(amount) || 0;
    const sym = CURRENCY_SYM[currency] || '¥';
    return `${sym}${n.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }

  function toCny(amount, currency = 'CNY') {
    const rate = state.fx[currency] || 1;
    return (Number(amount) || 0) * rate;
  }

  function readSavedToken() {
    const raw = sessionStorage.getItem(STORAGE_TOKEN_SESSION) || localStorage.getItem(STORAGE_TOKEN_LOCAL);
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.token && parsed.expiresAt && parsed.expiresAt > Date.now() + 60000) {
        return parsed.token;
      }
    } catch (_) { /* ignore */ }
    sessionStorage.removeItem(STORAGE_TOKEN_SESSION);
    localStorage.removeItem(STORAGE_TOKEN_LOCAL);
    return null;
  }

  function clearSavedTokens() {
    state.token = '';
    sessionStorage.removeItem(STORAGE_TOKEN_SESSION);
    localStorage.removeItem(STORAGE_TOKEN_LOCAL);
  }

  async function apiRequest(path, options = {}) {
    if (!state.apiUrl) throw new Error('尚未配置 Cloudflare Worker API 地址');
    const headers = {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    };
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

  // =========================================================================
  // Auth & Data Loading
  // =========================================================================

  function setError(msg, isNotice = false) {
    if (!els['vault-login-error']) return;
    els['vault-login-error'].classList.toggle('is-notice', Boolean(isNotice));
    if (!msg) {
      els['vault-login-error'].hidden = true;
      els['vault-login-error'].textContent = '';
    } else {
      els['vault-login-error'].hidden = false;
      els['vault-login-error'].textContent = msg;
    }
  }

  function updateVaultChrome() {
    const unlocked = state.mode !== 'locked';
    els['vault-lock-screen'].hidden = unlocked;
    els['vault-workspace'].hidden = !unlocked;

    if (unlocked) {
      const isCloud = state.mode === 'cloud';
      els['vault-mode-badge'].textContent = isCloud ? '云端 D1 同步' : '本机隐私模式';
      els['vault-mode-badge'].className = `vault-mode-pill ${isCloud ? 'is-cloud' : 'is-local'}`;
      els['vault-btn-lock'].textContent = isCloud ? '退出登录' : '退出本机';
      // Show "上传本地数据到云端" button when in cloud mode & local data exists
      const local = loadLocalData();
      const hasLocal =
        local.expenses.length > 0 || local.books.length > 0 || local.assets.length > 0;
      els['vault-btn-sync-up'].hidden = !(isCloud && hasLocal);
    }

    els['vault-mask-label'].textContent = state.masked ? '显示金额' : '金额打码';
  }

  async function loadSnapshot() {
    if (state.mode === 'cloud') {
      const snap = await apiRequest(`/api/snapshot?month=${encodeURIComponent(state.month)}`);
      state.budgetLimit = Number(snap.budgetLimit) || 0;
      state.expenses = Array.isArray(snap.expenses) ? snap.expenses : [];
      state.books = Array.isArray(snap.books) ? snap.books : [];
      state.assets = Array.isArray(snap.assets) ? snap.assets : [];
    } else if (state.mode === 'local') {
      const local = loadLocalData();
      state.budgetLimit = Number(local.budgets[state.month]) || 0;
      state.expenses = local.expenses
        .filter((e) => e.month === state.month)
        .sort((a, b) => (b.date || '').localeCompare(a.date || ''));
      state.books = [...local.books].sort((a, b) => (b.updated_at || '').localeCompare(a.updated_at || ''));
      state.assets = [...local.assets];
    }
    renderAllSubViews();
  }

  function lockVault(reasonMsg = '', isNotice = false) {
    clearSavedTokens();
    state.mode = 'locked';
    state.expenses = [];
    state.books = [];
    state.assets = [];
    state.budgetLimit = 0;
    if (els['vault-api-url']) els['vault-api-url'].value = state.apiUrl || DEFAULT_API_URL;
    if (els['vault-passcode']) els['vault-passcode'].value = '';
    setError(reasonMsg, isNotice);
    updateVaultChrome();
  }

  async function unlockCloud(apiUrl, passcode, remember) {
    setError('');
    const cleanUrl = apiUrl.trim().replace(/\/+$/, '');
    if (!cleanUrl || !/^https?:\/\//i.test(cleanUrl)) {
      setError('请填写有效的 Cloudflare Worker 地址（例如 https://xxx.workers.dev）');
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
      const res = await apiRequest('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ passcode, remember }),
      });
      state.token = res.token;
      const storeVal = JSON.stringify({ token: res.token, expiresAt: res.expiresAt });
      if (remember) localStorage.setItem(STORAGE_TOKEN_LOCAL, storeVal);
      else sessionStorage.setItem(STORAGE_TOKEN_SESSION, storeVal);

      state.mode = 'cloud';
      updateVaultChrome();
      await loadSnapshot();
    } catch (err) {
      setError(err.message || '连接失败，请检查 Worker 地址与口令');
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
  // Renderers: Budget, Books, Assets
  // =========================================================================

  function renderAllSubViews() {
    renderBudgetView();
    renderBooksView();
    renderAssetsView();
  }

  function renderBudgetView() {
    els['budget-month-label'].textContent = state.month;
    els['budget-limit-input'].value = state.budgetLimit > 0 ? String(state.budgetLimit) : '';

    const spent = state.expenses.reduce((acc, e) => acc + (Number(e.amount) || 0), 0);
    const limit = state.budgetLimit;
    const left = limit - spent;
    const pct = limit > 0 ? (spent / limit) * 100 : 0;

    els['budget-limit-val'].textContent = limit > 0 ? fmtMoney(limit) : '未设置';
    els['budget-spent-val'].textContent = fmtMoney(spent);
    els['budget-left-val'].textContent = limit > 0 ? fmtMoney(left) : '--';
    els['budget-left-val'].className = `vault-kpi-val tabular ${limit > 0 && left < 0 ? 'is-up' : ''}`;

    els['budget-pct-label'].textContent = limit > 0 ? `已使用 ${pct.toFixed(1)}%` : '设置本月预算后自动跟踪进度';
    const clamped = Math.min(100, Math.max(0, pct));
    els['budget-bar-fill'].style.width = `${clamped}%`;
    els['budget-bar-fill'].className = `vault-progress-fill ${pct >= 100 ? 'is-over' : pct >= 80 ? 'is-warn' : ''}`;

    // Category summary
    const catTotals = {};
    state.expenses.forEach((e) => {
      const k = EXPENSE_CATEGORIES[e.category] ? e.category : 'other';
      catTotals[k] = (catTotals[k] || 0) + (Number(e.amount) || 0);
    });
    const catEntries = Object.entries(catTotals).sort((a, b) => b[1] - a[1]);
    if (catEntries.length === 0) {
      els['budget-cat-bars'].innerHTML = '<div class="vault-empty-inline">本月暂无消费分类统计</div>';
    } else {
      els['budget-cat-bars'].innerHTML = catEntries
        .map(([k, val]) => {
          const meta = EXPENSE_CATEGORIES[k];
          const share = spent > 0 ? (val / spent) * 100 : 0;
          return `
            <div class="cat-stat-row tabular">
              <span class="cat-dot-label"><i style="background:${meta.color}"></i>${meta.label}</span>
              <div class="cat-mini-track"><div style="width:${share.toFixed(1)}%;background:${meta.color}"></div></div>
              <span class="cat-amount">${fmtMoney(val)}</span>
            </div>
          `;
        })
        .join('');
    }

    // Expense list
    if (state.expenses.length === 0) {
      els['expense-list'].innerHTML = '<li class="event-empty">本月暂无消费记录，上方可快速记一笔</li>';
    } else {
      els['expense-list'].innerHTML = state.expenses
        .map((e) => {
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
            </li>
          `;
        })
        .join('');
    }
  }

  function renderBooksView() {
    const counts = { total: state.books.length, reading: 0, done: 0, want: 0 };
    state.books.forEach((b) => {
      if (counts[b.status] !== undefined) counts[b.status]++;
    });
    els['books-stat-total'].textContent = String(counts.total);
    els['books-stat-reading'].textContent = String(counts.reading);
    els['books-stat-done'].textContent = String(counts.done);
    els['books-stat-want'].textContent = String(counts.want);

    const q = state.bookQuery.trim().toLowerCase();
    const filtered = state.books.filter((b) => {
      if (state.bookFilter !== 'all' && b.status !== state.bookFilter) return false;
      if (q && !(`${b.title} ${b.author} ${b.note}`).toLowerCase().includes(q)) return false;
      return true;
    });

    if (filtered.length === 0) {
      els['books-list'].innerHTML = '<div class="event-empty">当前筛选下暂无书籍记录</div>';
      return;
    }

    els['books-list'].innerHTML = filtered
      .map((b) => {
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
          </article>
        `;
      })
      .join('');
  }

  function renderAssetsView() {
    els['fx-usd-input'].value = String(state.fx.USD);
    els['fx-hkd-input'].value = String(state.fx.HKD);

    let totalAssetCny = 0;
    let totalLiabCny = 0;
    const allocMap = {};

    state.assets.forEach((a) => {
      const meta = ASSET_CATEGORIES[a.category] || ASSET_CATEGORIES.other_asset;
      const cnyVal = toCny(a.amount, a.currency);
      if (meta.isLiability) {
        totalLiabCny += cnyVal;
      } else {
        totalAssetCny += cnyVal;
        allocMap[a.category] = (allocMap[a.category] || 0) + cnyVal;
      }
    });

    const netWorth = totalAssetCny - totalLiabCny;
    els['asset-net-worth'].textContent = fmtMoney(netWorth, 'CNY');
    els['asset-total'].textContent = fmtMoney(totalAssetCny, 'CNY');
    els['asset-liability'].textContent = fmtMoney(totalLiabCny, 'CNY');

    // Allocation stacked bar
    const allocEntries = Object.entries(allocMap).sort((a, b) => b[1] - a[1]);
    if (totalAssetCny <= 0 || allocEntries.length === 0) {
      els['asset-alloc-bar'].innerHTML = '<div style="width:100%;background:var(--bg-subtle)"></div>';
      els['asset-alloc-legend'].innerHTML = '<span class="panel-sub">录入资产项后自动生成配置占比</span>';
    } else {
      els['asset-alloc-bar'].innerHTML = allocEntries
        .map(([k, val]) => {
          const meta = ASSET_CATEGORIES[k] || ASSET_CATEGORIES.other_asset;
          const pct = (val / totalAssetCny) * 100;
          return `<div style="width:${pct.toFixed(2)}%;background:${meta.color}" title="${meta.label} ${pct.toFixed(1)}%"></div>`;
        })
        .join('');
      els['asset-alloc-legend'].innerHTML = allocEntries
        .map(([k, val]) => {
          const meta = ASSET_CATEGORIES[k] || ASSET_CATEGORIES.other_asset;
          const pct = (val / totalAssetCny) * 100;
          return `<span class="alloc-chip tabular"><i style="background:${meta.color}"></i>${meta.label} ${pct.toFixed(1)}%</span>`;
        })
        .join('');
    }

    if (state.assets.length === 0) {
      els['assets-list'].innerHTML = '<li class="event-empty">暂无资产或负债条目，可在上方录入</li>';
      return;
    }

    els['assets-list'].innerHTML = state.assets
      .map((a) => {
        const meta = ASSET_CATEGORIES[a.category] || ASSET_CATEGORIES.other_asset;
        const cnyVal = toCny(a.amount, a.currency);
        const showConv = a.currency && a.currency !== 'CNY';
        return `
          <li class="vault-row" data-asset-id="${escapeHtml(a.id)}">
            <div class="vault-row-main">
              <span class="vault-cat-chip" style="color:${meta.color};border-color:${meta.color}44;background:${meta.color}18">${meta.label}</span>
              <div class="vault-row-text">
                <strong>${escapeHtml(a.name)}</strong>
                <span class="vault-row-sub tabular">${showConv ? `折合 ${fmtMoney(cnyVal, 'CNY')}` : '人民币账户'}${a.note ? ' · ' + escapeHtml(a.note) : ''}</span>
              </div>
            </div>
            <div class="vault-row-right tabular">
              <span class="vault-row-amt ${meta.isLiability ? 'is-down' : ''}">${meta.isLiability ? '-' : ''}${fmtMoney(a.amount, a.currency)}</span>
              <button class="chip-btn mini-edit-btn" type="button" data-edit-asset="${escapeHtml(a.id)}" title="更新金额">改</button>
              <button class="event-del" type="button" data-del-asset="${escapeHtml(a.id)}" aria-label="删除资产">×</button>
            </div>
          </li>
        `;
      })
      .join('');
  }

  // =========================================================================
  // CRUD Mutations (Cloud D1 + Local Storage seamlessly abstracted)
  // =========================================================================

  async function saveBudgetLimit(limitAmount) {
    if (state.mode === 'cloud') {
      await apiRequest(`/api/budgets/${encodeURIComponent(state.month)}`, {
        method: 'PUT',
        body: JSON.stringify({ limit_amount: limitAmount }),
      });
    } else {
      const local = loadLocalData();
      local.budgets[state.month] = limitAmount;
      saveLocalData(local);
    }
    state.budgetLimit = limitAmount;
    renderBudgetView();
  }

  async function addExpense(payload) {
    if (state.mode === 'cloud') {
      const res = await apiRequest('/api/expenses', { method: 'POST', body: JSON.stringify(payload) });
      if (res.item.month === state.month) state.expenses.unshift(res.item);
    } else {
      const local = loadLocalData();
      const item = {
        id: `exp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        month: payload.date.slice(0, 7),
        ...payload,
        created_at: new Date().toISOString(),
      };
      local.expenses.unshift(item);
      saveLocalData(local);
      if (item.month === state.month) state.expenses.unshift(item);
    }
    state.expenses.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    renderBudgetView();
  }

  async function deleteExpense(id) {
    if (state.mode === 'cloud') {
      await apiRequest(`/api/expenses/${encodeURIComponent(id)}`, { method: 'DELETE' });
    } else {
      const local = loadLocalData();
      local.expenses = local.expenses.filter((e) => e.id !== id);
      saveLocalData(local);
    }
    state.expenses = state.expenses.filter((e) => e.id !== id);
    renderBudgetView();
  }

  async function addBook(payload) {
    if (state.mode === 'cloud') {
      const res = await apiRequest('/api/books', { method: 'POST', body: JSON.stringify(payload) });
      state.books.unshift(res.item);
    } else {
      const local = loadLocalData();
      const item = {
        id: `bk_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        ...payload,
        progress: payload.status === 'done' ? 100 : 0,
        updated_at: new Date().toISOString(),
      };
      local.books.unshift(item);
      saveLocalData(local);
      state.books.unshift(item);
    }
    renderBooksView();
  }

  async function updateBook(id, patch) {
    if (state.mode === 'cloud') {
      const res = await apiRequest(`/api/books/${encodeURIComponent(id)}`, {
        method: 'PUT',
        body: JSON.stringify(patch),
      });
      state.books = state.books.map((b) => (b.id === id ? res.item : b));
    } else {
      const local = loadLocalData();
      local.books = local.books.map((b) =>
        b.id === id ? { ...b, ...patch, updated_at: new Date().toISOString() } : b
      );
      saveLocalData(local);
      state.books = state.books.map((b) =>
        b.id === id ? { ...b, ...patch, updated_at: new Date().toISOString() } : b
      );
    }
    renderBooksView();
  }

  async function deleteBook(id) {
    if (state.mode === 'cloud') {
      await apiRequest(`/api/books/${encodeURIComponent(id)}`, { method: 'DELETE' });
    } else {
      const local = loadLocalData();
      local.books = local.books.filter((b) => b.id !== id);
      saveLocalData(local);
    }
    state.books = state.books.filter((b) => b.id !== id);
    renderBooksView();
  }

  async function addAsset(payload) {
    if (state.mode === 'cloud') {
      const res = await apiRequest('/api/assets', { method: 'POST', body: JSON.stringify(payload) });
      state.assets.push(res.item);
    } else {
      const local = loadLocalData();
      const item = {
        id: `ast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        ...payload,
        updated_at: new Date().toISOString(),
      };
      local.assets.push(item);
      saveLocalData(local);
      state.assets.push(item);
    }
    renderAssetsView();
  }

  async function updateAssetAmount(id, newAmount) {
    if (state.mode === 'cloud') {
      const res = await apiRequest(`/api/assets/${encodeURIComponent(id)}`, {
        method: 'PUT',
        body: JSON.stringify({ amount: newAmount }),
      });
      state.assets = state.assets.map((a) => (a.id === id ? res.item : a));
    } else {
      const local = loadLocalData();
      local.assets = local.assets.map((a) =>
        a.id === id ? { ...a, amount: newAmount, updated_at: new Date().toISOString() } : a
      );
      saveLocalData(local);
      state.assets = state.assets.map((a) =>
        a.id === id ? { ...a, amount: newAmount, updated_at: new Date().toISOString() } : a
      );
    }
    renderAssetsView();
  }

  async function deleteAsset(id) {
    if (state.mode === 'cloud') {
      await apiRequest(`/api/assets/${encodeURIComponent(id)}`, { method: 'DELETE' });
    } else {
      const local = loadLocalData();
      local.assets = local.assets.filter((a) => a.id !== id);
      saveLocalData(local);
    }
    state.assets = state.assets.filter((a) => a.id !== id);
    renderAssetsView();
  }

  function exportJsonBackup() {
    const payload =
      state.mode === 'local'
        ? loadLocalData()
        : {
            exportedAt: new Date().toISOString(),
            budgets: { [state.month]: state.budgetLimit },
            expenses: state.expenses,
            books: state.books,
            assets: state.assets,
          };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ai-web-vault-${todayStr()}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function syncLocalToCloud() {
    if (state.mode !== 'cloud') return;
    const local = loadLocalData();
    els['vault-btn-sync-up'].disabled = true;
    els['vault-btn-sync-up'].textContent = '同步中...';
    try {
      await apiRequest('/api/import', { method: 'POST', body: JSON.stringify(local) });
      localStorage.removeItem(STORAGE_LOCAL_DATA);
      updateVaultChrome();
      await loadSnapshot();
    } catch (err) {
      alert(err.message || '同步失败');
    } finally {
      els['vault-btn-sync-up'].disabled = false;
      els['vault-btn-sync-up'].textContent = '迁移本地数据至云端';
    }
  }

  // =========================================================================
  // UI Navigation & Event Bindings
  // =========================================================================

  function switchSubTab(sub) {
    state.subTab = sub;
    document.querySelectorAll('.vault-subtab').forEach((btn) => {
      const active = btn.dataset.subtab === sub;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', String(active));
    });
    els['vault-panel-budget'].hidden = sub !== 'budget';
    els['vault-panel-books'].hidden = sub !== 'books';
    els['vault-panel-assets'].hidden = sub !== 'assets';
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
      unlockCloud(
        els['vault-api-url'].value,
        els['vault-passcode'].value,
        els['vault-remember'].checked
      );
    });

    els['vault-btn-local'].addEventListener('click', enterLocalMode);
    els['vault-btn-lock'].addEventListener('click', () => {
      const wasCloud = state.mode === 'cloud';
      lockVault(wasCloud ? '已退出登录并清除本机凭证' : '已退出本机模式', true);
    });
    if (els['vault-btn-reset-api']) {
      els['vault-btn-reset-api'].addEventListener('click', () => {
        state.apiUrl = DEFAULT_API_URL;
        try { localStorage.setItem(STORAGE_API_URL, DEFAULT_API_URL); } catch (_) { /* ignore */ }
        els['vault-api-url'].value = DEFAULT_API_URL;
        setError('已恢复默认云端地址（香港反代）', true);
      });
    }
    els['vault-btn-export'].addEventListener('click', exportJsonBackup);
    els['vault-btn-sync-up'].addEventListener('click', syncLocalToCloud);

    els['vault-btn-mask'].addEventListener('click', () => {
      state.masked = !state.masked;
      localStorage.setItem(STORAGE_MASK_KEY, state.masked ? '1' : '0');
      updateVaultChrome();
      renderBudgetView();
      renderAssetsView();
    });

    document.querySelectorAll('.vault-subtab').forEach((btn) => {
      btn.addEventListener('click', () => switchSubTab(btn.dataset.subtab));
    });

    // Budget events
    els['budget-prev-month'].addEventListener('click', () => shiftMonth(-1));
    els['budget-next-month'].addEventListener('click', () => shiftMonth(1));

    els['budget-limit-form'].addEventListener('submit', (e) => {
      e.preventDefault();
      const val = Number(els['budget-limit-input'].value);
      if (!Number.isFinite(val) || val < 0) return;
      saveBudgetLimit(val);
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

    // Books events
    document.querySelectorAll('.book-filter-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.book-filter-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        state.bookFilter = btn.dataset.bookFilter;
        renderBooksView();
      });
    });

    els['book-search'].addEventListener('input', (e) => {
      state.bookQuery = e.target.value;
      renderBooksView();
    });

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
        updateBook(sel.dataset.bookStatus, {
          status,
          ...(status === 'done' ? { progress: 100 } : {}),
        });
        return;
      }
      const rng = e.target.closest('[data-book-prog]');
      if (rng) {
        const progress = Number(rng.value);
        updateBook(rng.dataset.bookProg, {
          progress,
          ...(progress === 100 ? { status: 'done' } : progress > 0 ? { status: 'reading' } : {}),
        });
      }
    });

    els['books-list'].addEventListener('click', (e) => {
      const del = e.target.closest('[data-del-book]');
      if (del) deleteBook(del.dataset.delBook);
    });

    // Assets events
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
        note: els['asset-note'].value.trim(),
      });
      els['asset-name'].value = '';
      els['asset-amount'].value = '';
      els['asset-note'].value = '';
    });

    els['assets-list'].addEventListener('click', (e) => {
      const del = e.target.closest('[data-del-asset]');
      if (del) {
        deleteAsset(del.dataset.delAsset);
        return;
      }
      const edit = e.target.closest('[data-edit-asset]');
      if (edit) {
        const item = state.assets.find((a) => a.id === edit.dataset.editAsset);
        if (!item) return;
        const input = window.prompt(`更新「${item.name}」的当前金额（${item.currency}）：`, String(item.amount));
        if (input === null) return;
        const num = Number(input);
        if (Number.isFinite(num) && num >= 0) {
          updateAssetAmount(item.id, num);
        }
      }
    });

    els['fx-save-btn'].addEventListener('click', () => {
      const usd = Number(els['fx-usd-input'].value);
      const hkd = Number(els['fx-hkd-input'].value);
      if (usd > 0) state.fx.USD = usd;
      if (hkd > 0) state.fx.HKD = hkd;
      localStorage.setItem(STORAGE_FX_KEY, JSON.stringify({ USD: state.fx.USD, HKD: state.fx.HKD }));
      renderAssetsView();
    });
  }

  async function activate() {
    if (!state.initialized) {
      state.initialized = true;
      cacheEls();
      els['vault-api-url'].value = state.apiUrl;
      els['exp-date'].value = todayStr();
      bindEvents();
      switchSubTab('budget');

      const savedToken = readSavedToken();
      if (savedToken && state.apiUrl) {
        state.token = savedToken;
        state.mode = 'cloud';
        updateVaultChrome();
        try {
          await loadSnapshot();
        } catch (err) {
          if (state.mode !== 'locked') {
            lockVault(`云端连接失败（${(err && err.message) || '网络不可达'}），已退回解锁页`);
          }
        }
      } else {
        updateVaultChrome();
      }
    }
  }

  window.VaultApp = { activate };
})();
