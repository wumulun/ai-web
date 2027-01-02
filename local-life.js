/* Public city activities: consume snapshots only, never scrape or proxy source pages. */
(() => {
  'use strict';

  const CITIES = { beijing: '北京', taiyuan: '太原' };
  const REUSE_MS = 5 * 60 * 1000;
  const RETRY_MS = 60 * 1000;
  const SOURCE_LINKS = {
    beijing: [
      ['showstart', '秀动', 'https://www.showstart.com/event/list?cityCode=10'],
      ['culture-tourism', '北京市文化和旅游局', 'https://whlyj.beijing.gov.cn/'],
      ['huodongxing', '活动行', 'https://bj.huodongxing.com/'],
    ],
    taiyuan: [
      ['showstart', '秀动', 'https://www.showstart.com/event/list?cityCode=351'],
      ['culture-tourism', '太原市文化和旅游局', 'https://wlj.taiyuan.gov.cn/'],
      ['huodongxing', '活动行', 'https://www.huodongxing.com/events?city=%E5%A4%AA%E5%8E%9F&page=1'],
    ],
  };
  const STATUS = new Map([
    ['usable', '可用'], ['stale', '旧快照'], ['empty', '暂无条目'],
    ['unavailable', '暂不可用'], ['not_ready', '暂无快照'],
  ]);
  const clock = new Intl.DateTimeFormat('zh-CN', {
    timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  });

  let ui;
  let resolveApiUrl;
  let city = 'beijing';
  let viewKey = '';
  const views = new Map();

  function node(tag, className = '', text = '') {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text) el.textContent = text;
    return el;
  }

  function asText(value) {
    return typeof value === 'string' ? value.trim() : '';
  }

  function sourceUrl(value, sourceId, selectedCity) {
    try {
      const url = new URL(asText(value));
      if (url.protocol !== 'https:' || url.username || url.password || url.port) return '';
      const host = url.hostname;
      if (sourceId === 'showstart' && host === 'www.showstart.com') return url.href;
      if (sourceId === 'culture-tourism' && host === new URL(SOURCE_LINKS[selectedCity][1][2]).hostname) return url.href;
      if (sourceId === 'huodongxing' && (host === 'huodongxing.com' || host.endsWith('.huodongxing.com'))) return url.href;
    } catch (_) { /* malformed or relative link */ }
    return '';
  }

  function externalLink(label, url) {
    const link = node('a', 'local-life-link', label);
    link.href = url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    const arrow = node('span', 'local-life-arrow', ' ↗');
    arrow.setAttribute('aria-hidden', 'true');
    link.append(arrow);
    link.setAttribute('aria-label', `${label}（在新标签页打开）`);
    return link;
  }

  function formatDate(value) {
    const str = asText(value);
    if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;
    const ms = Date.parse(str);
    return Number.isFinite(ms) ? clock.format(ms) : '';
  }

  function normalizeSnapshot(raw, selectedCity) {
    if (raw?.city !== selectedCity || !Array.isArray(raw.sources) || !Array.isArray(raw.items)) {
      throw new Error('Invalid local life snapshot');
    }
    const sources = new Map();
    let hadInvalidRows = false;
    for (const row of raw.sources) {
      const { id, status } = row || {};
      const url = sourceUrl(row?.url, id, selectedCity);
      const name = asText(row?.name);
      if (!url || !name || sources.has(id) || !STATUS.has(status)) {
        hadInvalidRows = true;
        continue;
      }
      sources.set(id, { id, name, url, status, updatedAt: row.updatedAt });
    }
    const items = [];
    const seenItems = new Set();
    for (const row of raw.items) {
      const source = sources.get(row?.sourceId);
      const url = sourceUrl(row?.url, row?.sourceId, selectedCity);
      const title = asText(row?.title);
      if (!source || !url || !title || !['usable', 'stale'].includes(source.status)) {
        hadInvalidRows = true;
        continue;
      }
      const itemKey = JSON.stringify([source.id, asText(row.id) || url]);
      if (seenItems.has(itemKey)) continue;
      seenItems.add(itemKey);
      items.push({ url, title, source, time: asText(row.time), venue: asText(row.venue), publishedAt: row.publishedAt });
    }
    return { items, sources: [...sources.values()], updatedAt: raw.updatedAt, hadInvalidRows };
  }

  function build(panel) {
    const head = node('header', 'panel local-life-head');
    head.dataset.city = city;
    const artBj = node('div', 'local-life-art art-beijing');
    artBj.setAttribute('aria-hidden', 'true');
    const artTy = node('div', 'local-life-art art-taiyuan');
    artTy.setAttribute('aria-hidden', 'true');

    const intro = node('div', 'local-life-intro');
    intro.append(node('h2', '', '本地生活'), node('p', '', '查看固定公开来源的活动快照。时间、地点和参与方式以原公告为准。'));

    const controls = node('div', 'local-life-controls');
    const fieldset = node('fieldset', 'local-life-cities');
    fieldset.append(node('legend', 'local-life-sr-only', '选择活动城市'));
    for (const [key, name] of Object.entries(CITIES)) {
      const label = node('label', 'local-life-city');
      const input = node('input', 'local-life-sr-only');
      input.type = 'radio';
      input.name = 'local-life-city';
      input.value = key;
      input.checked = key === city;
      label.append(input, node('span', '', name));
      fieldset.append(label);
    }
    fieldset.addEventListener('change', ({ target }) => {
      if (target.name !== 'local-life-city' || !Object.hasOwn(CITIES, target.value) || city === target.value) return;
      city = target.value;
      openCity();
    });

    const refresh = node('button', 'chip-btn local-life-refresh', '刷新快照');
    refresh.type = 'button';
    refresh.addEventListener('click', () => openCity({ force: true }));
    controls.append(fieldset, refresh);
    head.append(artBj, artTy, intro, controls);

    const status = node('p', 'local-life-status');
    status.setAttribute('role', 'status');
    const body = node('div', 'local-life-body');
    panel.replaceChildren(head, status, body);
    return { head, refresh, status, body };
  }

  function describe(view) {
    const name = CITIES[city];
    const snapshot = view.snapshot;
    if (view.pending && !snapshot) return `正在读取${name}的活动快照…`;
    if (view.failed && !snapshot) return `${name}活动暂不可用，未能取得快照。可稍后重试。`;
    if (!snapshot) return `${name}暂无活动快照。`;

    const when = formatDate(snapshot.updatedAt);
    const messages = [name + (snapshot.items.length ? ` · ${snapshot.items.length} 条活动` : '')];
    if (when) messages.push(`快照时间：${when}（北京时间）`);
    if (view.pending) messages.push('正在刷新，暂显示上次读取结果');
    else if (view.failed) messages.push('刷新失败，当前为上次读取的快照');
    if (snapshot.sources.some((s) => s.status === 'stale')) messages.push('含旧快照，请向来源确认');
    if (snapshot.sources.some((s) => s.status === 'unavailable')) messages.push('部分或全部来源暂不可用');
    if (snapshot.hadInvalidRows) messages.push('部分数据未能显示');
    return messages.join(' · ');
  }

  function drawSources(sources) {
    const section = node('section', 'panel local-life-sources');
    section.append(node('h3', '', '公开来源'));
    const list = node('ul', 'local-life-list');
    for (const source of sources) {
      const row = node('li', 'local-life-source');
      const updated = formatDate(source.updatedAt);
      row.append(externalLink(source.name, source.url));
      if (source.status) {
        const badge = STATUS.get(source.status);
        row.append(node('span', 'local-life-meta', updated ? `${badge} · ${updated}` : badge));
      }
      list.append(row);
    }
    section.append(list);
    return section;
  }

  function drawBody(view) {
    const snapshot = view.snapshot;
    if (!snapshot) {
      if (view.failed) {
        const links = SOURCE_LINKS[city].map(([, name, url]) => ({ name, url }));
        ui.body.replaceChildren(drawSources(links));
      } else {
        ui.body.replaceChildren();
      }
      return;
    }
    const itemsSection = node('section', 'panel local-life-activities');
    const itemsHeading = node('h3', '', `${CITIES[city]}活动`);
    itemsSection.append(itemsHeading);
    if (snapshot.items.length) {
      const list = node('ul', 'local-life-list');
      for (const item of snapshot.items) {
        const row = node('li', 'local-life-item');
        const title = node('h4');
        title.append(externalLink(item.title, item.url));
        row.append(title);
        const details = [item.time && `时间：${item.time}`, item.venue && `地点：${item.venue}`].filter(Boolean);
        if (details.length) row.append(node('p', 'local-life-details', details.join(' · ')));
        const published = formatDate(item.publishedAt);
        const meta = [item.source.name, published && `发布于 ${published}`, item.source.status === 'stale' && '旧快照'].filter(Boolean);
        row.append(node('p', 'local-life-meta', meta.join(' · ')));
        list.append(row);
      }
      itemsSection.append(list);
    } else {
      const statuses = snapshot.sources.map((source) => source.status);
      let message = '暂未收录活动；这不代表当地没有活动。';
      if (!statuses.length || statuses.every((s) => s === 'not_ready')) {
        message = '还没有可展示的活动快照。';
      } else if (snapshot.hadInvalidRows || statuses.some((s) => ['not_ready', 'unavailable', 'stale'].includes(s))) {
        message = '暂无可展示活动，部分来源未提供可用的近期数据。';
      }
      const emptyWrap = node('div', 'local-life-empty calm-empty');
      if (window.AiCore?.emptyStateSvg) {
        const svgHolder = node('span', 'calm-empty-art');
        svgHolder.innerHTML = window.AiCore.emptyStateSvg();
        emptyWrap.append(svgHolder);
      }
      emptyWrap.append(node('p', '', message));
      itemsSection.append(emptyWrap);
    }

    const sources = snapshot.sources.length
      ? snapshot.sources
      : SOURCE_LINKS[city].map(([, name, url]) => ({ name, url }));
    ui.body.replaceChildren(itemsSection, drawSources(sources));
  }

  function render(view, redraw) {
    const status = describe(view);
    if (ui.status.textContent !== status) ui.status.textContent = status;
    ui.body.setAttribute('aria-busy', String(view.pending));
    ui.refresh.setAttribute('aria-disabled', String(view.pending));
    if (redraw) drawBody(view);
  }

  async function load(view, key, base, selectedCity) {
    view.pending = true;
    view.failed = false;
    render(view, false);
    const controller = new AbortController();
    const deadline = setTimeout(() => controller.abort(), 12000);
    let changed = false;
    try {
      const res = await fetch(`${base}/api/feeds/local-life?city=${encodeURIComponent(selectedCity)}`, {
        cache: 'no-store', credentials: 'omit', redirect: 'error', signal: controller.signal,
      });
      if (!res.ok) throw new Error('Local life snapshot unavailable');
      const snapshot = normalizeSnapshot(await res.json(), selectedCity);
      changed = JSON.stringify(snapshot) !== JSON.stringify(view.snapshot);
      view.snapshot = snapshot;
    } catch (_) {
      view.failed = true;
      changed = !view.snapshot;
    } finally {
      clearTimeout(deadline);
      view.checkedAt = Date.now();
      view.pending = false;
      // A slow previous city's response may fill its cache, but never paints the current city.
      if (viewKey === key) render(view, changed);
    }
  }

  function openCity({ force = false } = {}) {
    if (ui?.head) ui.head.dataset.city = city;
    const base = resolveApiUrl().replace(/\/+$/, '');
    const key = `${base}:${city}`;
    if (!views.has(key)) views.set(key, { snapshot: null, pending: false, failed: false, checkedAt: 0 });
    const view = views.get(key);
    const moved = viewKey !== key;
    viewKey = key;
    if (moved) drawBody(view);
    const canReuse = Date.now() - view.checkedAt < (view.failed ? RETRY_MS : REUSE_MS);
    if (!view.pending && (force || !canReuse)) {
      void load(view, key, base, city);
    } else {
      render(view, false);
    }
  }

  window.LocalLifeApp = {
    activate(panel, getApiUrl) {
      resolveApiUrl = getApiUrl;
      if (!ui) ui = build(panel);
      openCity();
    },
  };
})();
