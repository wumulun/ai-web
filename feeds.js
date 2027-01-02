/* ==========================================================================
   AI Assistant — Phase 1 Multi-Source Intelligence Feed (情报页签)
   Permission Model A:
     - Public built-in feeds (知乎热榜 / 投资财经 / AI前沿 / 科技极客) load without login.
     - Bookmarks, read states, interest keywords & custom RSS sync to Cloudflare D1
       once the user unlocks in the "记录" tab (same Bearer token & HK proxy API URL).
   ========================================================================== */

(() => {
  'use strict';

  const STORAGE_API_URL = 'aiweb_vault_api_url_v1';
  const STORAGE_TOKEN_LOCAL = 'aiweb_vault_token_local_v1';
  const STORAGE_TOKEN_SESSION = 'aiweb_vault_token_session_v1';
  const STORAGE_LOCAL_KW = 'aiweb_feeds_local_kw_v1';
  const STORAGE_LOCAL_BM = 'aiweb_feeds_local_bm_v1';
  const STORAGE_LOCAL_READ = 'aiweb_feeds_local_read_v1';
  const STORAGE_HIDDEN_SRC = 'aiweb_feeds_hidden_sources_v1';
  const STORAGE_PIN_PREF = 'aiweb_feeds_pin_v1';
  const STORAGE_LOW_STIM = 'aiweb_feeds_low_stim_v1';
  const DEFAULT_API_URL = 'https://43.134.213.133';

  const VIEW_MODES = ['digests', 'stream', 'local-life'];
  const FEED_BATCH_SIZE = 10;
  const FEED_PRELOAD_MARGIN = '0px 0px 160px 0px';

  const CAT_META = {
    zhihu: { label: '知乎', cls: 'fcat-zhihu' },
    invest: { label: '投资财经', cls: 'fcat-invest' },
    ai: { label: 'AI前沿', cls: 'fcat-ai' },
    tech: { label: '科技极客', cls: 'fcat-tech' },
    other: { label: '自定义', cls: 'fcat-custom' },
  };

  const state = {
    initialized: false,
    loadedPublic: false,
    loadedPersonal: false,
    loadedDigests: false,
    isRefreshing: false,
    isGeneratingDigest: false,
    isLoadingDigests: false,
    viewMode: window.AiCore.getSectionView('feeds', VIEW_MODES),
    lowStim: localStorage.getItem(STORAGE_LOW_STIM) !== '0',
    apiUrl: DEFAULT_API_URL,
    token: '',
    publicItems: [],
    zhihuItems: [],
    zhihuUpdatedAt: '',
    zhihuLoading: false,
    zhihuError: false,
    zhihuStale: false,
    zhihuRequest: 0,
    customItems: [],
    sources: [],
    customSources: [],
    disabledSources: new Set(),
    digests: [],
    keywords: [],
    bookmarksMap: {}, // item_id -> bookmark record
    readSet: new Set(),
    lastRefreshedAt: '',
    category: 'all', // all | matched | zhihu | invest | ai | tech | custom | bookmarks
    search: '',
    keywordFilter: '',
    pinMatched: localStorage.getItem(STORAGE_PIN_PREF) !== '0',
    openDrawer: '', // '' | 'keywords' | 'rss'
    statusMsg: '',
    readerItem: null,
    readerHistoryPushed: false,
    readerReqSeq: 0,
    articleCache: new Map(),
  };

  const $ = (id) => document.getElementById(id);
  const els = {};
  const feedPage = { scope: '', items: [], shown: 0, calm: false, unfolded: false };
  let feedPager;
  let feedPageStatus;
  let feedMoreButton;
  let feedObserver;

  function cacheEls() {
    const ids = [
      'feeds-mode-stream', 'feeds-mode-digests', 'feeds-mode-local-life',
      'feeds-stream-view', 'feeds-digests-view', 'feeds-local-life-view',
      'feeds-digests-list',
      'feeds-match-count', 'feeds-search', 'feeds-low-stim-toggle', 'feeds-pin-toggle', 'feeds-refresh-btn',
      'feeds-calm-footer', 'feeds-calm-sub', 'feeds-expand-all-btn',
      'feeds-auth-pill', 'feeds-meta-bar', 'feeds-toast',
      'feeds-toggle-kw', 'feeds-toggle-rss', 'feeds-kw-count', 'feeds-src-ratio', 'feeds-rss-count',
      'feeds-keywords-drawer', 'feeds-kw-list', 'feeds-kw-form', 'feeds-kw-input', 'feeds-kw-cat', 'feeds-kw-hint',
      'feeds-rss-drawer', 'feeds-builtin-sources-list', 'feeds-reset-sources',
      'feeds-rss-list', 'feeds-rss-form', 'feeds-rss-name', 'feeds-rss-url', 'feeds-rss-cat', 'feeds-rss-hint',
      'feeds-list', 'feeds-filter-tabs',
      'feed-reader-modal', 'feed-reader-backdrop', 'feed-reader-back', 'feed-reader-close',
      'feed-reader-src', 'feed-reader-scroll', 'feed-reader-title', 'feed-reader-meta',
      'feed-reader-summary', 'feed-reader-body', 'feed-reader-bm', 'feed-reader-copy', 'feed-reader-external',
    ];
    ids.forEach((id) => { els[id] = $(id); });
  }

  const escapeHtml = (s) => window.AiCore.escapeHtml(s);
  const resolveApiUrl = () => window.AiCore.resolveApiUrl();
  const readToken = () => window.AiCore.readToken();

  function isCloudUnlocked() {
    return Boolean(state.token);
  }

  function showToast(msg, isError = false) {
    if (!els['feeds-toast']) return;
    if (!msg) {
      els['feeds-toast'].hidden = true;
      return;
    }
    els['feeds-toast'].textContent = msg;
    els['feeds-toast'].className = `feeds-toast ${isError ? 'is-error' : ''}`;
    els['feeds-toast'].hidden = false;
    clearTimeout(showToast._tid);
    showToast._tid = setTimeout(() => {
      if (els['feeds-toast']) els['feeds-toast'].hidden = true;
    }, 3400);
  }

  function relativeTime(isoStr) {
    if (!isoStr) return '';
    const ms = new Date(isoStr).getTime();
    if (!Number.isFinite(ms)) return '';
    const diffSec = Math.floor((Date.now() - ms) / 1000);
    if (diffSec < 60) return '刚刚';
    if (diffSec < 3600) return `${Math.floor(diffSec / 60)} 分钟前`;
    if (diffSec < 86400) return `${Math.floor(diffSec / 3600)} 小时前`;
    const d = new Date(ms);
    return `${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  }

  function formatClock(isoStr) {
    if (!isoStr) return '--:--';
    const d = new Date(isoStr);
    if (Number.isNaN(d.getTime())) return '--:--';
    return new Intl.DateTimeFormat('zh-CN', {
      timeZone: 'Asia/Shanghai',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(d);
  }

  function loadLocalFallbackState(defaultKeywords = []) {
    try {
      const savedKw = JSON.parse(localStorage.getItem(STORAGE_LOCAL_KW) || 'null');
      if (Array.isArray(savedKw) && savedKw.length > 0) state.keywords = savedKw;
      else if (defaultKeywords.length > 0) state.keywords = defaultKeywords;
    } catch (_) {
      if (defaultKeywords.length > 0) state.keywords = defaultKeywords;
    }
    try {
      const savedBm = JSON.parse(localStorage.getItem(STORAGE_LOCAL_BM) || '{}');
      state.bookmarksMap = savedBm && typeof savedBm === 'object' ? savedBm : {};
    } catch (_) { state.bookmarksMap = {}; }
    try {
      const savedRead = JSON.parse(localStorage.getItem(STORAGE_LOCAL_READ) || '[]');
      state.readSet = new Set(Array.isArray(savedRead) ? savedRead : []);
    } catch (_) { state.readSet = new Set(); }
  }

  function saveLocalKeywords() {
    try { localStorage.setItem(STORAGE_LOCAL_KW, JSON.stringify(state.keywords)); } catch (_) {}
  }

  function saveLocalBookmarks() {
    try { localStorage.setItem(STORAGE_LOCAL_BM, JSON.stringify(state.bookmarksMap)); } catch (_) {}
  }

  function saveLocalRead() {
    try { localStorage.setItem(STORAGE_LOCAL_READ, JSON.stringify([...state.readSet].slice(-400))); } catch (_) {}
  }

  function loadLocalDisabledSources() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_HIDDEN_SRC) || '[]');
      state.disabledSources = new Set(Array.isArray(saved) ? saved : []);
    } catch (_) {
      state.disabledSources = new Set();
    }
  }

  function saveLocalDisabledSources() {
    try { localStorage.setItem(STORAGE_HIDDEN_SRC, JSON.stringify([...state.disabledSources])); } catch (_) {}
  }

  function matchKeywords(item) {
    if (!state.keywords || state.keywords.length === 0) return [];
    const hay = `${item.title || ''} ${item.summary || ''} ${item.source_name || ''}`.toLowerCase();
    const hits = [];
    for (const kwObj of state.keywords) {
      const kw = String(kwObj.keyword || '').trim();
      if (!kw) continue;
      const needle = kw.toLowerCase();
      // For short ASCII keywords like "AI", avoid matching inside random words like "paid"/"main"
      let matched = false;
      if (/^[a-z0-9]{1,3}$/i.test(kw)) {
        const re = new RegExp(`(^|[^a-z0-9])${needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-z0-9]|$)`, 'i');
        matched = re.test(hay);
      } else {
        matched = hay.includes(needle);
      }
      if (matched) hits.push(kw);
    }
    return hits.slice(0, 4);
  }

  async function apiFetch(path, options = {}, withAuth = false) {
    const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
    if (withAuth && state.token) headers.Authorization = `Bearer ${state.token}`;
    const res = await fetch(`${state.apiUrl}${path}`, { ...options, headers });
    const data = await res.json().catch(() => ({}));
    if (res.status === 401 && withAuth) {
      state.token = '';
      state.loadedPersonal = false;
      updateAuthChrome();
      throw new Error('登录已过期，请前往「记录」页签重新解锁');
    }
    if (!res.ok) throw new Error(data.error || `请求失败 (${res.status})`);
    return data;
  }

  async function loadPublicFeeds(forceRender = true, { force = false } = {}) {
    state.apiUrl = resolveApiUrl();
    if (forceRender && !state.loadedPublic && state.category !== 'zhihu' && els['feeds-list']) {
      renderFeedPlaceholder('正在拉取最新知乎、投资与 AI 信息…');
    }
    try {
      const res = window.AiCore?.cachedGetJson
        ? await window.AiCore.cachedGetJson('/api/feeds/public', { cacheKey: 'feeds_public', ttlMs: 15 * 60 * 1000, force })
        : { data: await apiFetch('/api/feeds/public') };
      const data = res?.data || {};
      state.publicItems = Array.isArray(data.items) ? data.items : [];
      state.sources = Array.isArray(data.sources) ? data.sources : [];
      state.lastRefreshedAt = data.lastRefreshedAt || '';
      state.loadedPublic = true;
      if (!isCloudUnlocked()) {
        loadLocalFallbackState(Array.isArray(data.defaultKeywords) ? data.defaultKeywords : []);
      }
      renderAll();
    } catch (err) {
      if (els['feeds-list'] && state.category !== 'zhihu') {
        if (state.loadedPublic) showToast('刷新失败，正在显示已有资讯', true);
        else renderFeedPlaceholder(`加载公开信息失败：${err.message || '网络异常'}`, true);
      }
    }
  }

  async function loadZhihu({ force = false } = {}) {
    if (state.zhihuLoading && !force) return;
    const request = ++state.zhihuRequest;
    const route = resolveApiUrl();
    state.zhihuLoading = true;
    state.zhihuError = false;
    if (state.category === 'zhihu') renderList();
    try {
      const result = await window.AiCore.cachedGetJson('/api/feeds/public/zhihu', {
        cacheKey: 'feeds_public_zhihu', ttlMs: 5 * 60 * 1000, force,
      });
      if (request !== state.zhihuRequest || route !== resolveApiUrl()) return;
      state.zhihuItems = Array.isArray(result.data?.items) ? result.data.items : [];
      state.zhihuUpdatedAt = result.data?.lastRefreshedAt || '';
      state.zhihuStale = Boolean(result.stale);
    } catch (_) {
      if (request === state.zhihuRequest && route === resolveApiUrl()) {
        state.zhihuError = true;
        state.zhihuStale = state.zhihuItems.length > 0;
      }
    } finally {
      if (request === state.zhihuRequest) {
        state.zhihuLoading = false;
        if (state.category === 'zhihu') renderList();
      }
    }
  }

  async function loadPersonalFeeds() {
    if (!isCloudUnlocked()) {
      state.customItems = [];
      state.customSources = [];
      state.loadedPersonal = false;
      updateAuthChrome();
      renderAll();
      return;
    }
    try {
      const data = await apiFetch('/api/feeds/personal', {}, true);
      state.keywords = Array.isArray(data.keywords) ? data.keywords : [];
      state.customSources = Array.isArray(data.customSources) ? data.customSources : [];
      state.customItems = Array.isArray(data.customItems) ? data.customItems : [];
      if (Array.isArray(data.disabledSources)) {
        state.disabledSources = new Set(data.disabledSources);
        saveLocalDisabledSources();
      }
      const bmMap = {};
      (Array.isArray(data.bookmarks) ? data.bookmarks : []).forEach((b) => {
        bmMap[b.item_id] = b;
      });
      state.bookmarksMap = bmMap;
      state.readSet = new Set(Array.isArray(data.readIds) ? data.readIds : []);
      state.loadedPersonal = true;
      updateAuthChrome();
      renderAll();
    } catch (err) {
      showToast(err.message, true);
      updateAuthChrome();
    }
  }

  async function handleRefresh() {
    if (state.category === 'zhihu') {
      if (!state.zhihuLoading) await loadZhihu({ force: true });
      return;
    }
    if (state.isRefreshing) return;
    state.isRefreshing = true;
    const btn = els['feeds-refresh-btn'];
    if (btn) btn.classList.add('loading');
    try {
      const endpoint = isCloudUnlocked() ? '/api/feeds/refresh' : '/api/feeds/public/refresh';
      const res = await apiFetch(endpoint, { method: 'POST' }, isCloudUnlocked());
      if (res.skipped) {
        showToast(res.reason || '刚刚已刷新过啦');
      } else {
        showToast(`已刷新 ${res.okCount || 0} 个源，共获取 ${res.itemCount || 0} 条最新动态`);
      }
      await loadPublicFeeds(false, { force: true });
      if (isCloudUnlocked()) await loadPersonalFeeds();
    } catch (err) {
      showToast(err.message || '刷新失败', true);
    } finally {
      state.isRefreshing = false;
      if (btn) btn.classList.remove('loading');
    }
  }

  function updateAuthChrome() {
    const unlocked = isCloudUnlocked();
    if (els['feeds-auth-pill']) {
      els['feeds-auth-pill'].textContent = unlocked ? '已解锁 · 云同步' : '去解锁云同步';
      els['feeds-auth-pill'].className = `chip-btn feeds-auth-pill ${unlocked ? 'is-cloud' : ''}`;
    }
    if (els['feeds-kw-hint']) {
      els['feeds-kw-hint'].textContent = unlocked
        ? '兴趣词条已与 Cloudflare D1 实时同步，命中条目自动高亮并可置顶'
        : '当前为本机临时词条；前往「记录」解锁口令后可多端云同步';
    }
    if (els['feeds-rss-hint']) {
      els['feeds-rss-hint'].textContent = unlocked
        ? '支持任意标准 RSS 2.0 / Atom 订阅链接（如少数派、阮一峰周刊、GitHub Releases），无需改动香港机'
        : '添加自定义 RSS 需要先前往「记录」页签解锁口令（写入你的私有 D1 数据库）';
    }
    if (els['feeds-rss-form']) {
      const submit = els['feeds-rss-form'].querySelector('button[type="submit"]');
      if (submit) submit.disabled = !unlocked;
    }
  }

  async function loadDigests(forceRender = false, { force = false } = {}) {
    if (state.isLoadingDigests) return;
    state.isLoadingDigests = true;
    state.apiUrl = resolveApiUrl();
    if (forceRender && !state.loadedDigests && els['feeds-digests-list']) {
      els['feeds-digests-list'].innerHTML = '<div class="feeds-empty">正在加载简报…</div>';
    }
    try {
      const res = window.AiCore?.cachedGetJson
        ? await window.AiCore.cachedGetJson('/api/feeds/digests', { cacheKey: 'feeds_digests', ttlMs: 60 * 60 * 1000, force })
        : { data: await apiFetch('/api/feeds/digests') };
      state.digests = Array.isArray(res?.data?.digests) ? res.data.digests : [];
      state.loadedDigests = true;
      window.AiCore?.refreshCockpit?.();
      if (force && res.stale) showToast('刷新失败，正在显示缓存简报', true);
    } catch (err) {
      showToast(`加载简报失败：${err.message || '网络异常'}`, true);
    } finally {
      state.isLoadingDigests = false;
      renderDigests();
    }
  }

  async function handleGenerateDigest() {
    if (state.isGeneratingDigest || state.isLoadingDigests || !isCloudUnlocked()) return;
    state.isGeneratingDigest = true;
    renderDigests();
    try {
      const res = await apiFetch('/api/feeds/digests/generate', { method: 'POST' }, true);
      if (res.digest) {
        state.digests = [res.digest, ...state.digests.filter((d) => d.id !== res.digest.id)]
          .sort((a, b) => String(b.digest_date).localeCompare(String(a.digest_date)) || String(b.created_at).localeCompare(String(a.created_at)));
        window.AiCore?.refreshCockpit?.();
        showToast('今日简报已重新生成');
        await loadDigests(false, { force: true });
      }
    } catch (err) {
      showToast(err.message || '生成简报失败', true);
    } finally {
      state.isGeneratingDigest = false;
      renderDigests();
    }
  }

  function renderModeView() {
    for (const mode of VIEW_MODES) {
      const selected = state.viewMode === mode;
      const tab = els[`feeds-mode-${mode}`];
      const panel = els[`feeds-${mode}-view`];
      if (tab) {
        tab.classList.toggle('active', selected);
        tab.setAttribute('aria-selected', String(selected));
      }
      if (panel) panel.hidden = !selected;
    }
    if (els['feeds-auth-pill']) els['feeds-auth-pill'].hidden = state.viewMode === 'local-life';
  }

  function setModeTabStop(tab = els[`feeds-mode-${state.viewMode}`]) {
    for (const mode of VIEW_MODES) {
      const button = els[`feeds-mode-${mode}`];
      if (button) button.tabIndex = button === tab ? 0 : -1;
    }
  }

  function bindModeTabs() {
    const tabs = VIEW_MODES.map((mode) => els[`feeds-mode-${mode}`]).filter(Boolean);
    if (!tabs.length) return;
    const tablist = tabs[0].parentElement;
    for (const tab of tabs) {
      tab.addEventListener('click', () => setViewMode(tab.dataset.fmode));
    }
    tablist.addEventListener('keydown', (event) => {
      const index = tabs.indexOf(event.target);
      if (index < 0 || event.altKey || event.ctrlKey || event.metaKey) return;
      let next;
      if (event.key === 'Home') next = 0;
      else if (event.key === 'End') next = tabs.length - 1;
      else if (event.key === 'ArrowLeft') next = (index + tabs.length - 1) % tabs.length;
      else if (event.key === 'ArrowRight') next = (index + 1) % tabs.length;
      else return;
      event.preventDefault();
      // Manual activation: focus alone never fetches a different feed.
      setModeTabStop(tabs[next]);
      tabs[next].focus();
    });
    tablist.addEventListener('focusout', (event) => {
      if (!tablist.contains(event.relatedTarget)) setModeTabStop();
    });
    setModeTabStop();
  }

  const BRIEF_META = {
    fact: { label: '事实', cls: 'bf-fact' },
    risk: { label: '风险', cls: 'bf-risk' },
    track: { label: '跟踪变量', cls: 'bf-track' },
  };

  function resolveDigestBriefs(d) {
    if (Array.isArray(d.briefs) && d.briefs.length > 0) {
      return d.briefs.slice(0, 3).map((b) => ({
        kind: ['fact', 'risk', 'track'].includes(b?.kind) ? b.kind : 'fact',
        text: String(b?.text || '').trim(),
      })).filter((b) => b.text);
    }
    const out = [];
    if (d.tldr) out.push({ kind: 'fact', text: String(d.tldr).slice(0, 48) });
    const hs = Array.isArray(d.highlights) ? d.highlights : [];
    for (const h of hs) {
      if (out.length >= 3) break;
      const txt = `${h?.topic || ''}${h?.summary ? '：' + h.summary : ''}`.trim().slice(0, 48);
      if (!txt) continue;
      out.push({ kind: out.length === 1 ? 'risk' : 'track', text: txt });
    }
    return out;
  }

  function digestControls() {
    const busy = state.isLoadingDigests || state.isGeneratingDigest;
    return `<div class="digest-inline-actions">
      <button type="button" class="digest-inline-btn" data-refresh-digests title="读取最新已发布的简报" ${busy ? 'disabled' : ''}>${state.isLoadingDigests ? '刷新中…' : '刷新'}</button>
      ${isCloudUnlocked() ? `<details class="digest-more"><summary aria-label="简报更多操作" title="更多操作">⋯</summary><button type="button" class="digest-inline-btn" data-gen-digest ${busy ? 'disabled' : ''}>${state.isGeneratingDigest ? '生成中…' : '重新生成今日简报'}</button></details>` : ''}
    </div>`;
  }

  function renderDigests() {
    if (!els['feeds-digests-list']) return;
    if (state.digests.length === 0) {
      els['feeds-digests-list'].innerHTML = `<article class="panel digest-card digest-empty-card">
        <span class="feature-art digest-art" aria-hidden="true"></span>
        <p class="digest-empty-text">${state.isLoadingDigests ? '正在加载简报…' : state.loadedDigests ? '暂无简报' : '简报暂未加载，稍后可重试'}</p>
        ${digestControls()}
      </article>`;
      return;
    }
    const unlocked = isCloudUnlocked();
    els['feeds-digests-list'].innerHTML = state.digests
      .map((d, digestIdx) => {
        const isDeep = d.kind === 'deep';
        const updated = window.AiCore?.formatUpdateTime?.(d.created_at);
        const updatedHtml = updated
          ? `<time class="content-updated tabular" title="北京时间" datetime="${escapeHtml(d.created_at)}">更新于 ${escapeHtml(updated)}</time>`
          : '<span class="content-updated">更新时间待定</span>';
        const briefs = resolveDigestBriefs(d);
        const briefsHtml = briefs
          .map((b) => {
            const bm = BRIEF_META[b.kind] || BRIEF_META.fact;
            return `<li class="digest-brief-row"><span class="digest-brief-pill ${bm.cls}">${bm.label}</span><span class="digest-brief-text">${escapeHtml(b.text)}</span></li>`;
          })
          .join('');
        const highlightsArr = Array.isArray(d.highlights) ? d.highlights : [];
        const hlHtml = highlightsArr
          .map((h, idx) => {
            const linkHtml = h.url
              ? `<a class="digest-hl-link" href="${escapeHtml(h.url)}" data-open-digest-url="${escapeHtml(h.url)}" data-open-digest-title="${escapeHtml(h.topic || '')}" data-open-digest-src="${escapeHtml(h.source_name || '原文')}" data-open-digest-summary="${escapeHtml(h.summary || '')}">${escapeHtml(h.source_name || '原文')} ↗</a>`
              : '';
            return `
              <li class="digest-item">
                <div class="digest-item-head">
                  <span class="digest-item-num tabular">${idx + 1}</span>
                  <span class="digest-item-tag">${escapeHtml(h.tag || '精选')}</span>
                  <strong>${escapeHtml(h.topic)}</strong>
                </div>
                <p>${escapeHtml(h.summary)}</p>
                ${linkHtml}
              </li>
            `;
          })
          .join('');
        const expanded = state.expandedDigests && state.expandedDigests.has(d.id);
        return `
          <article class="panel digest-card ${isDeep ? 'is-deep' : ''}" data-digest-id="${escapeHtml(d.id)}">
            <div class="digest-card-head">
              <div class="digest-badges">
                ${isDeep ? '<span class="digest-kind is-deep">深度专题</span>' : ''}
                ${updatedHtml}
              </div>
              <div class="digest-head-right">
                ${digestIdx === 0 ? digestControls() : ''}
                ${unlocked ? `<button type="button" class="event-del" data-del-digest="${escapeHtml(d.id)}" aria-label="删除简报">×</button>` : ''}
              </div>
            </div>
            <h3 class="digest-title">${escapeHtml(d.title)}</h3>
            ${d.tldr ? `<div class="digest-tldr">${escapeHtml(d.tldr)}</div>` : ''}
            ${briefsHtml ? `<ul class="digest-briefs" aria-label="1 分钟核心结论">${briefsHtml}</ul>` : ''}
            ${highlightsArr.length > 0 ? `
              <button type="button" class="digest-expand-btn" data-toggle-digest="${escapeHtml(d.id)}" aria-expanded="${expanded ? 'true' : 'false'}">
                <span>${expanded ? '收起完整要点' : `展开完整要点（${highlightsArr.length} 条）`}</span>
                <span aria-hidden="true">${expanded ? '▴' : '▾'}</span>
              </button>
              <ol class="digest-highlights" ${expanded ? '' : 'hidden'}>${hlHtml}</ol>
            ` : ''}
          </article>
        `;
      })
      .join('');
  }

  function getMergedItems() {
    const seen = new Set();
    const all = [];
    const combine = state.category === 'bookmarks'
      ? Object.values(state.bookmarksMap).map((b) => ({
          id: b.item_id,
          source_id: 'bookmark',
          source_name: b.source_name || '已收藏',
          category: b.category || 'other',
          is_custom: 0,
          title: b.title || '(无标题)',
          url: b.url || '#',
          summary: b.summary || '',
          meta: '',
          published_at: b.published_at || b.updated_at || '',
        }))
      : state.category === 'zhihu'
        ? state.zhihuItems
        : [...state.customItems, ...state.publicItems.filter((it) => !state.disabledSources.has(it.source_id))];

    for (const it of combine) {
      if (!it || !it.id || seen.has(it.id)) continue;
      seen.add(it.id);
      all.push({ ...it, _hits: matchKeywords(it) });
    }
    return all;
  }

  function renderDrawers() {
    if (els['feeds-kw-count']) els['feeds-kw-count'].textContent = String(state.keywords.length);
    if (els['feeds-rss-count']) els['feeds-rss-count'].textContent = String(state.customSources.length);
    if (els['feeds-src-ratio']) {
      const enabledCount = state.sources.filter((s) => !state.disabledSources.has(s.id)).length;
      els['feeds-src-ratio'].textContent = `${enabledCount}/${state.sources.length}`;
    }
    if (els['feeds-keywords-drawer']) els['feeds-keywords-drawer'].hidden = state.openDrawer !== 'keywords';
    if (els['feeds-rss-drawer']) els['feeds-rss-drawer'].hidden = state.openDrawer !== 'rss';
    if (els['feeds-toggle-kw']) els['feeds-toggle-kw'].classList.toggle('active', state.openDrawer === 'keywords');
    if (els['feeds-toggle-rss']) els['feeds-toggle-rss'].classList.toggle('active', state.openDrawer === 'rss');

    if (els['feeds-builtin-sources-list']) {
      if (state.sources.length === 0) {
        els['feeds-builtin-sources-list'].innerHTML = '<span class="feeds-empty-inline">正在加载内置源列表…</span>';
      } else {
        els['feeds-builtin-sources-list'].innerHTML = state.sources
          .map((s) => {
            const enabled = !state.disabledSources.has(s.id);
            return `
              <button type="button" class="src-toggle-chip ${enabled ? 'is-enabled' : 'is-disabled'}" data-toggle-src="${escapeHtml(s.id)}" title="${enabled ? '点击隐藏该来源' : '点击重新启用该来源'}">
                <span>${enabled ? '✓' : '+'}</span>
                <span>${escapeHtml(s.name)}</span>
              </button>
            `;
          })
          .join('');
      }
    }

    if (els['feeds-kw-list']) {
      if (state.keywords.length === 0) {
        els['feeds-kw-list'].innerHTML = '<span class="feeds-empty-inline">暂无兴趣词条，可在下方添加</span>';
      } else {
        els['feeds-kw-list'].innerHTML = state.keywords
          .map((k) => {
            const isActive = state.keywordFilter === k.keyword;
            const catCls = k.category === 'ai' ? 'kw-ai' : k.category === 'invest' ? 'kw-invest' : 'kw-general';
            return `
              <span class="kw-chip ${catCls} ${isActive ? 'is-active' : ''}">
                <button type="button" class="kw-chip-label" data-filter-kw="${escapeHtml(k.keyword)}">${escapeHtml(k.keyword)}</button>
                <button type="button" class="kw-chip-del" data-del-kw="${escapeHtml(k.keyword)}" aria-label="删除词条">×</button>
              </span>
            `;
          })
          .join('');
      }
    }

    if (els['feeds-rss-list']) {
      if (!isCloudUnlocked()) {
        els['feeds-rss-list'].innerHTML = '<div class="feeds-empty-inline">解锁口令后可查看与管理你的私有自定义 RSS 订阅源</div>';
      } else if (state.customSources.length === 0) {
        els['feeds-rss-list'].innerHTML = '<div class="feeds-empty-inline">暂未添加自定义 RSS（推荐：<code>https://sspai.com/feed</code>、<code>https://www.ruanyifeng.com/blog/atom.xml</code>）</div>';
      } else {
        els['feeds-rss-list'].innerHTML = state.customSources
          .map(
            (s) => `
              <div class="rss-source-row">
                <div class="rss-source-info">
                  <strong>${escapeHtml(s.name)}</strong>
                  <span>${escapeHtml(s.url)}</span>
                </div>
                <button type="button" class="event-del" data-del-rss="${escapeHtml(s.id)}" aria-label="移除订阅源">×</button>
              </div>
            `
          )
          .join('');
      }
    }
  }

  function renderList() {
    if (!els['feeds-list']) return;
    const activePublic = state.publicItems.filter((it) => !state.disabledSources.has(it.source_id));
    const allItems = getMergedItems();
    const matchCount = [...state.customItems, ...activePublic].filter((it) => matchKeywords(it).length > 0).length;
    if (els['feeds-match-count']) els['feeds-match-count'].textContent = String(matchCount);

    if (els['feeds-meta-bar']) {
      const enabledBuiltIn = state.sources.filter((s) => !state.disabledSources.has(s.id)).length;
      const srcCount = enabledBuiltIn + state.customSources.length;
      const kwHint = state.keywordFilter ? ` · 筛选词「${escapeHtml(state.keywordFilter)}」` : '';
      els['feeds-meta-bar'].innerHTML =
        `<span>共 ${activePublic.length + state.customItems.length} 条 · ${srcCount} 个源 · 命中兴趣 ${matchCount} 条${kwHint}</span>` +
        `<span>更新于 ${formatClock(state.lastRefreshedAt)}</span>`;
      if (state.category === 'zhihu') {
        const hint = state.zhihuLoading ? ' · 更新中…' : state.zhihuStale ? ' · 正在显示缓存' : '';
        els['feeds-meta-bar'].innerHTML = `<span>知乎热榜 · ${state.zhihuItems.length} 条${hint}</span>` +
          `<span>更新于 ${formatClock(state.zhihuUpdatedAt)}</span>`;
      }
    }

    const q = state.search.trim().toLowerCase();
    const kwFilterLower = state.keywordFilter.toLowerCase();

    const filtered = allItems.filter((it) => {
      if (state.category === 'matched' && it._hits.length === 0) return false;
      if (state.category === 'custom' && !it.is_custom) return false;
      if (['zhihu', 'invest', 'ai', 'tech'].includes(state.category) && it.category !== state.category) return false;
      if (kwFilterLower && !(`${it.title} ${it.summary} ${it.source_name}`).toLowerCase().includes(kwFilterLower)) {
        return false;
      }
      if (q && !(`${it.title} ${it.summary} ${it.source_name} ${it._hits.join(' ')}`).toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });

    if (state.pinMatched && state.category !== 'bookmarks') {
      filtered.sort((a, b) => {
        const ha = a._hits.length > 0 ? 1 : 0;
        const hb = b._hits.length > 0 ? 1 : 0;
        if (ha !== hb) return hb - ha;
        return String(b.published_at || '').localeCompare(String(a.published_at || ''));
      });
    } else {
      filtered.sort((a, b) => String(b.published_at || '').localeCompare(String(a.published_at || '')));
    }

    const scope = JSON.stringify([state.category, q, kwFilterLower, state.lowStim, state.pinMatched, [...state.disabledSources].sort()]);
    if (feedPage.scope !== scope) {
      feedPage.scope = scope;
      feedPage.shown = 0;
      feedPage.unfolded = false;
    }
    feedPage.calm = state.lowStim && !q && !kwFilterLower && ['all', 'matched'].includes(state.category);

    if (filtered.length === 0) {
      let emptyText = '当前筛选下暂无内容';
      if (state.category === 'zhihu' && !state.zhihuItems.length) {
        emptyText = state.zhihuLoading ? '正在读取知乎热榜…' : state.zhihuError
          ? '知乎热榜加载失败，请点「刷新」重试' : '暂无知乎热榜数据';
      }
      if (state.category === 'bookmarks') emptyText = '暂无收藏条目，点击资讯卡片右下角 ★ 即可加入收藏';
      if (state.category === 'custom' && !isCloudUnlocked()) emptyText = '请先前往「记录」页签解锁口令以查看自定义 RSS 订阅内容';
      if (state.category === 'custom' && isCloudUnlocked() && state.customSources.length === 0) emptyText = '暂未添加自定义 RSS，点击上方「自定义 RSS」按钮即可添加';
      renderFeedPlaceholder(emptyText);
      return;
    }

    // Keep the initial calm selection and its continuation in the same order.
    feedPage.items = feedPage.calm ? [
      ...filtered.filter((it) => it._hits.length > 0),
      ...filtered.filter((it) => it._hits.length === 0),
    ] : filtered;
    feedPage.shown = Math.min(feedPage.items.length, Math.max(FEED_BATCH_SIZE, feedPage.shown));
    els['feeds-list'].innerHTML = feedPage.items.slice(0, feedPage.shown).map(renderFeedCard).join('');
    updateFeedPaging();
  }

  function renderFeedPlaceholder(text, isError = false) {
    feedPage.items = [];
    feedPage.shown = 0;
    els['feeds-list'].innerHTML = `<div class="feeds-empty${isError ? ' is-error' : ''}">${escapeHtml(text)}</div>`;
    updateFeedPaging();
  }

  function renderFeedCard(it) {
    const meta = it.is_custom ? { label: 'RSS', cls: 'fcat-custom' } : (CAT_META[it.category] || CAT_META.other);
    const isBm = Boolean(state.bookmarksMap[it.id]);
    const isRead = state.readSet.has(it.id);
    const hitsHtml = it._hits.map((h) => `<span class="feed-hit-tag">${escapeHtml(h)}</span>`).join('');
    return `
      <article class="feed-card ${it._hits.length > 0 ? 'is-matched' : ''} ${isRead ? 'is-read' : ''}" data-item-id="${escapeHtml(it.id)}">
        <div class="feed-card-head">
          <span class="feed-src-pill ${meta.cls}">${escapeHtml(it.source_name)}</span>
          <span class="feed-time tabular">${escapeHtml(relativeTime(it.published_at))}</span>
          ${it.meta ? `<span class="feed-heat tabular">${escapeHtml(it.meta)}</span>` : ''}
        </div>
        <a class="feed-title" href="${escapeHtml(it.url)}" data-open-id="${escapeHtml(it.id)}">${escapeHtml(it.title)}</a>
        ${it.summary ? `<p class="feed-summary">${escapeHtml(it.summary)}</p>` : ''}
        <div class="feed-card-foot">
          <div class="feed-hits">${hitsHtml}</div>
          <div class="feed-actions">
            <button type="button" class="feed-act-btn ${isBm ? 'is-active' : ''}" data-bookmark="${escapeHtml(it.id)}" title="${isBm ? '取消收藏' : '加入收藏'}">${isBm ? '★ 已藏' : '☆ 收藏'}</button>
            <button type="button" class="feed-act-btn ${isRead ? 'is-read-btn' : ''}" data-read="${escapeHtml(it.id)}" title="${isRead ? '标记未读' : '标记已读'}">${isRead ? '已读' : '✓'}</button>
          </div>
        </div>
      </article>
    `;
  }

  function syncFeedCardActions(card, id) {
    if (!card) return;
    const isBm = Boolean(state.bookmarksMap[id]);
    const isRead = state.readSet.has(id);
    const bookmark = card.querySelector('[data-bookmark]');
    const read = card.querySelector('[data-read]');
    card.classList.toggle('is-read', isRead);
    bookmark.classList.toggle('is-active', isBm);
    bookmark.title = isBm ? '取消收藏' : '加入收藏';
    bookmark.textContent = isBm ? '★ 已藏' : '☆ 收藏';
    read.classList.toggle('is-read-btn', isRead);
    read.title = isRead ? '标记未读' : '标记已读';
    read.textContent = isRead ? '已读' : '✓';
  }

  function isFeedFolded() {
    return feedPage.calm && !feedPage.unfolded;
  }

  function watchFeedPager() {
    if (!feedObserver) return;
    feedObserver.disconnect();
    feedObserver.takeRecords();
    if (!feedPager.hidden && !feedMoreButton.hidden) feedObserver.observe(feedPager);
  }

  function updateFeedPaging() {
    const total = feedPage.items.length;
    const remaining = total - feedPage.shown;
    const showCalm = isFeedFolded() && total > 0;
    if (els['feeds-calm-footer']) els['feeds-calm-footer'].hidden = !showCalm;
    if (showCalm) {
      if (els['feeds-calm-sub']) {
        els['feeds-calm-sub'].textContent = remaining > 0
          ? `已展示精选 ${feedPage.shown} 条，折叠了其余 ${remaining} 条`
          : `已全部展示当前 ${total} 条核心条目`;
      }
      if (els['feeds-expand-all-btn']) {
        els['feeds-expand-all-btn'].hidden = remaining === 0;
        els['feeds-expand-all-btn'].textContent = `继续浏览资讯（还有 ${remaining} 条）`;
      }
    }
    if (!feedPager) return;
    feedPager.hidden = showCalm || total <= FEED_BATCH_SIZE;
    feedMoreButton.hidden = remaining === 0;
    const status = total === 0 ? '' : remaining > 0
      ? `已显示 ${feedPage.shown} / ${total} 条资讯`
      : `已显示全部 ${total} 条资讯`;
    if (feedPageStatus.textContent !== status) feedPageStatus.textContent = status;
    watchFeedPager();
  }

  function appendFeedBatch(focusNew = false) {
    const list = els['feeds-list'];
    const from = feedPage.shown;
    const to = Math.min(from + FEED_BATCH_SIZE, feedPage.items.length);
    if (!list || list.closest('[hidden]') || isFeedFolded() || from >= to) return;
    const lastCard = list.lastElementChild;
    list.insertAdjacentHTML('beforeend', feedPage.items.slice(from, to).map(renderFeedCard).join(''));
    feedPage.shown = to;
    if (focusNew) lastCard?.nextElementSibling?.querySelector('.feed-title')?.focus();
    updateFeedPaging();
  }

  function bindFeedPaging() {
    const list = els['feeds-list'];
    if (!list) return;
    feedPager = document.createElement('div');
    feedPager.id = 'feeds-page-more';
    feedPager.className = 'feeds-calm-footer';
    feedPager.hidden = true;
    feedPager.innerHTML = '<p role="status"></p><button type="button" class="chip-btn" aria-controls="feeds-list">加载更多资讯</button>';
    list.after(feedPager);
    feedPageStatus = feedPager.querySelector('p');
    feedMoreButton = feedPager.querySelector('button');
    feedMoreButton.addEventListener('click', () => appendFeedBatch(true));
    feedMoreButton.addEventListener('blur', watchFeedPager);
    if (typeof IntersectionObserver === 'function') {
      feedObserver = new IntersectionObserver((entries) => {
        if (feedMoreButton !== document.activeElement && !feedPager.closest('[hidden]') &&
            entries.some((entry) => entry.target === feedPager && entry.isIntersecting)) {
          appendFeedBatch();
        }
      }, { rootMargin: FEED_PRELOAD_MARGIN });
    }
  }

  function renderAll() {
    renderModeView();
    updateAuthChrome();
    renderDrawers();
    renderList();
    renderDigests();
    if (els['feeds-pin-toggle']) {
      els['feeds-pin-toggle'].classList.toggle('active', state.pinMatched);
      els['feeds-pin-toggle'].setAttribute('aria-pressed', String(state.pinMatched));
    }
    if (els['feeds-low-stim-toggle']) {
      els['feeds-low-stim-toggle'].classList.toggle('active', state.lowStim);
      els['feeds-low-stim-toggle'].setAttribute('aria-pressed', String(state.lowStim));
    }
  }

  function findItemById(id) {
    return (
      state.zhihuItems.find((x) => x.id === id) ||
      state.customItems.find((x) => x.id === id) ||
      state.publicItems.find((x) => x.id === id) ||
      (state.bookmarksMap[id]
        ? {
            id,
            title: state.bookmarksMap[id].title,
            url: state.bookmarksMap[id].url,
            source_name: state.bookmarksMap[id].source_name,
            category: state.bookmarksMap[id].category,
            summary: state.bookmarksMap[id].summary,
            published_at: state.bookmarksMap[id].published_at,
          }
        : null)
    );
  }

  function syncReaderBookmarkBtn() {
    if (!els['feed-reader-bm']) return;
    const item = state.readerItem;
    const hasId = Boolean(item && item.id);
    els['feed-reader-bm'].hidden = !hasId;
    if (!hasId) return;
    const isBm = Boolean(state.bookmarksMap[item.id]);
    els['feed-reader-bm'].textContent = isBm ? '★ 已收藏' : '☆ 收藏';
    els['feed-reader-bm'].classList.toggle('is-active', isBm);
  }

  function closeReaderModal(fromPopState = false) {
    if (!els['feed-reader-modal'] || els['feed-reader-modal'].hidden) return;
    state.readerItem = null;
    window.AiCore.modalStack.close('feed-reader', { fromPopState });
  }

  function renderReaderParagraphs(paragraphs) {
    return paragraphs
      .map((p) => {
        const tag = typeof p === 'object' && p ? p.tag : 'p';
        const txt = typeof p === 'object' && p ? p.text : String(p || '');
        if (tag === 'h1' || tag === 'h2' || tag === 'h3') return `<h3 class="reader-h">${escapeHtml(txt)}</h3>`;
        if (tag === 'blockquote') return `<blockquote class="reader-q">${escapeHtml(txt)}</blockquote>`;
        if (tag === 'li') return `<p class="reader-li">• ${escapeHtml(txt)}</p>`;
        return `<p>${escapeHtml(txt)}</p>`;
      })
      .join('');
  }

  async function fetchReaderArticleBody(item, reqId) {
    if (!item || !item.url || !els['feed-reader-body']) return;
    const cached = state.articleCache.get(item.url);
    if (cached && Array.isArray(cached) && cached.length > 0) {
      els['feed-reader-body'].innerHTML = renderReaderParagraphs(cached);
      return;
    }
    els['feed-reader-body'].innerHTML = '<div class="feed-reader-loading">正在经中转机提取网页正文，可随时点击「外部浏览器打开 ↗」...</div>';
    try {
      state.apiUrl = resolveApiUrl();
      const headers = state.token ? { Authorization: `Bearer ${state.token}` } : {};
      const data = await apiFetch(`/api/feeds/article?url=${encodeURIComponent(item.url)}`, { method: 'GET', headers }, false);
      if (reqId !== state.readerReqSeq || !els['feed-reader-body']) return;
      if (data && data.ok && Array.isArray(data.paragraphs) && data.paragraphs.length > 0) {
        state.articleCache.set(item.url, data.paragraphs);
        els['feed-reader-body'].innerHTML = renderReaderParagraphs(data.paragraphs);
      } else {
        const reason = data?.fallbackReason || '该站点暂不支持内嵌正文提取，请查看上方摘要或使用外部浏览器打开。';
        els['feed-reader-body'].innerHTML =
          `<div class="feed-reader-fallback"><p>${escapeHtml(reason)}</p>` +
          `<a class="chip-btn accent-chip" href="${escapeHtml(item.url)}" target="_blank" rel="noopener noreferrer">在外部浏览器查看原文 ↗</a></div>`;
      }
    } catch (_) {
      if (reqId !== state.readerReqSeq || !els['feed-reader-body']) return;
      els['feed-reader-body'].innerHTML =
        `<div class="feed-reader-fallback"><p>正文加载失败，可先阅读摘要或点击下方在外部浏览器中打开原文。</p>` +
        `<a class="chip-btn accent-chip" href="${escapeHtml(item.url)}" target="_blank" rel="noopener noreferrer">在外部浏览器查看原文 ↗</a></div>`;
    }
  }

  function renderReaderOnDemandPrompt(item) {
    if (!els['feed-reader-body']) return;
    els['feed-reader-body'].innerHTML =
      `<div class="feed-reader-ondemand">` +
      `<p>已默认关闭自动抓取原文（<strong>0 网络请求</strong>，节省香港中转机流量）。你可直接阅读上方摘要，或按需选择：</p>` +
      `<div class="feed-reader-ondemand-actions">` +
      `<button type="button" class="chip-btn accent-chip" id="feed-reader-load-btn">按需加载正文（经中转机）</button>` +
      `<a class="chip-btn" href="${escapeHtml(item.url)}" target="_blank" rel="noopener noreferrer">外部浏览器打开 ↗（手机直连）</a>` +
      `</div>` +
      `<p class="feed-reader-ondemand-tip">如需恢复自动抓取，可在右上角「⚙ 设置 → 省流网络」开启。</p>` +
      `</div>`;
  }

  async function openReaderModal(item) {
    if (!item || !item.url || !els['feed-reader-modal']) return;
    state.readerItem = item;
    const reqId = ++state.readerReqSeq;

    // Update header & metadata immediately
    const meta = item.is_custom ? { cls: 'fcat-custom' } : (CAT_META[item.category] || CAT_META.other);
    if (els['feed-reader-src']) {
      els['feed-reader-src'].textContent = item.source_name || '原文';
      els['feed-reader-src'].className = `feed-src-pill ${meta.cls}`;
    }
    if (els['feed-reader-title']) els['feed-reader-title'].textContent = item.title || '原文阅读';
    if (els['feed-reader-meta']) {
      let host = '';
      try { host = new URL(item.url).hostname; } catch (_) {}
      const parts = [
        item.published_at ? relativeTime(item.published_at) : '',
        item.meta || '',
        host,
      ].filter(Boolean);
      els['feed-reader-meta'].textContent = parts.join(' · ');
    }
    if (els['feed-reader-summary']) {
      if (item.summary) {
        els['feed-reader-summary'].textContent = item.summary;
        els['feed-reader-summary'].hidden = false;
      } else {
        els['feed-reader-summary'].hidden = true;
      }
    }
    if (els['feed-reader-external']) {
      els['feed-reader-external'].href = item.url;
    }
    if (els['feed-reader-scroll']) els['feed-reader-scroll'].scrollTop = 0;

    syncReaderBookmarkBtn();
    window.AiCore.modalStack.open('feed-reader', els['feed-reader-modal'], (fromPop) => closeReaderModal(fromPop));

    const cached = state.articleCache.get(item.url);
    const autoFetch = Boolean(window.AiCore?.getReaderAutoFetch?.());
    if (cached && cached.length > 0) {
      els['feed-reader-body'].innerHTML = renderReaderParagraphs(cached);
    } else if (autoFetch) {
      await fetchReaderArticleBody(item, reqId);
    } else {
      renderReaderOnDemandPrompt(item);
    }
  }

  function bindEvents() {
    if (els['feed-reader-back']) els['feed-reader-back'].addEventListener('click', () => closeReaderModal(false));
    if (els['feed-reader-close']) els['feed-reader-close'].addEventListener('click', () => closeReaderModal(false));
    if (els['feed-reader-backdrop']) els['feed-reader-backdrop'].addEventListener('click', () => closeReaderModal(false));
    if (els['feed-reader-copy']) {
      els['feed-reader-copy'].addEventListener('click', async () => {
        const u = state.readerItem?.url;
        if (!u) return;
        try {
          if (navigator.clipboard && navigator.clipboard.writeText) {
            await navigator.clipboard.writeText(u);
          } else {
            const ta = document.createElement('textarea');
            ta.value = u;
            document.body.appendChild(ta);
            ta.select();
            document.execCommand('copy');
            document.body.removeChild(ta);
          }
          showToast('已复制原文链接');
        } catch (_) {
          showToast('复制失败，请长按链接复制', true);
        }
      });
    }
    if (els['feed-reader-bm']) {
      els['feed-reader-bm'].addEventListener('click', () => {
        const item = state.readerItem;
        if (!item || !item.id) return;
        const nextBm = !state.bookmarksMap[item.id];
        if (nextBm) {
          state.bookmarksMap[item.id] = {
            item_id: item.id,
            bookmarked: 1,
            title: item.title,
            url: item.url,
            source_name: item.source_name,
            category: item.category,
            summary: item.summary,
            published_at: item.published_at,
          };
        } else {
          delete state.bookmarksMap[item.id];
        }
        syncReaderBookmarkBtn();
        if (state.category === 'bookmarks') renderList();
        else if (els['feeds-list']) {
          const card = [...els['feeds-list'].children].find((node) => node.dataset.itemId === item.id);
          syncFeedCardActions(card, item.id);
        }
        if (isCloudUnlocked()) {
          apiFetch('/api/feeds/state', {
            method: 'POST',
            body: JSON.stringify({
              item_id: item.id,
              bookmarked: nextBm,
              title: item.title,
              url: item.url,
              source_name: item.source_name,
              category: item.category,
              summary: item.summary,
              published_at: item.published_at,
            }),
          }, true).catch((err) => showToast(err.message, true));
        } else {
          saveLocalBookmarks();
          showToast(nextBm ? '已收藏至本机（解锁后云同步）' : '已取消收藏');
        }
      });
    }
    bindModeTabs();
    bindFeedPaging();
    if (els['feeds-low-stim-toggle']) {
      els['feeds-low-stim-toggle'].addEventListener('click', () => {
        state.lowStim = !state.lowStim;
        localStorage.setItem(STORAGE_LOW_STIM, state.lowStim ? '1' : '0');
        renderAll();
      });
    }
    if (els['feeds-expand-all-btn']) {
      els['feeds-expand-all-btn'].setAttribute('aria-controls', 'feeds-list');
      els['feeds-expand-all-btn'].addEventListener('click', () => {
        feedPage.unfolded = true;
        appendFeedBatch(true);
      });
    }
    if (els['feed-reader-body']) {
      els['feed-reader-body'].addEventListener('click', (e) => {
        if (e.target.closest('#feed-reader-load-btn') && state.readerItem) {
          fetchReaderArticleBody(state.readerItem, ++state.readerReqSeq);
        }
      });
    }
    if (els['feeds-digests-list']) {
      els['feeds-digests-list'].addEventListener('click', async (e) => {
        const refresh = e.target.closest('[data-refresh-digests]');
        if (refresh) {
          if (state.isGeneratingDigest || state.isLoadingDigests) return;
          refresh.disabled = true;
          refresh.textContent = '刷新中…';
          await loadDigests(false, { force: true });
          return;
        }
        if (e.target.closest('[data-gen-digest]')) {
          await handleGenerateDigest();
          return;
        }
        const expBtn = e.target.closest('[data-toggle-digest]');
        if (expBtn) {
          if (!state.expandedDigests) state.expandedDigests = new Set();
          const did = expBtn.dataset.toggleDigest;
          if (state.expandedDigests.has(did)) state.expandedDigests.delete(did);
          else state.expandedDigests.add(did);
          renderDigests();
          return;
        }
        const dLink = e.target.closest('[data-open-digest-url]');
        if (dLink) {
          e.preventDefault();
          openReaderModal({
            id: '',
            title: dLink.dataset.openDigestTitle || 'AI 简报原文',
            url: dLink.dataset.openDigestUrl,
            source_name: dLink.dataset.openDigestSrc || '原文',
            category: 'ai',
            summary: dLink.dataset.openDigestSummary || '',
            published_at: '',
          });
          return;
        }
        const delBtn = e.target.closest('[data-del-digest]');
        if (!delBtn || !isCloudUnlocked()) return;
        const id = delBtn.dataset.delDigest;
        try {
          await apiFetch(`/api/feeds/digests/${encodeURIComponent(id)}`, { method: 'DELETE' }, true);
          state.digests = state.digests.filter((d) => d.id !== id);
          renderDigests();
          showToast('已删除该条简报');
        } catch (err) {
          showToast(err.message, true);
        }
      });
    }
    if (els['feeds-builtin-sources-list']) {
      els['feeds-builtin-sources-list'].addEventListener('click', async (e) => {
        const chip = e.target.closest('[data-toggle-src]');
        if (!chip) return;
        const srcId = chip.dataset.toggleSrc;
        const willEnable = state.disabledSources.has(srcId);
        if (willEnable) state.disabledSources.delete(srcId);
        else state.disabledSources.add(srcId);
        saveLocalDisabledSources();
        renderDrawers();
        renderList();
        if (isCloudUnlocked()) {
          apiFetch('/api/feeds/sources/toggle', {
            method: 'POST',
            body: JSON.stringify({ source_id: srcId, enabled: willEnable }),
          }, true).catch((err) => showToast(err.message, true));
        } else {
          showToast(willEnable ? '已恢复显示该信息源（本机生效）' : '已隐藏该信息源（解锁后多端同步）');
        }
      });
    }
    if (els['feeds-reset-sources']) {
      els['feeds-reset-sources'].addEventListener('click', async () => {
        const prev = [...state.disabledSources];
        if (prev.length === 0) return;
        state.disabledSources.clear();
        saveLocalDisabledSources();
        renderDrawers();
        renderList();
        if (isCloudUnlocked()) {
          await Promise.all(
            prev.map((id) =>
              apiFetch('/api/feeds/sources/toggle', { method: 'POST', body: JSON.stringify({ source_id: id, enabled: true }) }, true).catch(() => {})
            )
          );
        }
        showToast('已恢复全部内置信息源');
      });
    }

    if (els['feeds-filter-tabs']) {
      els['feeds-filter-tabs'].addEventListener('click', (e) => {
        const btn = e.target.closest('.filter-btn');
        if (!btn) return;
        state.category = btn.dataset.fcat || 'all';
        els['feeds-filter-tabs'].querySelectorAll('.filter-btn').forEach((b) => {
          const act = b === btn;
          b.classList.toggle('active', act);
          b.setAttribute('aria-selected', String(act));
        });
        if (state.category === 'zhihu' && !state.zhihuLoading) loadZhihu();
        else renderList();
      });
    }

    if (els['feeds-search']) {
      els['feeds-search'].addEventListener('input', (e) => {
        state.search = e.target.value;
        renderList();
      });
    }

    if (els['feeds-pin-toggle']) {
      els['feeds-pin-toggle'].addEventListener('click', () => {
        state.pinMatched = !state.pinMatched;
        localStorage.setItem(STORAGE_PIN_PREF, state.pinMatched ? '1' : '0');
        renderAll();
      });
    }

    if (els['feeds-refresh-btn']) {
      els['feeds-refresh-btn'].addEventListener('click', handleRefresh);
    }

    if (els['feeds-auth-pill']) {
      els['feeds-auth-pill'].addEventListener('click', () => {
        const tabVault = $('tab-vault');
        if (tabVault) tabVault.click();
      });
    }

    if (els['feeds-toggle-kw']) {
      els['feeds-toggle-kw'].addEventListener('click', () => {
        state.openDrawer = state.openDrawer === 'keywords' ? '' : 'keywords';
        renderDrawers();
      });
    }

    if (els['feeds-toggle-rss']) {
      els['feeds-toggle-rss'].addEventListener('click', () => {
        state.openDrawer = state.openDrawer === 'rss' ? '' : 'rss';
        renderDrawers();
      });
    }

    // Add keyword
    if (els['feeds-kw-form']) {
      els['feeds-kw-form'].addEventListener('submit', async (e) => {
        e.preventDefault();
        const kw = els['feeds-kw-input'].value.trim();
        const cat = els['feeds-kw-cat'].value || 'general';
        if (!kw) return;
        if (isCloudUnlocked()) {
          try {
            await apiFetch('/api/feeds/keywords', { method: 'POST', body: JSON.stringify({ keyword: kw, category: cat }) }, true);
            state.keywords = [...state.keywords.filter((x) => x.keyword !== kw), { keyword: kw, category: cat }];
            els['feeds-kw-input'].value = '';
            showToast(`已添加兴趣词「${kw}」并同步云端`);
            renderAll();
          } catch (err) {
            showToast(err.message, true);
          }
        } else {
          state.keywords = [...state.keywords.filter((x) => x.keyword !== kw), { keyword: kw, category: cat }];
          saveLocalKeywords();
          els['feeds-kw-input'].value = '';
          showToast(`已添加本机词条「${kw}」（解锁后可云同步）`);
          renderAll();
        }
      });
    }

    // Filter or delete keyword
    if (els['feeds-kw-list']) {
      els['feeds-kw-list'].addEventListener('click', async (e) => {
        const filterBtn = e.target.closest('[data-filter-kw]');
        if (filterBtn) {
          const kw = filterBtn.dataset.filterKw;
          state.keywordFilter = state.keywordFilter === kw ? '' : kw;
          renderAll();
          return;
        }
        const delBtn = e.target.closest('[data-del-kw]');
        if (delBtn) {
          const kw = delBtn.dataset.delKw;
          if (state.keywordFilter === kw) state.keywordFilter = '';
          if (isCloudUnlocked()) {
            try {
              await apiFetch(`/api/feeds/keywords/${encodeURIComponent(kw)}`, { method: 'DELETE' }, true);
              state.keywords = state.keywords.filter((x) => x.keyword !== kw);
              renderAll();
            } catch (err) {
              showToast(err.message, true);
            }
          } else {
            state.keywords = state.keywords.filter((x) => x.keyword !== kw);
            saveLocalKeywords();
            renderAll();
          }
        }
      });
    }

    // Add custom RSS
    if (els['feeds-rss-form']) {
      els['feeds-rss-form'].addEventListener('submit', async (e) => {
        e.preventDefault();
        if (!isCloudUnlocked()) {
          showToast('请先前往「记录」页签解锁口令', true);
          return;
        }
        const name = els['feeds-rss-name'].value.trim();
        const url = els['feeds-rss-url'].value.trim();
        const category = els['feeds-rss-cat'].value || 'other';
        if (!name || !url) return;
        const btn = els['feeds-rss-form'].querySelector('button[type="submit"]');
        if (btn) { btn.disabled = true; btn.textContent = '校验中…'; }
        try {
          const res = await apiFetch('/api/feeds/sources', { method: 'POST', body: JSON.stringify({ name, url, category }) }, true);
          state.customSources.unshift(res.source);
          if (Array.isArray(res.items)) state.customItems = [...res.items, ...state.customItems];
          els['feeds-rss-name'].value = '';
          els['feeds-rss-url'].value = '';
          showToast(`已订阅「${name}」，拉取到 ${res.fetchedCount || 0} 条内容`);
          renderAll();
        } catch (err) {
          showToast(err.message, true);
        } finally {
          if (btn) { btn.disabled = !isCloudUnlocked(); btn.textContent = '添加订阅'; }
        }
      });
    }

    // Delete custom RSS
    if (els['feeds-rss-list']) {
      els['feeds-rss-list'].addEventListener('click', async (e) => {
        const delBtn = e.target.closest('[data-del-rss]');
        if (!delBtn) return;
        const id = delBtn.dataset.delRss;
        try {
          await apiFetch(`/api/feeds/sources/${encodeURIComponent(id)}`, { method: 'DELETE' }, true);
          state.customSources = state.customSources.filter((s) => s.id !== id);
          state.customItems = state.customItems.filter((it) => it.source_id !== id);
          showToast('已移除订阅源');
          renderAll();
        } catch (err) {
          showToast(err.message, true);
        }
      });
    }

    // List actions: bookmark, read toggle, mark read on click
    if (els['feeds-list']) {
      els['feeds-list'].addEventListener('click', async (e) => {
        const bmBtn = e.target.closest('[data-bookmark]');
        if (bmBtn) {
          const id = bmBtn.dataset.bookmark;
          const item = findItemById(id);
          if (!item) return;
          const nextBm = !state.bookmarksMap[id];
          if (nextBm) {
            state.bookmarksMap[id] = {
              item_id: id,
              bookmarked: 1,
              title: item.title,
              url: item.url,
              source_name: item.source_name,
              category: item.category,
              summary: item.summary,
              published_at: item.published_at,
            };
          } else {
            delete state.bookmarksMap[id];
          }
          if (state.category === 'bookmarks') renderList();
          else syncFeedCardActions(bmBtn.closest('.feed-card'), id);
          if (isCloudUnlocked()) {
            apiFetch('/api/feeds/state', {
              method: 'POST',
              body: JSON.stringify({
                item_id: id,
                bookmarked: nextBm,
                title: item.title,
                url: item.url,
                source_name: item.source_name,
                category: item.category,
                summary: item.summary,
                published_at: item.published_at,
              }),
            }, true).catch((err) => showToast(err.message, true));
          } else {
            saveLocalBookmarks();
            showToast(nextBm ? '已收藏至本机（解锁后云同步）' : '已取消收藏');
          }
          return;
        }

        const readBtn = e.target.closest('[data-read]');
        if (readBtn) {
          const id = readBtn.dataset.read;
          const nextRead = !state.readSet.has(id);
          if (nextRead) state.readSet.add(id);
          else state.readSet.delete(id);
          syncFeedCardActions(readBtn.closest('.feed-card'), id);
          if (isCloudUnlocked()) {
            apiFetch('/api/feeds/state', { method: 'POST', body: JSON.stringify({ item_id: id, is_read: nextRead }) }, true).catch(() => {});
          } else {
            saveLocalRead();
          }
          return;
        }

        const link = e.target.closest('[data-open-id]');
        if (link) {
          e.preventDefault();
          const id = link.dataset.openId;
          const item = findItemById(id);
          if (!state.readSet.has(id)) {
            state.readSet.add(id);
            syncFeedCardActions(link.closest('.feed-card'), id);
            if (isCloudUnlocked()) {
              apiFetch('/api/feeds/state', { method: 'POST', body: JSON.stringify({ item_id: id, is_read: true }) }, true).catch(() => {});
            } else {
              saveLocalRead();
            }
          }
          if (item) openReaderModal(item);
        }
      });
    }

    // Sync immediately when Vault unlocks/locks or API route switches
    window.addEventListener('aiweb:vault-auth-changed', () => {
      reloadAuth();
    });
    window.addEventListener('aiweb:api-route-changed', () => {
      state.apiUrl = resolveApiUrl();
      if (state.viewMode === 'local-life') activateLocalLife();
      if (state.viewMode === 'stream' && state.category === 'zhihu' && !$('view-feeds')?.hidden) loadZhihu({ force: true });
    });
  }

  function reloadAuth() {
    state.apiUrl = resolveApiUrl();
    state.token = readToken();
    updateAuthChrome();
    if (isCloudUnlocked()) {
      loadPersonalFeeds();
    } else {
      state.customItems = [];
      state.customSources = [];
      state.loadedPersonal = false;
      loadLocalFallbackState();
      renderAll();
    }
  }

  function activateLocalLife() {
    const panel = els['feeds-local-life-view'];
    if (!panel || $('view-feeds')?.hidden) return;
    window.LocalLifeApp?.activate(panel, resolveApiUrl);
  }

  function setViewMode(mode) {
    state.viewMode = VIEW_MODES.includes(mode) ? mode : 'digests';
    window.AiCore.rememberSectionView('feeds', state.viewMode);
    setModeTabStop();
    renderModeView();
    if (state.viewMode === 'local-life') {
      activateLocalLife();
    } else if (state.viewMode === 'stream') {
      if (state.category === 'zhihu') loadZhihu();
      if (!state.loadedPublic) loadPublicFeeds(true);
      if (isCloudUnlocked() && !state.loadedPersonal) loadPersonalFeeds();
    } else if (!state.loadedDigests) {
      loadDigests(true);
    }
  }

  function activate() {
    if (!state.initialized) {
      cacheEls();
      loadLocalDisabledSources();
      bindEvents();
      state.initialized = true;
    }
    state.apiUrl = resolveApiUrl();
    state.token = readToken();
    updateAuthChrome();
    setModeTabStop();
    renderModeView();
    if (state.viewMode === 'local-life') {
      activateLocalLife();
      return;
    }
    if (!state.loadedDigests) {
      loadDigests(true);
    }
    if (state.viewMode === 'stream' && state.category === 'zhihu') loadZhihu();
    if (state.viewMode === 'stream' && !state.loadedPublic) {
      loadPublicFeeds(true);
    }
    if (isCloudUnlocked() && !state.loadedPersonal && state.viewMode === 'stream') {
      loadPersonalFeeds();
    } else {
      renderAll();
    }
  }

  window.FeedsApp = {
    activate,
    reloadAuth,
    setViewMode,
    getViewMode: () => state.viewMode,
    getLatestDigest: () => (state.digests && state.digests[0]) || null,
  };
})();
