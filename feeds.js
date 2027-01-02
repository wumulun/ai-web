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
  const DEFAULT_API_URL = 'https://43.134.213.133';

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
    viewMode: 'stream', // 'stream' | 'digests'
    apiUrl: DEFAULT_API_URL,
    token: '',
    publicItems: [],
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
  };

  const $ = (id) => document.getElementById(id);
  const els = {};

  function cacheEls() {
    const ids = [
      'feeds-mode-stream', 'feeds-mode-digests', 'feeds-digest-count',
      'feeds-stream-view', 'feeds-digests-view',
      'feeds-gen-digest-btn', 'feeds-digests-refresh-btn', 'feeds-digests-list',
      'feeds-match-count', 'feeds-search', 'feeds-pin-toggle', 'feeds-refresh-btn',
      'feeds-auth-pill', 'feeds-meta-bar', 'feeds-toast',
      'feeds-toggle-kw', 'feeds-toggle-rss', 'feeds-kw-count', 'feeds-src-ratio', 'feeds-rss-count',
      'feeds-keywords-drawer', 'feeds-kw-list', 'feeds-kw-form', 'feeds-kw-input', 'feeds-kw-cat', 'feeds-kw-hint',
      'feeds-rss-drawer', 'feeds-builtin-sources-list', 'feeds-reset-sources',
      'feeds-rss-list', 'feeds-rss-form', 'feeds-rss-name', 'feeds-rss-url', 'feeds-rss-cat', 'feeds-rss-hint',
      'feeds-list', 'feeds-filter-tabs',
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
      if (parsed && parsed.token && parsed.expiresAt && parsed.expiresAt > Date.now() + 60000) {
        return parsed.token;
      }
    } catch (_) { /* ignore */ }
    return '';
  }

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

  async function loadPublicFeeds(forceRender = true) {
    state.apiUrl = resolveApiUrl();
    if (forceRender && !state.loadedPublic && els['feeds-list']) {
      els['feeds-list'].innerHTML = '<div class="feeds-empty">正在拉取最新知乎、投资与 AI 情报…</div>';
    }
    try {
      const data = await apiFetch('/api/feeds/public');
      state.publicItems = Array.isArray(data.items) ? data.items : [];
      state.sources = Array.isArray(data.sources) ? data.sources : [];
      state.lastRefreshedAt = data.lastRefreshedAt || '';
      state.loadedPublic = true;
      if (!isCloudUnlocked()) {
        loadLocalFallbackState(Array.isArray(data.defaultKeywords) ? data.defaultKeywords : []);
      }
      renderAll();
    } catch (err) {
      if (els['feeds-list']) {
        els['feeds-list'].innerHTML = `<div class="feeds-empty is-error">加载公开情报失败：${escapeHtml(err.message || '网络异常')}</div>`;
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
      await loadPublicFeeds(false);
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

  async function loadDigests(forceRender = false) {
    state.apiUrl = resolveApiUrl();
    if ((forceRender || !state.loadedDigests) && els['feeds-digests-list']) {
      els['feeds-digests-list'].innerHTML = '<div class="feeds-empty">正在加载 AI 精选简报…</div>';
    }
    try {
      const data = await apiFetch('/api/feeds/digests');
      state.digests = Array.isArray(data.digests) ? data.digests : [];
      state.loadedDigests = true;
      renderDigests();
    } catch (err) {
      if (els['feeds-digests-list']) {
        els['feeds-digests-list'].innerHTML = `<div class="feeds-empty is-error">加载简报失败：${escapeHtml(err.message || '网络异常')}</div>`;
      }
    }
  }

  async function handleGenerateDigest() {
    if (state.isGeneratingDigest) return;
    if (!isCloudUnlocked()) {
      showToast('请先前往「记录」页签解锁口令以触发实时 AI 汇总', true);
      return;
    }
    state.isGeneratingDigest = true;
    const btn = els['feeds-gen-digest-btn'];
    if (btn) { btn.disabled = true; btn.textContent = '生成中…'; }
    try {
      const res = await apiFetch('/api/feeds/digests/generate', { method: 'POST' }, true);
      if (res.digest) {
        state.digests = [res.digest, ...state.digests.filter((d) => d.id !== res.digest.id)];
        showToast('今日 AI 精选简报已更新');
        renderDigests();
      }
    } catch (err) {
      showToast(err.message || '生成简报失败', true);
    } finally {
      state.isGeneratingDigest = false;
      if (btn) { btn.disabled = false; btn.textContent = '✨ 立即生成今日速览'; }
    }
  }

  function renderModeView() {
    const isDigests = state.viewMode === 'digests';
    if (els['feeds-stream-view']) els['feeds-stream-view'].hidden = isDigests;
    if (els['feeds-digests-view']) els['feeds-digests-view'].hidden = !isDigests;
    if (els['feeds-mode-stream']) {
      els['feeds-mode-stream'].classList.toggle('active', !isDigests);
      els['feeds-mode-stream'].setAttribute('aria-selected', String(!isDigests));
    }
    if (els['feeds-mode-digests']) {
      els['feeds-mode-digests'].classList.toggle('active', isDigests);
      els['feeds-mode-digests'].setAttribute('aria-selected', String(isDigests));
    }
  }

  function renderDigests() {
    if (els['feeds-digest-count']) els['feeds-digest-count'].textContent = String(state.digests.length);
    if (!els['feeds-digests-list']) return;
    if (state.digests.length === 0) {
      els['feeds-digests-list'].innerHTML = '<div class="feeds-empty">暂无简报，点击上方「立即生成今日速览」或等待每日自动汇总</div>';
      return;
    }
    const unlocked = isCloudUnlocked();
    els['feeds-digests-list'].innerHTML = state.digests
      .map((d) => {
        const isDeep = d.kind === 'deep';
        const kindLabel = isDeep ? 'AI 深度专题' : '每日自动速览';
        const modelLabel = d.model === 'rule-fallback' ? '关键词精选' : d.model === 'assistant-push' ? 'Assistant 推送' : 'Workers AI';
        const tagsHtml = (Array.isArray(d.tags) ? d.tags : [])
          .map((t) => `<span class="digest-tag">${escapeHtml(t)}</span>`)
          .join('');
        const hlHtml = (Array.isArray(d.highlights) ? d.highlights : [])
          .map((h, idx) => {
            const linkHtml = h.url
              ? `<a class="digest-hl-link" href="${escapeHtml(h.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(h.source_name || '原文')} ↗</a>`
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
        return `
          <article class="panel digest-card ${isDeep ? 'is-deep' : ''}" data-digest-id="${escapeHtml(d.id)}">
            <div class="digest-card-head">
              <div class="digest-badges">
                <span class="digest-date tabular">${escapeHtml(d.digest_date)}</span>
                <span class="digest-kind ${isDeep ? 'is-deep' : ''}">${kindLabel}</span>
                <span class="digest-model">${escapeHtml(modelLabel)}</span>
              </div>
              ${unlocked ? `<button type="button" class="event-del" data-del-digest="${escapeHtml(d.id)}" aria-label="删除简报">×</button>` : ''}
            </div>
            <h3 class="digest-title">${escapeHtml(d.title)}</h3>
            ${d.tldr ? `<div class="digest-tldr">${escapeHtml(d.tldr)}</div>` : ''}
            ${tagsHtml ? `<div class="digest-tags">${tagsHtml}</div>` : ''}
            <ol class="digest-highlights">${hlHtml}</ol>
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
    }

    const q = state.search.trim().toLowerCase();
    const kwFilterLower = state.keywordFilter.toLowerCase();

    let filtered = allItems.filter((it) => {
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

    if (filtered.length === 0) {
      let emptyText = '当前筛选下暂无内容';
      if (state.category === 'bookmarks') emptyText = '暂无收藏条目，点击资讯卡片右下角 ★ 即可加入收藏';
      if (state.category === 'custom' && !isCloudUnlocked()) emptyText = '请先前往「记录」页签解锁口令以查看自定义 RSS 订阅内容';
      if (state.category === 'custom' && isCloudUnlocked() && state.customSources.length === 0) emptyText = '暂未添加自定义 RSS，点击上方「自定义 RSS」按钮即可添加';
      els['feeds-list'].innerHTML = `<div class="feeds-empty">${emptyText}</div>`;
      return;
    }

    els['feeds-list'].innerHTML = filtered
      .map((it) => {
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
            <a class="feed-title" href="${escapeHtml(it.url)}" target="_blank" rel="noopener noreferrer" data-open-id="${escapeHtml(it.id)}">${escapeHtml(it.title)}</a>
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
      })
      .join('');
  }

  function renderAll() {
    renderModeView();
    updateAuthChrome();
    renderDrawers();
    renderList();
    renderDigests();
    if (els['feeds-pin-toggle']) {
      els['feeds-pin-toggle'].classList.toggle('active', state.pinMatched);
    }
  }

  function findItemById(id) {
    return (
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

  function bindEvents() {
    if (els['feeds-mode-stream']) {
      els['feeds-mode-stream'].addEventListener('click', () => {
        state.viewMode = 'stream';
        renderModeView();
      });
    }
    if (els['feeds-mode-digests']) {
      els['feeds-mode-digests'].addEventListener('click', () => {
        state.viewMode = 'digests';
        renderModeView();
        if (!state.loadedDigests) loadDigests(true);
      });
    }
    if (els['feeds-gen-digest-btn']) {
      els['feeds-gen-digest-btn'].addEventListener('click', handleGenerateDigest);
    }
    if (els['feeds-digests-refresh-btn']) {
      els['feeds-digests-refresh-btn'].addEventListener('click', () => loadDigests(true));
    }
    if (els['feeds-digests-list']) {
      els['feeds-digests-list'].addEventListener('click', async (e) => {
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
        renderList();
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
          renderList();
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
          renderList();
          if (isCloudUnlocked()) {
            apiFetch('/api/feeds/state', { method: 'POST', body: JSON.stringify({ item_id: id, is_read: nextRead }) }, true).catch(() => {});
          } else {
            saveLocalRead();
          }
          return;
        }

        const link = e.target.closest('[data-open-id]');
        if (link) {
          const id = link.dataset.openId;
          if (!state.readSet.has(id)) {
            state.readSet.add(id);
            const card = link.closest('.feed-card');
            if (card) card.classList.add('is-read');
            if (isCloudUnlocked()) {
              apiFetch('/api/feeds/state', { method: 'POST', body: JSON.stringify({ item_id: id, is_read: true }) }, true).catch(() => {});
            } else {
              saveLocalRead();
            }
          }
        }
      });
    }

    // Sync immediately when Vault unlocks or locks
    window.addEventListener('aiweb:vault-auth-changed', () => {
      reloadAuth();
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
    if (!state.loadedPublic) {
      loadPublicFeeds(true);
    }
    if (!state.loadedDigests) {
      loadDigests(false);
    }
    if (isCloudUnlocked() && !state.loadedPersonal) {
      loadPersonalFeeds();
    } else {
      renderAll();
    }
  }

  window.FeedsApp = { activate, reloadAuth };
})();
