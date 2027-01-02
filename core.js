/* ==========================================================================
   AI Assistant Core Shell Module (v21)
   - Offline-First Unified Sync Queue (localStorage + auto FIFO replay)
   - Top-left【反馈】Inbox (D1 app_feedback + localStorage fallback + auto context)
   - Quiet / Anti-Anxiety Mode (静默勿扰)
   - Unified Settings Modal (⚙: 5 Palettes / Theme / Color Scheme / PWA / Sync)
   - Nav Re-tap & Topbar Double-tap Smooth Scroll-to-Top
   - Today 2×2 Cockpit (on 工具 tab)
   ========================================================================== */

(() => {
  'use strict';

  const APP_VERSION = 'v30';
  const HK_PROXY_URL = 'https://43.134.213.133';
  const DIRECT_CF_URL = 'https://ai-web-vault-api.429055295.workers.dev';
  const DEFAULT_API_URL = HK_PROXY_URL;
  const LEGACY_WORKERS_URL = DIRECT_CF_URL;

  const STORAGE_API_URL = 'aiweb_vault_api_url_v1';
  const STORAGE_API_ROUTE = 'aiweb_api_route_v1'; // 'hk' | 'cf'
  const STORAGE_READER_AUTOFETCH = 'aiweb_reader_auto_fetch_v1'; // default '0' (false)
  const STORAGE_CACHE_PRIORITY = 'aiweb_save_data_cache_v1'; // default '1' (true)
  const CACHE_KEY_PREFIX = 'aiweb_c_';
  const STORAGE_TOKEN_LOCAL = 'aiweb_vault_token_local_v1';
  const STORAGE_TOKEN_SESSION = 'aiweb_vault_token_session_v1';
  const STORAGE_SYNC_QUEUE = 'aiweb_sync_queue_v1';
  const STORAGE_QUIET_MODE = 'aiweb_quiet_mode_v1';
  const STORAGE_LOCAL_FB = 'aiweb_local_feedback_v1';
  const STORAGE_LOCAL_DATA = 'aiweb_vault_local_data_v1';
  const STORAGE_LOCAL_REVIEWS = 'aiweb_local_reviews_v1';
  const STORAGE_LOCAL_NOTES = 'aiweb_local_notes_v1';
  const STORAGE_COCKPIT_OPEN = 'aiweb_cockpit_open_v1';

  const FB_CAT_LABELS = { bug: 'Bug', ux: '体验优化', idea: '新想法' };
  const FB_STATUS_LABELS = { open: '待修复', done: '已修复', deferred: '暂缓' };

  const state = {
    initialized: false,
    queue: loadQueue(),
    isFlushing: false,
    quiet: localStorage.getItem(STORAGE_QUIET_MODE) === '1',
    feedbackList: loadLocalFeedback(),
    fbFilter: 'all', // all | open | done | deferred
    fbCategory: 'bug',
    fbHistoryPushed: false,
    settingsHistoryPushed: false,
    settingsTab: 'appearance',
    prefetchedRadar: null,
    prefetchedDigest: null,
    isPrefetchingCockpit: false,
  };

  const $ = (id) => document.getElementById(id);
  const els = {};

  function cacheEls() {
    const ids = [
      'global-toast',
      'topbar-row-main', 'brand-group',
      'btn-feedback', 'feedback-open-badge',
      'sync-queue-pill', 'sync-queue-count', 'btn-sync-now',
      'btn-quiet-mode', 'btn-settings',
      'markets-quiet-banner', 'feeds-quiet-banner',
      // Settings Modal
      'settings-modal', 'settings-backdrop', 'settings-close',
      'settings-tabs', 'settings-tab-ai',
      'settings-palette-grid', 'settings-theme-toggle', 'settings-theme-label',
      'settings-color-toggle', 'settings-color-label',
      'settings-reader-autofetch', 'settings-cache-priority', 'settings-api-route-group',
      'settings-api-route-hint', 'btn-clear-data-cache',
      'settings-pwa-btn', 'settings-pwa-label', 'settings-sync-status', 'settings-sync-btn', 'settings-version-label',
      // Feedback Modal
      'feedback-modal', 'feedback-backdrop', 'feedback-close',
      'feedback-form', 'feedback-cat-group', 'feedback-content', 'feedback-context-preview',
      'feedback-submit-btn', 'feedback-filter-tabs', 'feedback-list', 'feedback-mode-hint',
      // Today Cockpit
      'today-cockpit', 'btn-cockpit-toggle', 'today-cockpit-body',
      'cockpit-spend-val', 'cockpit-spend-sub',
      'cockpit-radar-val', 'cockpit-radar-sub',
      'cockpit-read-val', 'cockpit-read-sub',
      'cockpit-digest-val', 'cockpit-digest-sub',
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

  function getApiRoute() {
    try {
      const r = localStorage.getItem(STORAGE_API_ROUTE);
      if (r === 'cf') return 'cf';
      if (r === 'hk') return 'hk';
    } catch (_) {}
    return 'hk';
  }

  function resolveApiUrl() {
    try {
      const route = localStorage.getItem(STORAGE_API_ROUTE);
      if (route === 'cf') return DIRECT_CF_URL;
      if (route === 'hk') return HK_PROXY_URL;
      const saved = (localStorage.getItem(STORAGE_API_URL) || '').trim().replace(/\/+$/, '');
      if (!saved || saved === LEGACY_WORKERS_URL) return HK_PROXY_URL;
      return saved;
    } catch (_) {
      return HK_PROXY_URL;
    }
  }

  function setApiRoute(route) {
    const next = route === 'cf' ? 'cf' : 'hk';
    const nextUrl = next === 'cf' ? DIRECT_CF_URL : HK_PROXY_URL;
    try {
      localStorage.setItem(STORAGE_API_ROUTE, next);
      localStorage.setItem(STORAGE_API_URL, nextUrl);
    } catch (_) {}
    syncSettingsUI();
    window.dispatchEvent(new CustomEvent('aiweb:api-route-changed', { detail: { route: next, url: nextUrl } }));
    showGlobalToast(next === 'cf' ? '已切换为直连 Cloudflare（不消耗中转机流量）' : '已切换为香港中转线路');
  }

  function getReaderAutoFetch() {
    try {
      return localStorage.getItem(STORAGE_READER_AUTOFETCH) === '1';
    } catch (_) {
      return false;
    }
  }

  function setReaderAutoFetch(enabled) {
    try {
      localStorage.setItem(STORAGE_READER_AUTOFETCH, enabled ? '1' : '0');
    } catch (_) {}
    showGlobalToast(enabled ? '已开启阅读器自动抓取原文' : '已关闭自动抓取（默认 0 请求按需加载）');
  }

  function getCachePriority() {
    try {
      return localStorage.getItem(STORAGE_CACHE_PRIORITY) !== '0';
    } catch (_) {
      return true;
    }
  }

  function setCachePriority(enabled) {
    try {
      localStorage.setItem(STORAGE_CACHE_PRIORITY, enabled ? '1' : '0');
    } catch (_) {}
    showGlobalToast(enabled ? '已开启省流缓存优先（TTL + ETag/304）' : '已关闭本地优先缓存（每次请求校对服务端）');
  }

  function getBeijingDateStr() {
    return new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);
  }

  function isTradingHoursBeijing() {
    const bj = new Date(Date.now() + 8 * 3600 * 1000);
    const day = bj.getUTCDay();
    if (day === 0 || day === 6) return false;
    const mins = bj.getUTCHours() * 60 + bj.getUTCMinutes();
    return (mins >= 9 * 60 + 15 && mins <= 11 * 60 + 35) || (mins >= 13 * 60 && mins <= 16 * 60 + 10);
  }

  function readDataCache(cacheKey) {
    try {
      const raw = localStorage.getItem(`${CACHE_KEY_PREFIX}${cacheKey}`);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' && parsed.data !== undefined ? parsed : null;
    } catch (_) {
      return null;
    }
  }

  function writeDataCache(cacheKey, entry) {
    try {
      localStorage.setItem(`${CACHE_KEY_PREFIX}${cacheKey}`, JSON.stringify(entry));
    } catch (_) {}
  }

  function clearDataCache() {
    try {
      const keys = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith(CACHE_KEY_PREFIX)) keys.push(k);
      }
      keys.forEach((k) => localStorage.removeItem(k));
    } catch (_) {}
    showGlobalToast('已清空本地接口缓存');
  }

  async function cachedGetJson(path, { cacheKey, ttlMs = 15 * 60 * 1000, force = false, isStillFresh = null, timeoutMs = 8000 } = {}) {
    const entry = cacheKey ? readDataCache(cacheKey) : null;
    const cachePriority = getCachePriority();
    if (!force && cachePriority && entry) {
      const fresh = typeof isStillFresh === 'function' ? Boolean(isStillFresh(entry)) : Date.now() - (Number(entry.ts) || 0) < ttlMs;
      if (fresh) {
        return { data: entry.data, fromCache: true, status: 200, etag: entry.etag || '' };
      }
    }

    const headers = {};
    if (entry?.etag) headers['If-None-Match'] = entry.etag;

    try {
      const res = await fetchWithTimeout(`${resolveApiUrl()}${path}`, { method: 'GET', headers }, timeoutMs);
      if (res.status === 304 && entry) {
        const nextEntry = { ...entry, ts: Date.now(), bjDate: getBeijingDateStr() };
        if (cacheKey) writeDataCache(cacheKey, nextEntry);
        return { data: entry.data, fromCache: true, status: 304, etag: entry.etag || '' };
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (entry) return { data: entry.data, fromCache: true, stale: true, status: res.status, etag: entry.etag || '' };
        const err = new Error(data.error || `HTTP ${res.status}`);
        err.status = res.status;
        throw err;
      }
      const etag = res.headers.get('ETag') || '';
      if (cacheKey) {
        writeDataCache(cacheKey, { ts: Date.now(), etag, data, bjDate: getBeijingDateStr() });
      }
      return { data, fromCache: false, status: res.status, etag };
    } catch (err) {
      if (entry) {
        return { data: entry.data, fromCache: true, stale: true, status: 0, etag: entry.etag || '' };
      }
      throw err;
    }
  }

  function readToken() {
    const raw = sessionStorage.getItem(STORAGE_TOKEN_SESSION) || localStorage.getItem(STORAGE_TOKEN_LOCAL);
    if (!raw) return '';
    try {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.token && (!parsed.expiresAt || parsed.expiresAt > Date.now() + 30000)) {
        return parsed.token;
      }
    } catch (_) {}
    return '';
  }

  function isCloudUnlocked() {
    return Boolean(readToken());
  }

  function showGlobalToast(msg, isError = false) {
    if (!els.globalToast) return;
    els.globalToast.textContent = msg;
    els.globalToast.className = `global-toast ${isError ? 'is-error' : ''}`;
    els.globalToast.hidden = false;
    clearTimeout(showGlobalToast._t);
    showGlobalToast._t = setTimeout(() => {
      if (els.globalToast) els.globalToast.hidden = true;
    }, 3000);
  }

  function formatBeijingShort(iso) {
    if (!iso) return '--';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return String(iso).slice(0, 16);
    const bj = new Date(d.getTime() + 8 * 3600 * 1000);
    return `${String(bj.getUTCMonth() + 1).padStart(2, '0')}-${String(bj.getUTCDate()).padStart(2, '0')} ${String(bj.getUTCHours()).padStart(2, '0')}:${String(bj.getUTCMinutes()).padStart(2, '0')}`;
  }

  function formatUpdateTime(iso) {
    const date = new Date(iso || '');
    return Number.isNaN(date.getTime()) ? '' : formatBeijingShort(date.toISOString());
  }

  function getCurrentContextLabel() {
    const tab = window.AppShell?.getActiveTab?.() || 'calendar';
    if (tab === 'markets') {
      const mode = window.SignalRadarApp?.getMode?.() || 'radar';
      return `行情 > ${mode === 'board' ? '行情看板' : '信号雷达'}`;
    }
    if (tab === 'feeds') {
      const mode = window.FeedsApp?.getViewMode?.() || 'digests';
      return `信息 > ${mode === 'local-life' ? '本地生活' : mode === 'stream' ? '实时资讯流' : 'AI 精选简报'}`;
    }
    if (tab === 'vault') {
      const sub = window.VaultApp?.getSubTab?.() || 'budget';
      const map = { budget: '消费额度', books: '书单同步', assets: '个人资产表', notes: '闪念' };
      return `记录 > ${map[sub] || '消费额度'}`;
    }
    const tool = window.AppShell?.getActiveSubView?.() || 'calendar';
    const toolMap = { calendar: '通用日历', rail: '高铁放松', review: '周复盘' };
    return `工具 > ${toolMap[tool] || '通用日历'}`;
  }

  // =========================================================================
  // Offline-First Sync Queue
  // =========================================================================

  function loadQueue() {
    try {
      const raw = JSON.parse(localStorage.getItem(STORAGE_SYNC_QUEUE) || '[]');
      return Array.isArray(raw) ? raw : [];
    } catch (_) {
      return [];
    }
  }

  function saveQueue() {
    try {
      localStorage.setItem(STORAGE_SYNC_QUEUE, JSON.stringify(state.queue.slice(-200)));
    } catch (_) {}
    renderSyncQueueUI();
  }

  function renderSyncQueueUI() {
    const n = state.queue.length;
    if (els.syncQueuePill) els.syncQueuePill.hidden = n === 0;
    if (els.syncQueueCount) els.syncQueueCount.textContent = String(n);
    if (els.settingsSyncStatus) {
      if (state.isFlushing) els.settingsSyncStatus.textContent = `正在同步 ${n} 条待传记录…`;
      else if (n === 0) els.settingsSyncStatus.textContent = navigator.onLine ? '全部记录已与云端同步' : '当前离线（新操作将自动暂存队列）';
      else els.settingsSyncStatus.textContent = `有 ${n} 条离线记录待同步`;
    }
    if (els.settingsSyncBtn) {
      els.settingsSyncBtn.disabled = state.isFlushing || n === 0;
      els.settingsSyncBtn.textContent = state.isFlushing ? '同步中…' : '立即同步';
    }
  }

  function enqueue(entry) {
    const item = {
      qid: `q_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      path: entry.path,
      method: entry.method || 'POST',
      body: entry.body !== undefined ? entry.body : null,
      label: entry.label || '记录更新',
      dedupeKey: entry.dedupeKey || '',
      createdAt: new Date().toISOString(),
    };
    if (item.dedupeKey) {
      const idx = state.queue.findIndex((q) => q.dedupeKey === item.dedupeKey);
      if (idx >= 0) {
        state.queue[idx] = item;
        saveQueue();
        return item;
      }
    }
    state.queue.push(item);
    saveQueue();
    return item;
  }

  async function fetchWithTimeout(url, options = {}, timeoutMs = 8000) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      return await fetch(url, { ...options, signal: ctrl.signal });
    } finally {
      clearTimeout(timer);
    }
  }

  async function requestOrQueue(path, options = {}, meta = {}) {
    const method = (options.method || 'POST').toUpperCase();
    const token = readToken();
    const apiUrl = resolveApiUrl();
    const bodyObj = options.body !== undefined
      ? (typeof options.body === 'string' ? JSON.parse(options.body) : options.body)
      : null;

    if (!navigator.onLine) {
      enqueue({ path, method, body: bodyObj, label: meta.label, dedupeKey: meta.dedupeKey });
      showGlobalToast(`离线模式：${meta.label || '变更'}已加入待同步队列`);
      return { ok: true, queued: true };
    }

    try {
      const headers = {
        ...(bodyObj !== null ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(options.headers || {}),
      };
      const res = await fetchWithTimeout(`${apiUrl}${path}`, {
        method,
        headers,
        body: bodyObj !== null ? JSON.stringify(bodyObj) : undefined,
      }, meta.timeoutMs || 8000);
      const data = await res.json().catch(() => ({}));
      if (res.status === 401) {
        window.dispatchEvent(new CustomEvent('aiweb:auth-expired', { detail: { message: data.error || '会话已过期，请重新解锁' } }));
        const err = new Error(data.error || '会话已过期');
        err.status = 401;
        throw err;
      }
      if (!res.ok) {
        if (res.status >= 500) {
          enqueue({ path, method, body: bodyObj, label: meta.label, dedupeKey: meta.dedupeKey });
          showGlobalToast(`云端繁忙：${meta.label || '变更'}已加入待同步队列`);
          return { ok: true, queued: true };
        }
        const err = new Error(data.error || `请求失败 (${res.status})`);
        err.status = res.status;
        throw err;
      }
      return data;
    } catch (err) {
      if (err && (err.status === 401 || (err.status >= 400 && err.status < 500))) throw err;
      enqueue({ path, method, body: bodyObj, label: meta.label, dedupeKey: meta.dedupeKey });
      showGlobalToast(`弱网暂存：${meta.label || '变更'}已入队，恢复网络自动补传`);
      return { ok: true, queued: true };
    }
  }

  async function flushQueue({ silent = false } = {}) {
    if (state.isFlushing || state.queue.length === 0) {
      renderSyncQueueUI();
      return { synced: 0, remaining: state.queue.length };
    }
    if (!navigator.onLine) {
      if (!silent) showGlobalToast('当前仍处于离线状态，恢复网络后会自动同步', true);
      renderSyncQueueUI();
      return { synced: 0, remaining: state.queue.length };
    }
    const token = readToken();
    if (!token) {
      if (!silent) showGlobalToast('请先前往「记录」页签解锁口令后再同步云端', true);
      renderSyncQueueUI();
      return { synced: 0, remaining: state.queue.length };
    }

    state.isFlushing = true;
    renderSyncQueueUI();
    const apiUrl = resolveApiUrl();
    let synced = 0;

    try {
      while (state.queue.length > 0) {
        const head = state.queue[0];
        try {
          const res = await fetchWithTimeout(`${apiUrl}${head.path}`, {
            method: head.method,
            headers: {
              ...(head.body !== null ? { 'Content-Type': 'application/json' } : {}),
              Authorization: `Bearer ${token}`,
            },
            body: head.body !== null ? JSON.stringify(head.body) : undefined,
          }, 10000);
          if (res.status === 401) {
            window.dispatchEvent(new CustomEvent('aiweb:auth-expired', { detail: { message: '会话已过期，待同步队列已保留' } }));
            break;
          }
          if (res.ok || (res.status >= 400 && res.status < 500)) {
            // 4xx on replay (e.g. item already deleted) drops cleanly so queue doesn't stall forever
            state.queue.shift();
            if (res.ok) synced++;
            saveQueue();
          } else {
            break;
          }
        } catch (_) {
          break;
        }
      }
    } finally {
      state.isFlushing = false;
      renderSyncQueueUI();
    }

    if (synced > 0) {
      if (!silent) showGlobalToast(`已静默补传 ${synced} 条离线记录至 D1`);
      window.dispatchEvent(new CustomEvent('aiweb:sync-flushed', { detail: { synced, remaining: state.queue.length } }));
    }
    return { synced, remaining: state.queue.length };
  }

  // =========================================================================
  // Quiet / Anti-Anxiety Mode (静默勿扰)
  // =========================================================================

  function setQuietMode(enabled, persist = true) {
    state.quiet = Boolean(enabled);
    document.documentElement.setAttribute('data-quiet', state.quiet ? '1' : '0');
    if (persist) {
      try { localStorage.setItem(STORAGE_QUIET_MODE, state.quiet ? '1' : '0'); } catch (_) {}
    }
    if (els.btnQuietMode) {
      els.btnQuietMode.classList.toggle('active', state.quiet);
      els.btnQuietMode.setAttribute('aria-pressed', String(state.quiet));
      els.btnQuietMode.title = state.quiet ? '静默勿扰已开启（点击恢复实时行情与角标）' : '开启静默/防紧绷模式';
    }
    if (els.marketsQuietBanner) els.marketsQuietBanner.hidden = !state.quiet;
    if (els.feedsQuietBanner) els.feedsQuietBanner.hidden = !state.quiet;
    refreshCockpit();
  }

  // =========================================================================
  // Unified Settings Modal (⚙)
  // =========================================================================

  function switchSettingsTab(tabKey) {
    const unlocked = isCloudUnlocked();
    const allowed = unlocked ? ['appearance', 'network', 'ai', 'app'] : ['appearance', 'network', 'app'];
    const target = allowed.includes(tabKey) ? tabKey : 'appearance';
    state.settingsTab = target;
    if (els.settingsTabAi) els.settingsTabAi.hidden = !unlocked;
    if (els.settingsTabs) {
      els.settingsTabs.querySelectorAll('[data-stab]').forEach((btn) => {
        const act = btn.dataset.stab === target;
        btn.classList.toggle('active', act);
        btn.setAttribute('aria-selected', String(act));
      });
    }
    document.querySelectorAll('#settings-modal .settings-tab-panel').forEach((panel) => {
      panel.hidden = panel.dataset.spanel !== target;
    });
  }

  function syncSettingsUI() {
    const curPal = document.documentElement.getAttribute('data-palette') || 'titanium';
    if (els.settingsPaletteGrid) {
      els.settingsPaletteGrid.querySelectorAll('.settings-pal-btn').forEach((btn) => {
        const act = btn.dataset.palette === curPal;
        btn.classList.toggle('active', act);
        btn.setAttribute('aria-checked', String(act));
      });
    }
    const curTheme = document.documentElement.getAttribute('data-theme') || 'dark';
    if (els.settingsThemeLabel) {
      els.settingsThemeLabel.textContent = curTheme === 'dark' ? '深色模式（点击切浅色）' : '浅色模式（点击切深色）';
    }
    const curScheme = document.documentElement.getAttribute('data-color-scheme') || 'cn';
    if (els.settingsColorLabel) {
      els.settingsColorLabel.textContent = curScheme === 'cn' ? '红涨绿跌（点击切换）' : '绿涨红跌（点击切换）';
    }
    if (els.settingsReaderAutofetch) {
      els.settingsReaderAutofetch.checked = getReaderAutoFetch();
    }
    if (els.settingsCachePriority) {
      els.settingsCachePriority.checked = getCachePriority();
    }
    const curRoute = getApiRoute();
    if (els.settingsApiRouteGroup) {
      els.settingsApiRouteGroup.querySelectorAll('[data-api-route]').forEach((btn) => {
        const act = btn.dataset.apiRoute === curRoute;
        btn.classList.toggle('active', act);
        btn.setAttribute('aria-pressed', String(act));
      });
    }
    if (els.settingsApiRouteHint) {
      els.settingsApiRouteHint.textContent = curRoute === 'cf'
        ? `当前：${DIRECT_CF_URL}（适合可直连 CF 的网络，零消耗中转机）`
        : `当前：${HK_PROXY_URL}（国内手机推荐，经香港机中转）`;
    }
    if (els.settingsPwaBtn) {
      const standalone = window.PwaHelper?.isStandalone?.() || false;
      els.settingsPwaBtn.disabled = standalone;
      if (els.settingsPwaLabel) {
        els.settingsPwaLabel.textContent = standalone ? '已作为 App 运行' : '查看指引 ↗';
      }
    }
    if (els.settingsVersionLabel) {
      els.settingsVersionLabel.textContent = `AI Assistant · ${APP_VERSION}`;
    }
    switchSettingsTab(state.settingsTab);
    renderSyncQueueUI();
  }

  function openSettingsModal() {
    if (!els.settingsModal || !els.settingsModal.hidden) return;
    state.settingsTab = 'appearance';
    syncSettingsUI();
    window.AiChatApp?.syncSettingsVisibility?.();
    els.settingsModal.hidden = false;
    document.body.style.overflow = 'hidden';
    if (!state.settingsHistoryPushed) {
      try {
        history.pushState({ aiwebModal: 'settings' }, '');
        state.settingsHistoryPushed = true;
      } catch (_) {}
    }
  }

  function closeSettingsModal(fromPopState = false) {
    if (!els.settingsModal || els.settingsModal.hidden) return;
    els.settingsModal.hidden = true;
    document.body.style.overflow = '';
    if (state.settingsHistoryPushed && !fromPopState) {
      state.settingsHistoryPushed = false;
      try {
        if (history.state && history.state.aiwebModal === 'settings') history.back();
      } catch (_) {}
    } else if (fromPopState) {
      state.settingsHistoryPushed = false;
    }
  }

  // =========================================================================
  // Top-left【反馈】Inbox (D1 app_feedback + localStorage fallback)
  // =========================================================================

  function loadLocalFeedback() {
    try {
      const raw = JSON.parse(localStorage.getItem(STORAGE_LOCAL_FB) || '[]');
      return Array.isArray(raw) ? raw : [];
    } catch (_) {
      return [];
    }
  }

  function saveLocalFeedback() {
    try {
      localStorage.setItem(STORAGE_LOCAL_FB, JSON.stringify(state.feedbackList.slice(0, 200)));
    } catch (_) {}
  }

  function renderFeedbackBadge() {
    const openCount = state.feedbackList.filter((f) => f.status === 'open').length;
    if (els.feedbackOpenBadge) {
      els.feedbackOpenBadge.textContent = String(openCount);
      els.feedbackOpenBadge.hidden = openCount === 0;
    }
  }

  function syncFeedbackFromSnapshot(list) {
    if (Array.isArray(list)) {
      state.feedbackList = list;
      saveLocalFeedback();
      renderFeedbackBadge();
      if (els.feedbackModal && !els.feedbackModal.hidden) renderFeedbackList();
    }
  }

  function renderFeedbackList() {
    if (!els.feedbackList) return;
    const unlocked = isCloudUnlocked();
    if (els.feedbackModeHint) {
      els.feedbackModeHint.textContent = unlocked
        ? '已连接 Cloudflare D1，反馈将实时入库便于批量修复'
        : '未解锁口令：反馈先暂存本机，解锁「记录」后自动上传 D1';
    }
    const filtered = state.feedbackList.filter((f) => state.fbFilter === 'all' || f.status === state.fbFilter);
    if (filtered.length === 0) {
      els.feedbackList.innerHTML = '<div class="fb-empty">暂无符合筛选条件的反馈记录</div>';
      return;
    }
    els.feedbackList.innerHTML = filtered
      .map((f) => `
        <article class="fb-item st-${escapeHtml(f.status || 'open')}" data-fb-id="${escapeHtml(f.id)}">
          <div class="fb-item-head">
            <span class="fb-cat-pill cat-${escapeHtml(f.category || 'bug')}">${escapeHtml(FB_CAT_LABELS[f.category] || 'Bug')}</span>
            <span class="fb-ctx">${escapeHtml(f.context_view || '通用')} · ${escapeHtml(f.viewport || '')}${f.app_version ? ` · ${escapeHtml(f.app_version)}` : ''}</span>
            <button type="button" class="event-del" data-del-fb="${escapeHtml(f.id)}" aria-label="删除反馈">×</button>
          </div>
          <p class="fb-item-text">${escapeHtml(f.content)}</p>
          <div class="fb-item-foot">
            <span class="fb-time tabular">${escapeHtml(formatBeijingShort(f.created_at))}</span>
            <select class="fb-status-sel st-${escapeHtml(f.status || 'open')}" data-fb-status="${escapeHtml(f.id)}" aria-label="切换反馈状态">
              <option value="open" ${f.status === 'open' ? 'selected' : ''}>待修复</option>
              <option value="done" ${f.status === 'done' ? 'selected' : ''}>已修复</option>
              <option value="deferred" ${f.status === 'deferred' ? 'selected' : ''}>暂缓</option>
            </select>
          </div>
        </article>
      `)
      .join('');
  }

  async function openFeedbackModal() {
    if (!els.feedbackModal) return;
    if (els.feedbackContextPreview) {
      const ctx = getCurrentContextLabel();
      els.feedbackContextPreview.textContent = `自动附带：${ctx} · ${window.innerWidth}×${window.innerHeight} · ${APP_VERSION}`;
    }
    renderFeedbackList();
    els.feedbackModal.hidden = false;
    document.body.style.overflow = 'hidden';
    if (!state.fbHistoryPushed) {
      try {
        history.pushState({ aiwebModal: 'feedback' }, '');
        state.fbHistoryPushed = true;
      } catch (_) {}
    }
    if (isCloudUnlocked() && navigator.onLine) {
      try {
        const res = await fetchWithTimeout(`${resolveApiUrl()}/api/feedback`, {
          headers: { Authorization: `Bearer ${readToken()}` },
        }, 6000);
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data.feedback)) {
            syncFeedbackFromSnapshot(data.feedback);
          }
        }
      } catch (_) {}
    }
  }

  function closeFeedbackModal(fromPopState = false) {
    if (!els.feedbackModal || els.feedbackModal.hidden) return;
    els.feedbackModal.hidden = true;
    document.body.style.overflow = '';
    if (state.fbHistoryPushed && !fromPopState) {
      state.fbHistoryPushed = false;
      try {
        if (history.state && history.state.aiwebModal === 'feedback') history.back();
      } catch (_) {}
    } else if (fromPopState) {
      state.fbHistoryPushed = false;
    }
  }

  async function handleFeedbackSubmit(e) {
    e.preventDefault();
    const content = (els.feedbackContent?.value || '').trim();
    if (!content) return;
    const nowIso = new Date().toISOString();
    const item = {
      id: `fb_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      category: state.fbCategory || 'bug',
      content,
      status: 'open',
      context_view: getCurrentContextLabel(),
      viewport: `${window.innerWidth}×${window.innerHeight}`,
      app_version: APP_VERSION,
      created_at: nowIso,
      updated_at: nowIso,
    };
    state.feedbackList.unshift(item);
    saveLocalFeedback();
    if (els.feedbackContent) els.feedbackContent.value = '';
    renderFeedbackBadge();
    renderFeedbackList();

    if (isCloudUnlocked()) {
      const res = await requestOrQueue('/api/feedback', { method: 'POST', body: item }, { label: '问题反馈' }).catch(() => null);
      if (res && !res.queued) showGlobalToast('反馈已写入云端收件箱');
    } else {
      showGlobalToast('反馈已暂存本机（解锁后可同步云端）');
    }
  }

  async function handleFeedbackStatusChange(id, status) {
    state.feedbackList = state.feedbackList.map((f) =>
      f.id === id ? { ...f, status, updated_at: new Date().toISOString() } : f
    );
    saveLocalFeedback();
    renderFeedbackBadge();
    renderFeedbackList();
    if (isCloudUnlocked()) {
      await requestOrQueue(`/api/feedback/${encodeURIComponent(id)}`, { method: 'PUT', body: { status } }, { label: '更新反馈状态', dedupeKey: `fb_put_${id}` }).catch(() => {});
    }
  }

  async function handleFeedbackDelete(id) {
    state.feedbackList = state.feedbackList.filter((f) => f.id !== id);
    saveLocalFeedback();
    renderFeedbackBadge();
    renderFeedbackList();
    if (isCloudUnlocked()) {
      await requestOrQueue(`/api/feedback/${encodeURIComponent(id)}`, { method: 'DELETE' }, { label: '删除反馈' }).catch(() => {});
    }
  }

  // =========================================================================
  // Today 2×2 Cockpit (on 工具 Tab)
  // =========================================================================

  function readLocalCockpitFallback() {
    try {
      const raw = JSON.parse(localStorage.getItem(STORAGE_LOCAL_DATA) || '{}');
      const today = new Date().toISOString().slice(0, 10);
      const settings = raw.settings || {};
      const quota = Number(settings.daily_improve_quota) > 0 ? Number(settings.daily_improve_quota) : 50;
      const spent = (Array.isArray(raw.expenses) ? raw.expenses : [])
        .filter((e) => e.date === today && e.category === 'self_care')
        .reduce((a, b) => a + (Number(b.amount) || 0), 0);
      const curYear = String(new Date().getFullYear());
      const books = Array.isArray(raw.books) ? raw.books : [];
      const doneThisYear = books.filter((b) => b.status === 'done' && String(b.updated_at || '').startsWith(curYear)).length;
      const readingGoal = Number(settings.reading_year_goal) > 0 ? Number(settings.reading_year_goal) : 12;
      return {
        unlockedOrLocal: (raw.expenses && raw.expenses.length > 0) || (raw.books && raw.books.length > 0) || (raw.assets && raw.assets.length > 0),
        dailyQuota: quota,
        todayImproveSpent: spent,
        doneThisYear,
        readingGoal,
      };
    } catch (_) {
      return { unlockedOrLocal: false, dailyQuota: 50, todayImproveSpent: 0, doneThisYear: 0, readingGoal: 12 };
    }
  }

  function refreshCockpit() {
    if (!els.todayCockpit) return;
    const vaultSum = window.VaultApp?.getCockpitSummary?.() || null;
    const fb = readLocalCockpitFallback();

    // ① Today self-care spending余量
    if (els.cockpitSpendVal && els.cockpitSpendSub) {
      if (vaultSum && vaultSum.unlocked) {
        const rem = Math.max(0, vaultSum.dailyQuota - vaultSum.todayImproveSpent);
        els.cockpitSpendVal.textContent = vaultSum.masked ? '¥****' : `余 ¥${rem.toFixed(0)}`;
        els.cockpitSpendSub.textContent = vaultSum.masked
          ? '免纠结改善额度'
          : `额度 ¥${vaultSum.dailyQuota} · 已用 ¥${vaultSum.todayImproveSpent.toFixed(0)}`;
      } else if (fb.unlockedOrLocal) {
        const rem = Math.max(0, fb.dailyQuota - fb.todayImproveSpent);
        els.cockpitSpendVal.textContent = `余 ¥${rem.toFixed(0)}`;
        els.cockpitSpendSub.textContent = `本机 · 今日额度 ¥${fb.dailyQuota}`;
      } else {
        els.cockpitSpendVal.textContent = '点击解锁';
        els.cockpitSpendSub.textContent = '查看今日改善额度余量';
      }
    }

    // ② Signal Radar one-liner
    if (els.cockpitRadarVal && els.cockpitRadarSub) {
      if (state.quiet) {
        els.cockpitRadarVal.textContent = '静默模式';
        els.cockpitRadarSub.textContent = '已隐藏行情提醒与涨跌';
      } else {
        const sigSum = window.SignalRadarApp?.getSummary?.() || state.prefetchedRadar;
        if (sigSum && sigSum.headline) {
          els.cockpitRadarVal.textContent = sigSum.blocked ? '风险门拦截' : `${sigSum.oppCount} 机会 / ${sigSum.riskCount} 风险`;
          const updated = formatUpdateTime(sigSum.updatedAt);
          els.cockpitRadarSub.textContent = updated ? `更新于 ${updated}` : sigSum.headline;
        } else {
          els.cockpitRadarVal.textContent = '等待加载';
          els.cockpitRadarSub.textContent = '点击直达信号雷达';
        }
      }
    }

    // ③ Annual reading progress
    if (els.cockpitReadVal && els.cockpitReadSub) {
      if (vaultSum && vaultSum.unlocked) {
        els.cockpitReadVal.textContent = `${vaultSum.doneThisYear} / ${vaultSum.readingGoal} 本`;
        const pct = vaultSum.readingGoal > 0 ? Math.min(100, Math.round((vaultSum.doneThisYear / vaultSum.readingGoal) * 100)) : 0;
        els.cockpitReadSub.textContent = `年度阅读完成 ${pct}%`;
      } else if (fb.unlockedOrLocal) {
        els.cockpitReadVal.textContent = `${fb.doneThisYear} / ${fb.readingGoal} 本`;
        els.cockpitReadSub.textContent = '本机书单年度进度';
      } else {
        els.cockpitReadVal.textContent = '年度书单';
        els.cockpitReadSub.textContent = '解锁查看阅读刻度';
      }
    }

    // ④ Latest AI Digest TL;DR
    if (els.cockpitDigestVal && els.cockpitDigestSub) {
      const dg = window.FeedsApp?.getLatestDigest?.() || state.prefetchedDigest;
      if (dg && dg.title) {
        const updated = formatUpdateTime(dg.created_at);
        els.cockpitDigestVal.textContent = updated ? `${updated} 更新` : '最新简报';
        els.cockpitDigestVal.title = updated ? '北京时间' : '';
        els.cockpitDigestSub.textContent = dg.tldr || dg.title;
      } else {
        els.cockpitDigestVal.textContent = 'AI 简报';
        els.cockpitDigestSub.textContent = '点击阅读今日速览';
      }
    }
  }

  async function prefetchCockpitPublic() {
    if (state.isPrefetchingCockpit) return;
    state.isPrefetchingCockpit = true;
    const ttlMs = isTradingHoursBeijing() ? 5 * 60 * 1000 : 30 * 60 * 1000;
    try {
      const res = await cachedGetJson('/api/cockpit/lite', { cacheKey: 'cockpit_lite', ttlMs, timeoutMs: 6000 });
      const data = res?.data;
      if (data?.radar) {
        state.prefetchedRadar = {
          oppCount: Number(data.radar.oppCount) || 0,
          riskCount: Number(data.radar.riskCount) || 0,
          blocked: Boolean(data.radar.blocked),
          headline: data.radar.headline || '风险门状态已更新',
          updatedAt: data.radar.updatedAt,
        };
      }
      if (data?.digest) {
        state.prefetchedDigest = data.digest;
      }
      refreshCockpit();
    } catch (_) {
      // Silently fail; cockpit keeps graceful placeholders
    } finally {
      state.isPrefetchingCockpit = false;
    }
  }

  // =========================================================================
  // Unified Bottom-Sheet Touch Drag-to-Close Gestures
  // =========================================================================

  function initBottomSheetGestures() {
    document.querySelectorAll('.pwa-modal').forEach((modal) => {
      const sheet = modal.querySelector('.pwa-modal-sheet');
      const backdrop = modal.querySelector('.pwa-modal-backdrop');
      if (!sheet || sheet.dataset.dragBound === '1') return;
      sheet.dataset.dragBound = '1';

      let startY = 0;
      let startX = 0;
      let startTime = 0;
      let dragging = false;
      let eligible = false;
      let fromHeader = false;
      let activeScroller = null;
      let lastDy = 0;

      const findScroller = (target) => {
        let el = target;
        while (el && el !== sheet) {
          if (el.nodeType === 1) {
            const st = getComputedStyle(el);
            if ((st.overflowY === 'auto' || st.overflowY === 'scroll') && el.scrollHeight > el.clientHeight + 2) {
              return el;
            }
          }
          el = el.parentElement;
        }
        return sheet;
      };

      const resetVisual = (animate = true) => {
        if (animate) {
          sheet.style.transition = 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)';
          if (backdrop) backdrop.style.transition = 'opacity 220ms ease';
        } else {
          sheet.style.transition = '';
          if (backdrop) backdrop.style.transition = '';
        }
        sheet.style.transform = '';
        if (backdrop) backdrop.style.opacity = '';
        sheet.classList.remove('is-sheet-dragging');
        if (animate) {
          setTimeout(() => {
            sheet.style.transition = '';
            if (backdrop) backdrop.style.transition = '';
          }, 240);
        }
      };

      sheet.addEventListener('touchstart', (e) => {
        if (modal.hidden || !e.touches || e.touches.length !== 1) {
          eligible = false;
          return;
        }
        const target = e.target;
        if (target.closest('canvas, #rk-stage, input[type="range"], select, textarea')) {
          eligible = false;
          return;
        }
        fromHeader = Boolean(target.closest('.sheet-grabber, .pwa-modal-head, .rk-head, .feed-reader-topbar, .aic-topbar'));
        activeScroller = findScroller(target);
        if (!fromHeader && activeScroller && activeScroller.scrollTop > 1) {
          eligible = false;
          return;
        }
        eligible = true;
        dragging = false;
        lastDy = 0;
        startY = e.touches[0].clientY;
        startX = e.touches[0].clientX;
        startTime = Date.now();
      }, { passive: true });

      sheet.addEventListener('touchmove', (e) => {
        if (!eligible || !e.touches || e.touches.length !== 1) return;
        const dy = e.touches[0].clientY - startY;
        const dx = e.touches[0].clientX - startX;

        if (!dragging) {
          if (dy <= 6 || Math.abs(dx) > dy * 1.1) {
            if (Math.abs(dx) > 10 || dy < -6) eligible = false;
            return;
          }
          if (!fromHeader && activeScroller && activeScroller.scrollTop > 1) {
            eligible = false;
            return;
          }
          dragging = true;
          sheet.style.transition = 'none';
          if (backdrop) backdrop.style.transition = 'none';
          sheet.classList.add('is-sheet-dragging');
        }

        if (dy < 0) {
          lastDy = 0;
          sheet.style.transform = 'translateY(0px)';
          if (backdrop) backdrop.style.opacity = '';
          return;
        }
        lastDy = dy;
        sheet.style.transform = `translateY(${Math.round(dy)}px)`;
        if (backdrop) {
          const ratio = Math.max(0.15, 1 - dy / 340);
          backdrop.style.opacity = String(ratio);
        }
        if (e.cancelable) e.preventDefault();
      }, { passive: false });

      const onTouchEnd = () => {
        if (!eligible && !dragging) return;
        const elapsed = Math.max(1, Date.now() - startTime);
        const velocity = lastDy / elapsed; // px/ms
        const shouldClose = dragging && (lastDy >= 80 || (velocity >= 0.55 && lastDy >= 32));
        eligible = false;
        dragging = false;

        if (shouldClose) {
          sheet.style.transition = 'transform 180ms ease-in';
          if (backdrop) backdrop.style.transition = 'opacity 180ms ease-in';
          sheet.style.transform = 'translateY(105%)';
          if (backdrop) backdrop.style.opacity = '0';
          setTimeout(() => {
            sheet.style.transition = '';
            sheet.style.transform = '';
            if (backdrop) {
              backdrop.style.transition = '';
              backdrop.style.opacity = '';
            }
            sheet.classList.remove('is-sheet-dragging');
            const closeBtn = modal.querySelector('#settings-close, #feedback-close, #rk-close, #rpin-close, #vexp-close, #aedit-close, #pwa-modal-close, #radar-rules-close, #feed-reader-close, #aic-close');
            if (closeBtn) closeBtn.click();
            else {
              modal.hidden = true;
              document.body.style.overflow = '';
            }
          }, 180);
        } else if (lastDy > 0) {
          resetVisual(true);
        } else {
          resetVisual(false);
        }
        lastDy = 0;
      };

      sheet.addEventListener('touchend', onTouchEnd, { passive: true });
      sheet.addEventListener('touchcancel', onTouchEnd, { passive: true });
    });
  }

  // =========================================================================
  // Event Bindings & Init
  // =========================================================================

  function bindEvents() {
    // Nav re-tap / double-tap scroll to top (capture phase so we check BEFORE switchTab)
    document.querySelectorAll('.primary-tab').forEach((tabBtn) => {
      tabBtn.addEventListener('click', () => {
        if (tabBtn.classList.contains('active') && window.scrollY >= 40) {
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }
      }, true);
    });

    // Double-tap topbar / brand zone scroll to top
    if (els.topbarRowMain) {
      els.topbarRowMain.addEventListener('dblclick', (e) => {
        if (e.target.closest('button, a, input, select')) return;
        if (window.scrollY >= 40) window.scrollTo({ top: 0, behavior: 'smooth' });
      });
    }

    // Quiet mode button
    if (els.btnQuietMode) {
      els.btnQuietMode.addEventListener('click', () => {
        setQuietMode(!state.quiet, true);
        showGlobalToast(state.quiet ? '已开启静默勿扰模式' : '已退出静默勿扰模式');
      });
    }

    // Sync queue pill
    if (els.btnSyncNow) {
      els.btnSyncNow.addEventListener('click', () => flushQueue({ silent: false }));
    }

    // Settings modal triggers
    if (els.btnSettings) els.btnSettings.addEventListener('click', openSettingsModal);
    if (els.settingsClose) els.settingsClose.addEventListener('click', () => closeSettingsModal(false));
    if (els.settingsBackdrop) els.settingsBackdrop.addEventListener('click', () => closeSettingsModal(false));

    if (els.settingsTabs) {
      els.settingsTabs.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-stab]');
        if (!btn) return;
        switchSettingsTab(btn.dataset.stab);
      });
    }
    if (els.settingsReaderAutofetch) {
      els.settingsReaderAutofetch.addEventListener('change', () => setReaderAutoFetch(els.settingsReaderAutofetch.checked));
    }
    if (els.settingsCachePriority) {
      els.settingsCachePriority.addEventListener('change', () => setCachePriority(els.settingsCachePriority.checked));
    }
    if (els.settingsApiRouteGroup) {
      els.settingsApiRouteGroup.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-api-route]');
        if (!btn) return;
        setApiRoute(btn.dataset.apiRoute);
      });
    }
    if (els.btnClearDataCache) {
      els.btnClearDataCache.addEventListener('click', clearDataCache);
    }

    if (els.settingsPaletteGrid) {
      els.settingsPaletteGrid.addEventListener('click', (e) => {
        const opt = e.target.closest('.settings-pal-btn');
        if (!opt) return;
        window.AppShell?.applyPalette?.(opt.dataset.palette, true);
        syncSettingsUI();
      });
    }
    if (els.settingsThemeToggle) {
      els.settingsThemeToggle.addEventListener('click', () => {
        const cur = document.documentElement.getAttribute('data-theme') || 'dark';
        window.AppShell?.applyTheme?.(cur === 'dark' ? 'light' : 'dark', true);
        syncSettingsUI();
      });
    }
    if (els.settingsColorToggle) {
      els.settingsColorToggle.addEventListener('click', () => {
        const cur = document.documentElement.getAttribute('data-color-scheme') || 'cn';
        const next = cur === 'cn' ? 'intl' : 'cn';
        if (window.MarketApp?.applyColorScheme) window.MarketApp.applyColorScheme(next);
        else {
          document.documentElement.setAttribute('data-color-scheme', next);
          localStorage.setItem('mkt_color_scheme', next);
        }
        syncSettingsUI();
      });
    }
    if (els.settingsPwaBtn) {
      els.settingsPwaBtn.addEventListener('click', () => {
        closeSettingsModal(false);
        window.PwaHelper?.openModal?.();
      });
    }
    if (els.settingsSyncBtn) {
      els.settingsSyncBtn.addEventListener('click', () => flushQueue({ silent: false }));
    }

    // Feedback modal triggers
    if (els.btnFeedback) els.btnFeedback.addEventListener('click', openFeedbackModal);
    if (els.feedbackClose) els.feedbackClose.addEventListener('click', () => closeFeedbackModal(false));
    if (els.feedbackBackdrop) els.feedbackBackdrop.addEventListener('click', () => closeFeedbackModal(false));
    if (els.feedbackForm) els.feedbackForm.addEventListener('submit', handleFeedbackSubmit);

    if (els.feedbackCatGroup) {
      els.feedbackCatGroup.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-fb-cat]');
        if (!btn) return;
        state.fbCategory = btn.dataset.fbCat;
        els.feedbackCatGroup.querySelectorAll('[data-fb-cat]').forEach((b) => b.classList.toggle('active', b === btn));
      });
    }
    if (els.feedbackFilterTabs) {
      els.feedbackFilterTabs.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-fb-filter]');
        if (!btn) return;
        state.fbFilter = btn.dataset.fbFilter;
        els.feedbackFilterTabs.querySelectorAll('[data-fb-filter]').forEach((b) => b.classList.toggle('active', b === btn));
        renderFeedbackList();
      });
    }
    if (els.feedbackList) {
      els.feedbackList.addEventListener('change', (e) => {
        const sel = e.target.closest('[data-fb-status]');
        if (sel) handleFeedbackStatusChange(sel.dataset.fbStatus, sel.value);
      });
      els.feedbackList.addEventListener('click', (e) => {
        const del = e.target.closest('[data-del-fb]');
        if (del) handleFeedbackDelete(del.dataset.delFb);
      });
    }

    // Today Cockpit fold toggle & tile jumps
    if (els.btnCockpitToggle && els.todayCockpitBody) {
      const savedOpen = localStorage.getItem(STORAGE_COCKPIT_OPEN) !== '0';
      els.todayCockpitBody.hidden = !savedOpen;
      els.btnCockpitToggle.setAttribute('aria-expanded', String(savedOpen));
      els.btnCockpitToggle.addEventListener('click', () => {
        const nextOpen = els.todayCockpitBody.hidden;
        els.todayCockpitBody.hidden = !nextOpen;
        els.btnCockpitToggle.setAttribute('aria-expanded', String(nextOpen));
        localStorage.setItem(STORAGE_COCKPIT_OPEN, nextOpen ? '1' : '0');
      });
    }
    if (els.todayCockpit) {
      els.todayCockpit.addEventListener('click', (e) => {
        const card = e.target.closest('[data-cockpit-jump]');
        if (!card) return;
        const dest = card.dataset.cockpitJump;
        if (dest === 'spend') {
          window.AppShell?.switchTab?.('vault');
          window.VaultApp?.openSubTab?.('budget');
        } else if (dest === 'radar') {
          window.AppShell?.switchTab?.('markets');
          window.SignalRadarApp?.setMode?.('radar');
        } else if (dest === 'books') {
          window.AppShell?.switchTab?.('vault');
          window.VaultApp?.openSubTab?.('books');
        } else if (dest === 'digest') {
          window.AppShell?.switchTab?.('feeds');
          window.FeedsApp?.setViewMode?.('digests');
        }
      });
    }

    // Hardware / swipe back for core modals
    window.addEventListener('popstate', () => {
      if (els.feedbackModal && !els.feedbackModal.hidden) closeFeedbackModal(true);
      if (els.settingsModal && !els.settingsModal.hidden) closeSettingsModal(true);
    });
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (els.feedbackModal && !els.feedbackModal.hidden) closeFeedbackModal(false);
        if (els.settingsModal && !els.settingsModal.hidden) closeSettingsModal(false);
      }
    });

    // Auto-flush offline queue on connectivity / visibility / auth unlock
    window.addEventListener('online', () => {
      renderSyncQueueUI();
      if (isCloudUnlocked() && state.queue.length > 0) flushQueue({ silent: false });
    });
    window.addEventListener('offline', renderSyncQueueUI);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && navigator.onLine && isCloudUnlocked() && state.queue.length > 0) {
        flushQueue({ silent: true });
      }
    });
    window.addEventListener('aiweb:vault-auth-changed', (ev) => {
      renderFeedbackList();
      refreshCockpit();
      switchSettingsTab(state.settingsTab);
      if (ev?.detail?.unlocked && navigator.onLine && state.queue.length > 0) {
        flushQueue({ silent: false });
      }
    });
    window.addEventListener('aiweb:vault-snapshot-loaded', (ev) => {
      if (ev?.detail?.feedback) syncFeedbackFromSnapshot(ev.detail.feedback);
      refreshCockpit();
    });
  }

  // =========================================================================
  // Global Mobile Soft-Keyboard Viewport Lift Fix (v30)
  // Handles Android resizes-content (inset === 0) AND iOS resizes-visual
  // without ever misclassifying a shrunk keyboard viewport as closed.
  // =========================================================================

  function initKeyboardViewportFix() {
    const root = document.documentElement;
    const vv = window.visualViewport;
    const vk = navigator.virtualKeyboard;
    const orientKey = (w, h) => (w > h ? 'landscape' : 'portrait');
    const restingByOrient = {
      portrait: Math.max(window.innerHeight, vv?.height || 0),
      landscape: Math.max(window.innerHeight, vv?.height || 0),
    };
    let editingUntil = 0;
    let focusOutTimer = 0;
    let frame = 0;
    let followFrame = 0;
    let measured = '';
    let chatWasPinned = false;
    const delays = [50, 160, 320, 560];
    let timers = [];

    function editable(el) {
      return Boolean(el && !el.disabled && !el.readOnly && (
        el.isContentEditable || el.matches?.('textarea, input:not([type]), input:is([type="text"],[type="search"],[type="url"],[type="tel"],[type="email"],[type="password"],[type="number"],[type="date"],[type="time"])')
      ));
    }

    function findScrollableAncestor(el, stopAt) {
      let node = el?.parentElement;
      while (node && node !== stopAt && node !== document.body && node !== document.documentElement) {
        const st = getComputedStyle(node);
        if ((st.overflowY === 'auto' || st.overflowY === 'scroll') && node.scrollHeight > node.clientHeight + 4) {
          return node;
        }
        node = node.parentElement;
      }
      return stopAt && stopAt !== document.body && stopAt.scrollHeight > stopAt.clientHeight + 4 ? stopAt : null;
    }

    function reveal(el, top, bottom) {
      if (document.activeElement !== el || !el.getClientRects().length) return;
      const sheet = el.closest('.pwa-modal-sheet');
      const area = el.closest('.aic-input-shell, .fb-form, .aic-capture-form, .event-form, .vault-inline-form, .notes-form') || el;

      if (sheet) {
        if (el.id === 'aic-input') {
          sheet.scrollTop = 0;
          return;
        }
        const scroller = findScrollableAncestor(el, sheet);
        const containerRect = (scroller || sheet).getBoundingClientRect();
        const min = Math.max(top, containerRect.top) + 10;
        const max = Math.min(bottom, containerRect.bottom) - 12;
        const target = area.getBoundingClientRect().height <= max - min ? area : el;
        const rect = target.getBoundingClientRect();
        if (scroller) {
          if (rect.bottom > max) scroller.scrollTop += Math.ceil(rect.bottom - max + 8);
          else if (rect.top < min) scroller.scrollTop -= Math.ceil(min - rect.top + 8);
        }
        return;
      }

      // Page-level inputs (记录 / 工具 / 行情 / 信息): keep input & submit comfortably above IME
      const innerScroller = findScrollableAncestor(el, null);
      if (innerScroller) {
        const scRect = innerScroller.getBoundingClientRect();
        const elRect = el.getBoundingClientRect();
        if (elRect.bottom > scRect.bottom - 10) {
          innerScroller.scrollTop += Math.ceil(elRect.bottom - scRect.bottom + 16);
        } else if (elRect.top < scRect.top + 10) {
          innerScroller.scrollTop -= Math.ceil(scRect.top - elRect.top + 16);
        }
      }

      const rect = el.getBoundingClientRect();
      const safeTop = top + 16;
      const safeBottom = bottom - 22;
      if (rect.bottom > safeBottom) {
        const desiredBottom = Math.max(safeTop + rect.height + 8, top + (bottom - top) * 0.68);
        window.scrollBy(0, Math.ceil(rect.bottom - Math.min(safeBottom, desiredBottom)));
      } else if (rect.top < safeTop) {
        window.scrollBy(0, -Math.ceil(safeTop - rect.top + 12));
      }
    }

    function sync() {
      frame = 0;
      const focused = document.activeElement;
      const isEditing = editable(focused);
      const height = window.innerHeight;
      const nextWidth = window.innerWidth;
      const isMobile = nextWidth <= 768;
      const unzoomed = !vv || Math.abs(vv.scale - 1) < 0.02;
      const top = unzoomed ? Math.max(0, vv?.offsetTop || 0) : 0;
      const viewportHeight = unzoomed ? (vv?.height || height) : height;
      const visualBottom = Math.min(height, top + viewportHeight);
      const keyboard = vk?.boundingRect;
      const overlayTop = keyboard?.height > 0 && keyboard.top > top ? keyboard.top : height;
      const bottom = Math.max(top + 1, Math.min(visualBottom, overlayTop));
      const inset = Math.max(0, height - bottom);

      const recentEdit = isEditing || Date.now() < editingUntil;
      const bucket = orientKey(nextWidth, height);
      // Never overwrite restingHeight with a shrunk keyboard-state height during editing.
      if (unzoomed && !recentEdit && inset < 60) {
        restingByOrient[bucket] = Math.max(height, viewportHeight);
      }
      const restingHeight = restingByOrient[bucket] || Math.max(height, viewportHeight);
      const shrunkByLayout = unzoomed && (restingHeight - viewportHeight > 80 || restingHeight - height > 80);
      const compactFocusedViewport = unzoomed && isEditing && viewportHeight <= 520
        && (restingHeight >= 600 || (window.screen?.height || 0) >= 640);
      const keyboardOpen = isMobile && recentEdit && (inset > 60 || shrunkByLayout || compactFocusedViewport);

      const visibleHeight = Math.floor(bottom - top);
      const key = [Math.round(top), visibleHeight, Math.ceil(inset), keyboardOpen].join(':');
      if (key !== measured) {
        measured = key;
        root.style.setProperty('--vv-height', `${visibleHeight}px`);
        root.style.setProperty('--vv-offset-top', `${Math.round(top)}px`);
        root.style.setProperty('--kb-inset', `${Math.ceil(inset)}px`);
        root.classList.toggle('kb-open', keyboardOpen);
      }
      if (!isEditing || !isMobile) return;
      if (!keyboardOpen && !root.classList.contains('input-focused')) return;
      cancelAnimationFrame(followFrame);
      followFrame = requestAnimationFrame(() => {
        reveal(focused, top, bottom);
        if (focused.id === 'aic-input' && chatWasPinned) {
          const messages = $('aic-messages');
          if (messages) messages.scrollTop = messages.scrollHeight;
        }
      });
    }

    function schedule() {
      if (!frame) frame = requestAnimationFrame(sync);
    }

    function settle() {
      timers.forEach(clearTimeout);
      timers = delays.map((delay) => setTimeout(schedule, delay));
      schedule();
    }

    vv?.addEventListener('resize', schedule);
    vv?.addEventListener('scroll', schedule);
    vk?.addEventListener('geometrychange', settle);
    window.addEventListener('resize', schedule);
    window.addEventListener('orientationchange', settle);
    window.addEventListener('pageshow', settle);
    document.addEventListener('focusin', (e) => {
      if (!editable(e.target)) return;
      clearTimeout(focusOutTimer);
      if (window.innerWidth <= 768) root.classList.add('input-focused');
      const msgs = $('aic-messages');
      chatWasPinned = e.target.id === 'aic-input' && !!msgs && msgs.scrollHeight - msgs.clientHeight - msgs.scrollTop < 64;
      settle();
    });
    document.addEventListener('input', (e) => {
      if (window.innerWidth <= 768 && editable(e.target) && e.target.id !== 'aic-input') {
        schedule();
      }
    });
    document.addEventListener('focusout', () => {
      editingUntil = Date.now() + 380;
      clearTimeout(focusOutTimer);
      focusOutTimer = setTimeout(() => {
        if (!editable(document.activeElement)) {
          root.classList.remove('input-focused');
          schedule();
        }
      }, 240);
      settle();
    });
    sync();
  }

  function init() {
    if (state.initialized) return;
    state.initialized = true;
    cacheEls();
    setQuietMode(state.quiet, false);
    renderFeedbackBadge();
    renderSyncQueueUI();
    bindEvents();
    initBottomSheetGestures();
    initKeyboardViewportFix();
    refreshCockpit();
    prefetchCockpitPublic();
    if (navigator.onLine && isCloudUnlocked() && state.queue.length > 0) {
      setTimeout(() => flushQueue({ silent: true }), 1200);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  window.AiCore = {
    APP_VERSION,
    DEFAULT_API_URL,
    HK_PROXY_URL,
    DIRECT_CF_URL,
    getApiRoute,
    setApiRoute,
    resolveApiUrl,
    getReaderAutoFetch,
    setReaderAutoFetch,
    getCachePriority,
    setCachePriority,
    isTradingHoursBeijing,
    getBeijingDateStr,
    cachedGetJson,
    clearDataCache,
    readToken,
    isCloudUnlocked,
    requestOrQueue,
    flushQueue,
    getQueueCount: () => state.queue.length,
    isQuietMode: () => state.quiet,
    setQuietMode,
    openSettingsModal,
    closeSettingsModal,
    switchSettingsTab,
    openFeedbackModal,
    closeFeedbackModal,
    syncFeedbackFromSnapshot,
    getFeedbackList: () => state.feedbackList,
    refreshCockpit,
    getCurrentContextLabel,
    showGlobalToast,
    formatBeijingShort,
    formatUpdateTime,
  };
})();
