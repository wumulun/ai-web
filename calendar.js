/* ==========================================================================
   AI Assistant — Tools Workspace & App Shell Navigation (v21)
   - Default landing tab: 工具 (Today 2×2 Cockpit + 3 Sub-tools)
   - Sub-tool 1: Pure Gregorian Minimalist Calendar (no lunar/zodiac/diff calc)
   - Sub-tool 2: 高铁放松 (3h gentle rhythm timer + customizable checklist)
   - Sub-tool 3: 周复盘 (4-dimension weekly review + 12-week trend matrix)
   ========================================================================== */

(() => {
  'use strict';

  const STORAGE_EVENTS_KEY = 'aiweb_cal_events_v1';
  const STORAGE_WEEKSTART_KEY = 'aiweb_cal_weekstart';
  const STORAGE_INVEST_NODES_KEY = 'aiweb_cal_invest_nodes_v1';
  const STORAGE_PALETTE_KEY = 'aiweb_palette_v2';
  const STORAGE_RAIL_CHECKLIST = 'aiweb_rail_checklist_v1';
  const STORAGE_RAIL_TIMER = 'aiweb_rail_timer_v1';
  const STORAGE_LOCAL_REVIEWS = 'aiweb_local_reviews_v1';

  const TAG_LABELS = { work: '工作', market: '投资', life: '生活', important: '重要' };
  const WEEKDAY_NAMES_CN = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];

  const INVEST_MILESTONES = {
    '05-04': {
      title: '年报 + 一季报后体检窗口',
      desc: 'A股年报与一季报已披露完毕，适合集中核验核心持仓质量与信号雷达。',
      items: [
        '核验长期关注宽基与红利 ETF 的股息率、ROE 与估值分位',
        '排查重仓标的财务底线：经营现金流、负债率、商誉占比',
        '对照「信号雷达」查看是否出现低位企稳机会或高拥挤风险',
      ],
      ctaLabel: '打开信号雷达',
      ctaTab: 'markets',
    },
    '09-04': {
      title: '中报后体检窗口',
      desc: '上半年业绩披露收官，重点检验盈利兑现度与行业景气度变化。',
      items: [
        '对比中期关注行业 ETF 的盈利增速与周线乖离率',
        '检查高分红标的是否出现现金流下滑或一次性派息风险',
        '核查跨境 ETF 溢价率是否过高',
      ],
      ctaLabel: '打开信号雷达',
      ctaTab: 'markets',
    },
    '11-04': {
      title: '三季报后体检窗口',
      desc: '全年业绩轮廓基本清晰，适合评估年末防守与仓位纪律。',
      items: [
        '复盘全年累计收益与最大回撤，警惕年底情绪过热板块',
        '观察宽基资金脉冲是否出现持续净申购/净赎回拐点',
        '提前记录年末资产再平衡需要补充或减持的大类',
      ],
      ctaLabel: '打开信号雷达',
      ctaTab: 'markets',
    },
    '12-25': {
      title: '年末资产再平衡窗口',
      desc: '年度资产拉平复盘节点，按目标配比把偏离过大的资产大类温和拉回中枢。',
      items: [
        '前往「记录 → 资产表」更新各账户年底真实余额',
        '核对五大非负债资产当前占比 vs 目标占比偏离度',
        '制定新一年消费预算、现金安全垫与定投观察计划',
      ],
      ctaLabel: '打开资产再平衡',
      ctaTab: 'vault',
    },
  };

  const DEFAULT_RAIL_CHECKLIST = [
    { id: 'rc1', text: '身份证 / 护照 / 充电线', done: false },
    { id: 'rc2', text: '耳机（降噪）与充电宝', done: false },
    { id: 'rc3', text: '纸质书或离线阅读材料', done: false },
    { id: 'rc4', text: '水杯 / 眼罩 / 颈枕', done: false },
    { id: 'rc5', text: '出发前确认静音勿扰模式', done: false },
  ];

  const REVIEW_DIMS = [
    { key: 'health_status', label: '健康' },
    { key: 'wealth_status', label: '财富' },
    { key: 'growth_status', label: '发展&AI' },
    { key: 'relation_status', label: '亲密关系' },
  ];

  const REVIEW_STATUSES = [
    { key: 'good', label: '良好' },
    { key: 'steady', label: '持平' },
    { key: 'adjust', label: '需调整' },
  ];

  function formatDateKey(date) {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  }

  function parseDateKey(key) {
    const [y, m, d] = key.split('-').map(Number);
    return new Date(y, m - 1, d);
  }

  function getTodayDate() {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate());
  }

  function getIsoWeekKey(date) {
    const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
    const dayNum = d.getUTCDay() || 7;
    d.setUTCDate(d.getUTCDate() + 4 - dayNum);
    const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
    const weekNo = Math.ceil(((d - yearStart) / 86400000 + 1) / 7);
    return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
  }

  function shiftWeekKey(weekKey, deltaWeeks) {
    const m = /^(\d{4})-W(\d{2})$/.exec(weekKey);
    if (!m) return getIsoWeekKey(getTodayDate());
    const year = Number(m[1]);
    const wk = Number(m[2]);
    const jan4 = new Date(Date.UTC(year, 0, 4));
    const dow = jan4.getUTCDay() || 7;
    const monday = new Date(jan4.getTime() + ((wk - 1) * 7 - (dow - 1) + deltaWeeks * 7) * 86400000);
    return getIsoWeekKey(new Date(monday.getUTCFullYear(), monday.getUTCMonth(), monday.getUTCDate()));
  }

  const escapeHtml = (str) => window.AiCore?.escapeHtml ? window.AiCore.escapeHtml(str) : String(str ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  const today = getTodayDate();

  function loadJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (_) {
      return fallback;
    }
  }

  function saveJson(key, val) {
    try {
      localStorage.setItem(key, JSON.stringify(val));
    } catch (_) {}
  }

  const calState = {
    viewYear: today.getFullYear(),
    viewMonth: today.getMonth(),
    selectedKey: formatDateKey(today),
    weekStartsMonday: localStorage.getItem(STORAGE_WEEKSTART_KEY) !== 'sun',
    showInvestNodes: localStorage.getItem(STORAGE_INVEST_NODES_KEY) !== '0',
    events: loadJson(STORAGE_EVENTS_KEY, {}),
    activeTab: 'calendar',
    activeTool: window.AiCore.getSectionView('tools', ['calendar', 'rail', 'review']),
  };

  const railState = {
    checklist: (() => {
      const saved = loadJson(STORAGE_RAIL_CHECKLIST, null);
      return Array.isArray(saved) && saved.length > 0 ? saved : DEFAULT_RAIL_CHECKLIST.map((x) => ({ ...x }));
    })(),
    phases: (() => {
      const saved = loadJson(STORAGE_RAIL_TIMER, null);
      if (saved && Array.isArray(saved.minutes) && saved.minutes.length === 3) {
        return [
          { name: '清醒放空', minutes: Math.max(5, Number(saved.minutes[0]) || 30) },
          { name: '阅读', minutes: Math.max(5, Number(saved.minutes[1]) || 90) },
          { name: '单线程思考', minutes: Math.max(5, Number(saved.minutes[2]) || 60) },
        ];
      }
      return [
        { name: '清醒放空', minutes: 30 },
        { name: '阅读', minutes: 90 },
        { name: '单线程思考', minutes: 60 },
      ];
    })(),
    activeIdx: 0,
    remainingSec: 30 * 60,
    running: false,
    tickId: null,
  };

  const reviewState = {
    weekKey: getIsoWeekKey(today),
    reviews: loadJson(STORAGE_LOCAL_REVIEWS, []),
    draft: {
      health_status: 'steady',
      wealth_status: 'steady',
      growth_status: 'steady',
      relation_status: 'steady',
      summary: '',
      next_focus: '',
    },
  };

  const $ = (id) => document.getElementById(id);

  const els = {
    globalClock: $('global-clock'),
    tabCalendar: $('tab-calendar'),
    tabMarkets: $('tab-markets'),
    tabFeeds: $('tab-feeds'),
    tabVault: $('tab-vault'),
    viewCalendar: $('view-calendar'),
    viewMarkets: $('view-markets'),
    viewFeeds: $('view-feeds'),
    viewVault: $('view-vault'),
    toolPanelCalendar: $('tool-panel-calendar'),
    toolPanelRail: $('tool-panel-rail'),
    toolPanelReview: $('tool-panel-review'),
    yearSelect: $('cal-year-select'),
    monthSelect: $('cal-month-select'),
    prevYear: $('cal-prev-year'),
    prevMonth: $('cal-prev-month'),
    nextMonth: $('cal-next-month'),
    nextYear: $('cal-next-year'),
    todayBtn: $('cal-today-btn'),
    investToggle: $('cal-invest-toggle'),
    investCard: $('cal-invest-card'),
    investTitle: $('cal-invest-title'),
    investDesc: $('cal-invest-desc'),
    investList: $('cal-invest-list'),
    investJump: $('cal-invest-jump'),
    weekstartBtn: $('cal-weekstart-btn'),
    weekdays: $('cal-weekdays'),
    grid: $('cal-grid'),
    detailDay: $('cal-detail-day'),
    detailFull: $('cal-detail-full'),
    detailOffset: $('cal-detail-offset'),
    eventsSubtitle: $('cal-events-subtitle'),
    eventsCount: $('cal-events-count'),
    eventForm: $('cal-event-form'),
    eventTitle: $('cal-event-title'),
    eventTime: $('cal-event-time'),
    eventTag: $('cal-event-tag'),
    eventList: $('cal-event-list'),
    upcomingSection: $('cal-upcoming-section'),
    upcomingList: $('cal-upcoming-list'),
    // Rail
    railPhasesRow: $('rail-phases-row'),
    railPhaseNow: $('rail-phase-now'),
    railClockDisplay: $('rail-clock-display'),
    railProgressFill: $('rail-progress-fill'),
    railTotalHint: $('rail-total-hint'),
    railBtnToggle: $('rail-btn-toggle'),
    railBtnNext: $('rail-btn-next'),
    railBtnReset: $('rail-btn-reset'),
    railConfigForm: $('rail-config-form'),
    railMin0: $('rail-min-0'),
    railMin1: $('rail-min-1'),
    railMin2: $('rail-min-2'),
    railJumpNotes: $('rail-jump-notes'),
    railCheckForm: $('rail-check-form'),
    railCheckInput: $('rail-check-input'),
    railCheckList: $('rail-check-list'),
    railCheckProgress: $('rail-check-progress'),
    railCheckReset: $('rail-check-reset'),
    // Review
    reviewSyncHint: $('review-sync-hint'),
    reviewPrevWeek: $('review-prev-week'),
    reviewNextWeek: $('review-next-week'),
    reviewWeekLabel: $('review-week-label'),
    reviewForm: $('review-form'),
    reviewDimsGrid: $('review-dims-grid'),
    reviewSummary: $('review-summary'),
    reviewNextFocus: $('review-next-focus'),
    reviewSavedTip: $('review-saved-tip'),
    reviewTrendTable: $('review-trend-table'),
  };

  // =========================================================================
  // Top-level Navigation, Theme, Palette & Clock
  // =========================================================================

  function switchTab(tab, updateHash = true) {
    const normalized = tab === 'tools' ? 'calendar' : tab;
    const target = normalized === 'markets' || normalized === 'feeds' || normalized === 'vault' ? normalized : 'calendar';
    calState.activeTab = target;

    els.tabCalendar.classList.toggle('active', target === 'calendar');
    els.tabCalendar.setAttribute('aria-selected', String(target === 'calendar'));
    els.tabMarkets.classList.toggle('active', target === 'markets');
    els.tabMarkets.setAttribute('aria-selected', String(target === 'markets'));
    if (els.tabFeeds) {
      els.tabFeeds.classList.toggle('active', target === 'feeds');
      els.tabFeeds.setAttribute('aria-selected', String(target === 'feeds'));
    }
    if (els.tabVault) {
      els.tabVault.classList.toggle('active', target === 'vault');
      els.tabVault.setAttribute('aria-selected', String(target === 'vault'));
    }

    els.viewCalendar.hidden = target !== 'calendar';
    els.viewMarkets.hidden = target !== 'markets';
    if (els.viewFeeds) els.viewFeeds.hidden = target !== 'feeds';
    if (els.viewVault) els.viewVault.hidden = target !== 'vault';

    if (updateHash && window.location.hash !== `#${target}`) {
      history.replaceState(null, '', `#${target}`);
    }

    if (window.MarketApp) {
      if (target === 'markets') window.MarketApp.activate();
      else window.MarketApp.deactivate();
    }
    if (target === 'markets' && window.SignalRadarApp?.onMarketsActivated) {
      window.SignalRadarApp.onMarketsActivated();
    }
    if (target === 'feeds' && window.FeedsApp?.activate) {
      window.FeedsApp.activate();
    }
    if (target === 'vault' && window.VaultApp?.activate) {
      window.VaultApp.activate();
    }
    if (target === 'calendar') {
      window.AiCore?.refreshCockpit?.();
    }
  }

  function switchTool(toolKey, remember = true) {
    const target = toolKey === 'rail' || toolKey === 'review' ? toolKey : 'calendar';
    calState.activeTool = target;
    if (remember) window.AiCore.rememberSectionView('tools', target);
    document.querySelectorAll('.tools-subtabs .tool-subtab').forEach((btn) => {
      const act = btn.dataset.tool === target;
      btn.classList.toggle('active', act);
      btn.setAttribute('aria-selected', String(act));
    });
    if (els.toolPanelCalendar) els.toolPanelCalendar.hidden = target !== 'calendar';
    if (els.toolPanelRail) els.toolPanelRail.hidden = target !== 'rail';
    if (els.toolPanelReview) els.toolPanelReview.hidden = target !== 'review';
    if (target === 'review') renderReviewView();
    if (target === 'rail') renderRailView();
  }

  function applyTheme(theme, persist = true) {
    const valid = theme === 'light' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', valid);
    if (persist) localStorage.setItem('mkt_theme', valid);
    window.PwaHelper?.syncThemeColorMeta?.();
    if (window.MarketApp && calState.activeTab === 'markets') window.MarketApp.redraw();
  }

  function applyPalette(palette, persist = true) {
    const valid = /^(titanium|champagne|dusk|celadon|mono)$/.test(palette) ? palette : 'titanium';
    document.documentElement.setAttribute('data-palette', valid);
    if (persist) localStorage.setItem(STORAGE_PALETTE_KEY, valid);
    window.PwaHelper?.syncThemeColorMeta?.();
    if (window.MarketApp && calState.activeTab === 'markets') window.MarketApp.redraw();
  }

  function updateGlobalClock() {
    if (!els.globalClock) return;
    const now = new Date();
    const str = new Intl.DateTimeFormat('zh-CN', {
      timeZone: 'Asia/Shanghai',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).format(now);
    els.globalClock.textContent = str.replace(/\//g, '-');
  }

  // =========================================================================
  // Pure Gregorian Minimalist Calendar
  // =========================================================================

  function populateSelects() {
    const curYear = today.getFullYear();
    let yHtml = '';
    for (let y = 1950; y <= Math.max(2060, curYear + 30); y++) {
      yHtml += `<option value="${y}">${y}年</option>`;
    }
    els.yearSelect.innerHTML = yHtml;

    let mHtml = '';
    for (let m = 0; m < 12; m++) {
      mHtml += `<option value="${m}">${m + 1}月</option>`;
    }
    els.monthSelect.innerHTML = mHtml;
  }

  function renderWeekdays() {
    const labels = calState.weekStartsMonday
      ? ['一', '二', '三', '四', '五', '六', '日']
      : ['日', '一', '二', '三', '四', '五', '六'];
    els.weekdays.innerHTML = labels
      .map((l) => `<div class="cal-weekday ${l === '六' || l === '日' ? 'is-weekend' : ''}">${l}</div>`)
      .join('');
    els.weekstartBtn.textContent = calState.weekStartsMonday ? '周一起始' : '周日起始';
  }

  function renderMonthGrid() {
    els.yearSelect.value = String(calState.viewYear);
    els.monthSelect.value = String(calState.viewMonth);

    const firstDay = new Date(calState.viewYear, calState.viewMonth, 1);
    const startDow = firstDay.getDay();
    const offset = calState.weekStartsMonday ? (startDow === 0 ? 6 : startDow - 1) : startDow;

    const gridStart = new Date(calState.viewYear, calState.viewMonth, 1 - offset);
    const todayKey = formatDateKey(today);

    const cellsHtml = [];
    for (let i = 0; i < 42; i++) {
      const d = new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + i);
      const key = formatDateKey(d);
      const mmdd = key.slice(5);
      const isOutside = d.getMonth() !== calState.viewMonth;
      const isToday = key === todayKey;
      const isSelected = key === calState.selectedKey;
      const isWeekend = d.getDay() === 0 || d.getDay() === 6;
      const dayEvents = calState.events[key] || [];
      const milestone = calState.showInvestNodes ? INVEST_MILESTONES[mmdd] : null;
      const dotsHtml = [
        ...(milestone ? [`<span class="event-dot-pip pip-invest" title="${escapeHtml(milestone.title)}"></span>`] : []),
        ...dayEvents.slice(0, 4).map((ev) => `<span class="event-dot-pip pip-${escapeHtml(ev.tag || 'work')}"></span>`),
      ].join('');

      const classes = [
        'cal-cell',
        'cal-cell-minimal',
        isOutside ? 'is-outside' : '',
        isWeekend ? 'is-weekend' : '',
        isToday ? 'is-today' : '',
        isSelected ? 'is-selected' : '',
      ].filter(Boolean).join(' ');

      cellsHtml.push(`
        <button class="${classes}" type="button" data-date="${key}" role="gridcell" aria-selected="${isSelected}">
          <span class="cal-solar tabular">${d.getDate()}</span>
          <div class="cal-cell-dots">${dotsHtml}</div>
        </button>
      `);
    }
    els.grid.innerHTML = cellsHtml.join('');
  }

  function renderSelectedDayPanel() {
    const d = parseDateKey(calState.selectedKey);
    const key = calState.selectedKey;
    const mmdd = key.slice(5);

    els.detailDay.textContent = String(d.getDate()).padStart(2, '0');
    els.detailFull.textContent = `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日 ${WEEKDAY_NAMES_CN[d.getDay()]}`;

    const diffDays = Math.round((d - today) / 86400000);
    if (els.detailOffset) {
      els.detailOffset.textContent = diffDays === 0 ? '今天' : diffDays > 0 ? `${diffDays} 天后` : `${Math.abs(diffDays)} 天前`;
    }

    if (els.investCard) {
      const ms = calState.showInvestNodes ? INVEST_MILESTONES[mmdd] : null;
      if (ms) {
        els.investCard.hidden = false;
        els.investTitle.textContent = ms.title;
        els.investDesc.textContent = ms.desc;
        els.investList.innerHTML = ms.items.map((it) => `<li>${escapeHtml(it)}</li>`).join('');
        els.investJump.textContent = ms.ctaLabel;
        els.investJump.dataset.jumpTab = ms.ctaTab;
      } else {
        els.investCard.hidden = true;
      }
    }

    renderDayEvents();
  }

  function renderDayEvents() {
    const key = calState.selectedKey;
    const list = calState.events[key] || [];
    els.eventsSubtitle.textContent = `${key} 的安排`;
    els.eventsCount.textContent = String(list.length);

    if (list.length === 0) {
      els.eventList.innerHTML = window.AiCore?.emptyStateHtml
        ? window.AiCore.emptyStateHtml('当天暂无日程，可在上方快速添加', { tag: 'li', className: 'event-empty calm-empty' })
        : '<li class="event-empty">当天暂无日程，可在上方快速添加</li>';
    } else {
      const sorted = [...list].sort((a, b) => (a.time || '99:99').localeCompare(b.time || '99:99'));
      els.eventList.innerHTML = sorted
        .map((ev) => `
          <li class="event-item ${ev.done ? 'done' : ''}" data-id="${escapeHtml(ev.id)}">
            <div class="event-left">
              <input class="event-check" type="checkbox" ${ev.done ? 'checked' : ''} aria-label="标记完成" />
              <span class="event-tag-pill tag-${escapeHtml(ev.tag || 'work')}">${TAG_LABELS[ev.tag] || '日程'}</span>
              ${ev.time ? `<span class="event-time">${escapeHtml(ev.time)}</span>` : ''}
              <span class="event-title" title="${escapeHtml(ev.title)}">${escapeHtml(ev.title)}</span>
            </div>
            <button class="event-del" type="button" title="删除日程" aria-label="删除日程">×</button>
          </li>
        `)
        .join('');
    }

    const todayKey = formatDateKey(today);
    const upcoming = [];
    Object.entries(calState.events).forEach(([dKey, evs]) => {
      if (dKey >= todayKey) {
        evs.forEach((ev) => {
          if (!ev.done) upcoming.push({ dateKey: dKey, ...ev });
        });
      }
    });
    upcoming.sort((a, b) => a.dateKey.localeCompare(b.dateKey) || (a.time || '').localeCompare(b.time || ''));

    if (upcoming.length > 0) {
      els.upcomingSection.hidden = false;
      els.upcomingList.innerHTML = upcoming
        .slice(0, 5)
        .map((u) => `
          <div class="upcoming-row" data-jump="${escapeHtml(u.dateKey)}">
            <span>${escapeHtml(u.title)}</span>
            <span class="tabular" style="color:var(--text-muted)">${escapeHtml(u.dateKey.slice(5))}</span>
          </div>
        `)
        .join('');
    } else {
      els.upcomingList.innerHTML = '';
      els.upcomingSection.hidden = true;
    }
  }

  function selectDate(dateObj) {
    calState.selectedKey = formatDateKey(dateObj);
    calState.viewYear = dateObj.getFullYear();
    calState.viewMonth = dateObj.getMonth();
    renderMonthGrid();
    renderSelectedDayPanel();
  }

  function shiftMonth(delta) {
    const next = new Date(calState.viewYear, calState.viewMonth + delta, 1);
    calState.viewYear = next.getFullYear();
    calState.viewMonth = next.getMonth();
    renderMonthGrid();
  }

  // =========================================================================
  // High-Speed Rail 3-Hour Relaxation Mode (高铁放松)
  // =========================================================================

  function fmtMmSs(totalSec) {
    const s = Math.max(0, Math.floor(totalSec));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
  }

  function renderRailTimer() {
    const cur = railState.phases[railState.activeIdx] || railState.phases[0];
    const totalSec = cur.minutes * 60;
    const elapsed = Math.max(0, totalSec - railState.remainingSec);
    const pct = totalSec > 0 ? Math.min(100, (elapsed / totalSec) * 100) : 0;
    const totalMin = railState.phases.reduce((a, p) => a + p.minutes, 0);

    if (els.railPhaseNow) els.railPhaseNow.textContent = cur.name;
    if (els.railClockDisplay) els.railClockDisplay.textContent = fmtMmSs(railState.remainingSec);
    if (els.railProgressFill) els.railProgressFill.style.width = `${pct.toFixed(1)}%`;
    if (els.railTotalHint) els.railTotalHint.textContent = `总计 ${totalMin} 分钟 · 点击下方分段可切换`;
    if (els.railBtnToggle) els.railBtnToggle.textContent = railState.running ? '暂停' : '开始';
    if (els.railPhasesRow) {
      els.railPhasesRow.innerHTML = railState.phases
        .map((p, idx) => `
          <button type="button" class="rail-phase-btn ${idx === railState.activeIdx ? 'active' : ''}" data-rail-idx="${idx}">
            <strong>${escapeHtml(p.name)}</strong>
            <span class="tabular">${p.minutes} 分钟</span>
          </button>
        `)
        .join('');
    }
    if (els.railMin0) els.railMin0.value = String(railState.phases[0].minutes);
    if (els.railMin1) els.railMin1.value = String(railState.phases[1].minutes);
    if (els.railMin2) els.railMin2.value = String(railState.phases[2].minutes);
  }

  function stopRailTick() {
    if (railState.tickId) {
      clearInterval(railState.tickId);
      railState.tickId = null;
    }
    railState.running = false;
  }

  function toggleRailTimer() {
    if (railState.running) {
      stopRailTick();
      renderRailTimer();
      return;
    }
    railState.running = true;
    railState.tickId = setInterval(() => {
      if (railState.remainingSec > 0) {
        railState.remainingSec -= 1;
      } else if (railState.activeIdx < railState.phases.length - 1) {
        railState.activeIdx += 1;
        railState.remainingSec = railState.phases[railState.activeIdx].minutes * 60;
        window.AiCore?.showGlobalToast?.(`已进入：${railState.phases[railState.activeIdx].name}`);
      } else {
        stopRailTick();
        window.AiCore?.showGlobalToast?.('本趟高铁放松节奏已完成，祝旅途顺利');
      }
      renderRailTimer();
    }, 1000);
    renderRailTimer();
  }

  function renderRailChecklist() {
    const doneCount = railState.checklist.filter((c) => c.done).length;
    if (els.railCheckProgress) {
      els.railCheckProgress.textContent = `已完成 ${doneCount} / ${railState.checklist.length} · 断网可用`;
    }
    if (els.railCheckList) {
      if (railState.checklist.length === 0) {
        els.railCheckList.innerHTML = window.AiCore?.emptyStateHtml
          ? window.AiCore.emptyStateHtml('清单为空，可在上方添加通勤物品', { tag: 'li', className: 'event-empty calm-empty' })
          : '<li class="event-empty">清单为空，可在上方添加通勤物品</li>';
      } else {
        els.railCheckList.innerHTML = railState.checklist
          .map((c) => `
            <li class="rail-check-item ${c.done ? 'done' : ''}" data-rc-id="${escapeHtml(c.id)}">
              <label>
                <input type="checkbox" ${c.done ? 'checked' : ''} data-rc-toggle="${escapeHtml(c.id)}" />
                <span>${escapeHtml(c.text)}</span>
              </label>
              <button type="button" class="event-del" data-rc-del="${escapeHtml(c.id)}" aria-label="删除项">×</button>
            </li>
          `)
          .join('');
      }
    }
  }

  function renderRailView() {
    renderRailTimer();
    renderRailChecklist();
  }

  // =========================================================================
  // Weekly 4-Dimension Life Review (周复盘)
  // =========================================================================

  function loadDraftForWeek(weekKey) {
    const hit = reviewState.reviews.find((r) => r.week_key === weekKey);
    reviewState.draft = hit
      ? {
          health_status: hit.health_status || 'steady',
          wealth_status: hit.wealth_status || 'steady',
          growth_status: hit.growth_status || 'steady',
          relation_status: hit.relation_status || 'steady',
          summary: hit.summary || '',
          next_focus: hit.next_focus || '',
        }
      : {
          health_status: 'steady',
          wealth_status: 'steady',
          growth_status: 'steady',
          relation_status: 'steady',
          summary: '',
          next_focus: '',
        };
  }

  function renderReviewView() {
    const unlocked = window.AiCore?.isCloudUnlocked?.() || false;
    if (els.reviewSyncHint) {
      els.reviewSyncHint.textContent = unlocked
        ? '已解锁云端同步 · 保存后写入 Cloudflare D1（支持弱网离线队列）'
        : '本机保存模式 · 解锁「记录」口令后自动同步 D1 并纳入导出';
    }
    if (els.reviewWeekLabel) els.reviewWeekLabel.textContent = reviewState.weekKey;
    if (els.reviewDimsGrid) {
      els.reviewDimsGrid.innerHTML = REVIEW_DIMS.map((dim) => `
        <div class="review-dim-row">
          <span class="review-dim-label">${dim.label}</span>
          <div class="review-status-group" role="radiogroup" aria-label="${dim.label}状态">
            ${REVIEW_STATUSES.map((st) => `
              <button type="button" class="rv-st-btn st-${st.key} ${reviewState.draft[dim.key] === st.key ? 'active' : ''}" data-rv-dim="${dim.key}" data-rv-val="${st.key}">${st.label}</button>
            `).join('')}
          </div>
        </div>
      `).join('');
    }
    if (els.reviewSummary) els.reviewSummary.value = reviewState.draft.summary || '';
    if (els.reviewNextFocus) els.reviewNextFocus.value = reviewState.draft.next_focus || '';

    // 12-week trend matrix
    if (els.reviewTrendTable) {
      const map = new Map(reviewState.reviews.map((r) => [r.week_key, r]));
      const weeks = [];
      const baseWeek = getIsoWeekKey(today);
      for (let i = 11; i >= 0; i--) weeks.push(shiftWeekKey(baseWeek, -i));
      const rowsHtml = REVIEW_DIMS.map((dim) => {
        const cells = weeks.map((wk) => {
          const rec = map.get(wk);
          const st = rec ? rec[dim.key] : 'empty';
          const title = rec ? `${wk} ${dim.label}：${REVIEW_STATUSES.find((x) => x.key === st)?.label || '持平'}` : `${wk} 未记录`;
          return `<button type="button" class="rv-cell st-${escapeHtml(st)} ${wk === reviewState.weekKey ? 'is-cur' : ''}" data-rv-jump="${wk}" title="${escapeHtml(title)}"></button>`;
        }).join('');
        return `<div class="rv-trend-row"><span class="rv-trend-lbl">${dim.label}</span><div class="rv-trend-cells">${cells}</div></div>`;
      }).join('');
      const wkLabels = `<div class="rv-trend-row rv-trend-weeks"><span></span><div class="rv-trend-cells">${weeks.map((wk) => `<span>${wk.slice(5)}</span>`).join('')}</div></div>`;
      els.reviewTrendTable.innerHTML = rowsHtml + wkLabels;
    }
  }

  async function saveWeeklyReview(e) {
    e.preventDefault();
    reviewState.draft.summary = (els.reviewSummary?.value || '').trim().slice(0, 240);
    reviewState.draft.next_focus = (els.reviewNextFocus?.value || '').trim().slice(0, 140);
    const payload = {
      week_key: reviewState.weekKey,
      ...reviewState.draft,
      updated_at: new Date().toISOString(),
    };
    const idx = reviewState.reviews.findIndex((r) => r.week_key === payload.week_key);
    if (idx >= 0) reviewState.reviews[idx] = payload;
    else reviewState.reviews.unshift(payload);
    reviewState.reviews.sort((a, b) => b.week_key.localeCompare(a.week_key));
    saveJson(STORAGE_LOCAL_REVIEWS, reviewState.reviews);

    if (window.AiCore?.isCloudUnlocked?.()) {
      const res = await window.AiCore.requestOrQueue(
        `/api/weekly-reviews/${encodeURIComponent(payload.week_key)}`,
        { method: 'PUT', body: payload },
        { label: `周复盘 ${payload.week_key}`, dedupeKey: `rv_${payload.week_key}` }
      ).catch((err) => {
        window.AiCore?.showGlobalToast?.(err.message || '保存失败', true);
        return null;
      });
      if (els.reviewSavedTip) {
        els.reviewSavedTip.textContent = res?.queued ? '已暂存待同步队列' : '已保存至云端 D1';
      }
    } else if (els.reviewSavedTip) {
      els.reviewSavedTip.textContent = '已保存至本机浏览器';
    }
    renderReviewView();
    window.AiCore?.showGlobalToast?.(`已保存 ${payload.week_key} 周复盘`);
  }

  // =========================================================================
  // Event Bindings
  // =========================================================================

  function bindMenuSwipe(menu, selector) {
    if (!menu) return;
    let start = null;
    menu.addEventListener('touchstart', (event) => {
      start = null;
      if (event.touches.length !== 1 || !matchMedia('(max-width: 768px)').matches || window.AiCore?.modalStack?.hasOpen()) return;
      const { identifier, clientX, clientY } = event.touches[0];
      // Leave the edges to the browser/OS back gesture.
      if (clientX < 20 || clientX > window.innerWidth - 20) return;
      start = { identifier, x: clientX, y: clientY };
    }, { passive: true });
    menu.addEventListener('touchcancel', () => { start = null; }, { passive: true });
    menu.addEventListener('touchend', (event) => {
      const initial = start;
      start = null;
      if (!initial || event.touches.length || window.AiCore?.modalStack?.hasOpen()) return;
      const touch = Array.from(event.changedTouches).find((item) => item.identifier === initial.identifier);
      if (!touch) return;
      const dx = touch.clientX - initial.x;
      const dy = touch.clientY - initial.y;
      if (Math.abs(dx) < 44 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
      // Avoid the compatibility click toggling the tab under the original touch.
      if (event.cancelable) event.preventDefault();
      const tabs = Array.from(menu.querySelectorAll(selector));
      const activeIndex = tabs.findIndex((tab) => tab.getAttribute('aria-selected') === 'true');
      if (activeIndex !== -1) tabs[activeIndex + (dx < 0 ? 1 : -1)]?.click();
    }, { passive: false });
  }

  function bindEvents() {
    bindMenuSwipe(document.querySelector('.primary-tabs'), '.primary-tab');
    bindMenuSwipe(document.querySelector('.markets-mode-tabs'), '[data-mmode]');
    els.tabCalendar.addEventListener('click', () => switchTab('calendar'));
    els.tabMarkets.addEventListener('click', () => switchTab('markets'));
    if (els.tabFeeds) els.tabFeeds.addEventListener('click', () => switchTab('feeds'));
    if (els.tabVault) els.tabVault.addEventListener('click', () => switchTab('vault'));

    document.querySelectorAll('.tools-subtabs .tool-subtab').forEach((btn) => {
      btn.addEventListener('click', () => switchTool(btn.dataset.tool));
    });

    if (window.matchMedia) {
      const mql = window.matchMedia('(prefers-color-scheme: light)');
      const onSysChange = (ev) => {
        if (!localStorage.getItem('mkt_theme')) applyTheme(ev.matches ? 'light' : 'dark', false);
      };
      if (mql.addEventListener) mql.addEventListener('change', onSysChange);
    }

    // Calendar events
    els.prevYear.addEventListener('click', () => shiftMonth(-12));
    els.prevMonth.addEventListener('click', () => shiftMonth(-1));
    els.nextMonth.addEventListener('click', () => shiftMonth(1));
    els.nextYear.addEventListener('click', () => shiftMonth(12));
    els.yearSelect.addEventListener('change', (e) => { calState.viewYear = Number(e.target.value); renderMonthGrid(); });
    els.monthSelect.addEventListener('change', (e) => { calState.viewMonth = Number(e.target.value); renderMonthGrid(); });
    els.todayBtn.addEventListener('click', () => selectDate(getTodayDate()));

    if (els.investToggle) {
      els.investToggle.classList.toggle('active', calState.showInvestNodes);
      els.investToggle.setAttribute('aria-pressed', String(calState.showInvestNodes));
      els.investToggle.addEventListener('click', () => {
        calState.showInvestNodes = !calState.showInvestNodes;
        localStorage.setItem(STORAGE_INVEST_NODES_KEY, calState.showInvestNodes ? '1' : '0');
        els.investToggle.classList.toggle('active', calState.showInvestNodes);
        els.investToggle.setAttribute('aria-pressed', String(calState.showInvestNodes));
        renderMonthGrid();
        renderSelectedDayPanel();
      });
    }
    if (els.investJump) {
      els.investJump.addEventListener('click', () => {
        const dest = els.investJump.dataset.jumpTab || 'markets';
        switchTab(dest);
        if (dest === 'markets') window.SignalRadarApp?.setMode?.('radar');
        else if (dest === 'vault') window.VaultApp?.openSubTab?.('assets');
      });
    }
    els.weekstartBtn.addEventListener('click', () => {
      calState.weekStartsMonday = !calState.weekStartsMonday;
      localStorage.setItem(STORAGE_WEEKSTART_KEY, calState.weekStartsMonday ? 'mon' : 'sun');
      renderWeekdays();
      renderMonthGrid();
    });
    els.grid.addEventListener('click', (e) => {
      const cell = e.target.closest('.cal-cell');
      if (cell) selectDate(parseDateKey(cell.dataset.date));
    });
    window.addEventListener('keydown', (e) => {
      if (calState.activeTab !== 'calendar' || calState.activeTool !== 'calendar') return;
      const tag = document.activeElement && document.activeElement.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const deltaMap = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
      if (deltaMap[e.key] !== undefined) {
        e.preventDefault();
        const cur = parseDateKey(calState.selectedKey);
        cur.setDate(cur.getDate() + deltaMap[e.key]);
        selectDate(cur);
      }
    });
    els.eventForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const title = els.eventTitle.value.trim();
      if (!title) return;
      const key = calState.selectedKey;
      if (!calState.events[key]) calState.events[key] = [];
      calState.events[key].push({
        id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        title,
        time: els.eventTime.value || '',
        tag: els.eventTag.value || 'work',
        done: false,
      });
      saveJson(STORAGE_EVENTS_KEY, calState.events);
      els.eventTitle.value = '';
      els.eventTime.value = '';
      renderMonthGrid();
      renderDayEvents();
    });
    els.eventList.addEventListener('click', (e) => {
      const li = e.target.closest('.event-item');
      if (!li) return;
      const id = li.dataset.id;
      const key = calState.selectedKey;
      const list = calState.events[key] || [];
      if (e.target.classList.contains('event-del')) {
        calState.events[key] = list.filter((ev) => ev.id !== id);
        if (calState.events[key].length === 0) delete calState.events[key];
        saveJson(STORAGE_EVENTS_KEY, calState.events);
        renderMonthGrid();
        renderDayEvents();
      } else if (e.target.classList.contains('event-check')) {
        const item = list.find((ev) => ev.id === id);
        if (item) {
          item.done = e.target.checked;
          saveJson(STORAGE_EVENTS_KEY, calState.events);
          renderDayEvents();
        }
      }
    });
    els.upcomingList.addEventListener('click', (e) => {
      const row = e.target.closest('.upcoming-row');
      if (row) selectDate(parseDateKey(row.dataset.jump));
    });

    // Rail events
    if (els.railPhasesRow) {
      els.railPhasesRow.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-rail-idx]');
        if (!btn) return;
        stopRailTick();
        railState.activeIdx = Number(btn.dataset.railIdx) || 0;
        railState.remainingSec = railState.phases[railState.activeIdx].minutes * 60;
        renderRailTimer();
      });
    }
    if (els.railBtnToggle) els.railBtnToggle.addEventListener('click', toggleRailTimer);
    if (els.railBtnNext) {
      els.railBtnNext.addEventListener('click', () => {
        stopRailTick();
        railState.activeIdx = (railState.activeIdx + 1) % railState.phases.length;
        railState.remainingSec = railState.phases[railState.activeIdx].minutes * 60;
        renderRailTimer();
      });
    }
    if (els.railBtnReset) {
      els.railBtnReset.addEventListener('click', () => {
        stopRailTick();
        railState.activeIdx = 0;
        railState.remainingSec = railState.phases[0].minutes * 60;
        renderRailTimer();
      });
    }
    if (els.railConfigForm) {
      els.railConfigForm.addEventListener('submit', (e) => {
        e.preventDefault();
        stopRailTick();
        const m0 = Math.max(5, Math.min(180, Number(els.railMin0?.value) || 30));
        const m1 = Math.max(5, Math.min(240, Number(els.railMin1?.value) || 90));
        const m2 = Math.max(5, Math.min(180, Number(els.railMin2?.value) || 60));
        railState.phases = [
          { name: '清醒放空', minutes: m0 },
          { name: '阅读', minutes: m1 },
          { name: '单线程思考', minutes: m2 },
        ];
        saveJson(STORAGE_RAIL_TIMER, { minutes: [m0, m1, m2] });
        railState.remainingSec = railState.phases[railState.activeIdx].minutes * 60;
        renderRailTimer();
        window.AiCore?.showGlobalToast?.('已保存高铁分段时长');
      });
    }
    if (els.railJumpNotes) {
      els.railJumpNotes.addEventListener('click', () => {
        switchTab('vault');
        window.VaultApp?.openSubTab?.('notes');
      });
    }
    if (els.railCheckForm) {
      els.railCheckForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const text = (els.railCheckInput?.value || '').trim();
        if (!text) return;
        railState.checklist.push({ id: `rc_${Date.now()}`, text, done: false });
        saveJson(STORAGE_RAIL_CHECKLIST, railState.checklist);
        if (els.railCheckInput) els.railCheckInput.value = '';
        renderRailChecklist();
      });
    }
    if (els.railCheckList) {
      els.railCheckList.addEventListener('change', (e) => {
        const chk = e.target.closest('[data-rc-toggle]');
        if (!chk) return;
        const item = railState.checklist.find((x) => x.id === chk.dataset.rcToggle);
        if (item) {
          item.done = chk.checked;
          saveJson(STORAGE_RAIL_CHECKLIST, railState.checklist);
          renderRailChecklist();
        }
      });
      els.railCheckList.addEventListener('click', (e) => {
        const del = e.target.closest('[data-rc-del]');
        if (!del) return;
        railState.checklist = railState.checklist.filter((x) => x.id !== del.dataset.rcDel);
        saveJson(STORAGE_RAIL_CHECKLIST, railState.checklist);
        renderRailChecklist();
      });
    }
    if (els.railCheckReset) {
      els.railCheckReset.addEventListener('click', () => {
        railState.checklist = railState.checklist.map((x) => ({ ...x, done: false }));
        saveJson(STORAGE_RAIL_CHECKLIST, railState.checklist);
        renderRailChecklist();
      });
    }

    // Weekly Review events
    if (els.reviewPrevWeek) {
      els.reviewPrevWeek.addEventListener('click', () => {
        reviewState.weekKey = shiftWeekKey(reviewState.weekKey, -1);
        loadDraftForWeek(reviewState.weekKey);
        if (els.reviewSavedTip) els.reviewSavedTip.textContent = '';
        renderReviewView();
      });
    }
    if (els.reviewNextWeek) {
      els.reviewNextWeek.addEventListener('click', () => {
        reviewState.weekKey = shiftWeekKey(reviewState.weekKey, 1);
        loadDraftForWeek(reviewState.weekKey);
        if (els.reviewSavedTip) els.reviewSavedTip.textContent = '';
        renderReviewView();
      });
    }
    if (els.reviewDimsGrid) {
      els.reviewDimsGrid.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-rv-dim]');
        if (!btn) return;
        reviewState.draft[btn.dataset.rvDim] = btn.dataset.rvVal;
        renderReviewView();
      });
    }
    if (els.reviewTrendTable) {
      els.reviewTrendTable.addEventListener('click', (e) => {
        const cell = e.target.closest('[data-rv-jump]');
        if (!cell) return;
        reviewState.weekKey = cell.dataset.rvJump;
        loadDraftForWeek(reviewState.weekKey);
        renderReviewView();
      });
    }
    if (els.reviewForm) els.reviewForm.addEventListener('submit', saveWeeklyReview);

    window.addEventListener('aiweb:vault-snapshot-loaded', (ev) => {
      if (Array.isArray(ev?.detail?.weeklyReviews)) {
        reviewState.reviews = ev.detail.weeklyReviews;
        saveJson(STORAGE_LOCAL_REVIEWS, reviewState.reviews);
        loadDraftForWeek(reviewState.weekKey);
        if (calState.activeTool === 'review') renderReviewView();
      }
    });
    window.addEventListener('aiweb:vault-auth-changed', () => {
      if (calState.activeTool === 'review') renderReviewView();
    });

    window.addEventListener('hashchange', () => {
      const h = window.location.hash.replace('#', '');
      if (['markets', 'feeds', 'calendar', 'tools', 'vault'].includes(h)) switchTab(h, false);
    });
  }

  function init() {
    const savedTheme = localStorage.getItem('mkt_theme');
    const sysLight = window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches;
    applyTheme(savedTheme || (sysLight ? 'light' : 'dark'), false);
    applyPalette(localStorage.getItem(STORAGE_PALETTE_KEY) || 'titanium', false);
    populateSelects();
    renderWeekdays();
    renderMonthGrid();
    renderSelectedDayPanel();
    loadDraftForWeek(reviewState.weekKey);
    renderRailView();
    renderReviewView();
    if (calState.activeTool !== 'calendar') switchTool(calState.activeTool, false);
    bindEvents();

    updateGlobalClock();
    setInterval(updateGlobalClock, 1000);

    // Default tab is 信息 (feeds) unless explicitly navigated via hash
    const initialHash = window.location.hash.replace('#', '');
    switchTab(['markets', 'feeds', 'calendar', 'tools', 'vault'].includes(initialHash) ? initialHash : 'feeds', false);
  }

  window.AppShell = {
    switchTab,
    switchTool,
    applyTheme,
    applyPalette,
    getActiveTab: () => calState.activeTab,
    getActiveSubView: () => calState.activeTool,
    getLocalReviews: () => reviewState.reviews,
  };

  window.addEventListener('DOMContentLoaded', init);
})();
