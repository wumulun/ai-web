/* ==========================================================================
   Universal Calendar & App Shell Navigation (Default Tab)
   ========================================================================== */

(() => {
  'use strict';

  const STORAGE_EVENTS_KEY = 'aiweb_cal_events_v1';
  const STORAGE_WEEKSTART_KEY = 'aiweb_cal_weekstart';

  const LUNAR_DAYS = [
    '', '初一', '初二', '初三', '初四', '初五', '初六', '初七', '初八', '初九', '初十',
    '十一', '十二', '十三', '十四', '十五', '十六', '十七', '十八', '十九', '二十',
    '廿一', '廿二', '廿三', '廿四', '廿五', '廿六', '廿七', '廿八', '廿九', '三十',
  ];

  const SOLAR_HOLIDAYS = {
    '01-01': '元旦',
    '02-14': '情人节',
    '03-08': '妇女节',
    '04-01': '愚人节',
    '05-01': '劳动节',
    '05-04': '青年节',
    '06-01': '儿童节',
    '07-01': '建党节',
    '08-01': '建军节',
    '09-10': '教师节',
    '10-01': '国庆节',
    '10-31': '万圣夜',
    '12-24': '平安夜',
    '12-25': '圣诞节',
  };

  const LUNAR_HOLIDAYS = {
    '正月-初一': '春节',
    '正月-十五': '元宵节',
    '二月-初二': '龙抬头',
    '五月-初五': '端午节',
    '七月-初七': '七夕节',
    '七月-十五': '中元节',
    '八月-十五': '中秋节',
    '九月-初九': '重阳节',
    '腊月-初八': '腊八节',
    '腊月-廿三': '小年',
  };

  // 24 Solar Terms approximate algorithm (accurate for 1901–2099)
  const SOLAR_TERMS = [
    '小寒', '大寒', '立春', '雨水', '惊蛰', '春分',
    '清明', '谷雨', '立夏', '小满', '芒种', '夏至',
    '小暑', '大暑', '立秋', '处暑', '白露', '秋分',
    '寒露', '霜降', '立冬', '小雪', '大雪', '冬至',
  ];
  const SOLAR_TERM_INFO = [
    0, 21208, 42467, 63836, 85337, 107014, 128867, 150921,
    173149, 195551, 218072, 240693, 263343, 285989, 308563, 331033,
    353350, 375494, 397447, 419210, 440795, 462224, 483532, 504758,
  ];
  const termCache = {};

  function getSolarTermsForYear(year) {
    if (termCache[year]) return termCache[year];
    const map = {};
    const baseMs = Date.UTC(1900, 0, 6, 2, 5);
    for (let i = 0; i < 24; i++) {
      const ms = 31556925974.7 * (year - 1900) + SOLAR_TERM_INFO[i] * 60000 + baseMs;
      const d = new Date(ms);
      const m = d.getUTCMonth() + 1;
      const day = d.getUTCDate();
      map[`${String(m).padStart(2, '0')}-${String(day).padStart(2, '0')}`] = SOLAR_TERMS[i];
    }
    termCache[year] = map;
    return map;
  }

  // Native Chinese Lunar formatter via Intl
  let lunarFormatter = null;
  try {
    lunarFormatter = new Intl.DateTimeFormat('zh-CN-u-ca-chinese', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
  } catch (_) {
    lunarFormatter = null;
  }

  const lunarCache = {};
  function getLunarInfo(date) {
    const key = formatDateKey(date);
    if (lunarCache[key]) return lunarCache[key];

    const fallback = { yearLabel: '', monthLabel: '', dayLabel: '', short: '', full: '' };
    if (!lunarFormatter) return fallback;

    try {
      const parts = Object.fromEntries(lunarFormatter.formatToParts(date).map((p) => [p.type, p.value]));
      const yearName = parts.yearName || '';
      const monthRaw = parts.month || '';
      const dayNum = parseInt(parts.day, 10);
      const monthLabel = monthRaw === '一月' ? '正月' : monthRaw === '十二月' ? '腊月' : monthRaw;
      const dayLabel = Number.isFinite(dayNum) && LUNAR_DAYS[dayNum] ? LUNAR_DAYS[dayNum] : parts.day || '';

      // Check 除夕 (if tomorrow is 正月初一)
      let festival = LUNAR_HOLIDAYS[`${monthLabel}-${dayLabel}`] || '';
      if (!festival && monthLabel === '腊月' && (dayNum === 29 || dayNum === 30)) {
        const next = new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1);
        const nextParts = Object.fromEntries(lunarFormatter.formatToParts(next).map((p) => [p.type, p.value]));
        const nextMonth = nextParts.month === '一月' ? '正月' : nextParts.month;
        if (nextMonth === '正月' && parseInt(nextParts.day, 10) === 1) {
          festival = '除夕';
        }
      }

      const info = {
        yearLabel: yearName ? `${yearName}年` : '',
        monthLabel,
        dayLabel,
        festival,
        short: dayLabel === '初一' ? monthLabel : dayLabel,
        full: `农历 ${yearName ? yearName + '年 ' : ''}${monthLabel}${dayLabel}`,
      };
      lunarCache[key] = info;
      return info;
    } catch (_) {
      return fallback;
    }
  }

  function getZodiac(month, day) {
    const signs = ['摩羯座', '水瓶座', '双鱼座', '白羊座', '金牛座', '双子座', '巨蟹座', '狮子座', '处女座', '天秤座', '天蝎座', '射手座', '摩羯座'];
    const cutoffs = [20, 19, 21, 20, 21, 22, 23, 23, 23, 24, 23, 22];
    return day < cutoffs[month - 1] ? signs[month - 1] : signs[month];
  }

  function formatDateKey(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function parseDateKey(key) {
    const [y, m, d] = key.split('-').map(Number);
    return new Date(y, m - 1, d);
  }

  function getTodayDate() {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate());
  }

  function getDayOfYear(date) {
    const start = new Date(date.getFullYear(), 0, 1);
    return Math.floor((date - start) / 86400000) + 1;
  }

  function getDaysInYear(year) {
    return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0 ? 366 : 365;
  }

  function getIsoWeek(date) {
    const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
    const dayNum = d.getUTCDay() || 7;
    d.setUTCDate(d.getUTCDate() + 4 - dayNum);
    const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
    return Math.ceil(((d - yearStart) / 86400000 + 1) / 7);
  }

  const TAG_LABELS = {
    work: '工作',
    market: '投资',
    life: '生活',
    important: '重要',
  };

  const WEEKDAY_NAMES_CN = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];

  const STORAGE_INVEST_NODES_KEY = 'aiweb_cal_invest_nodes_v1';

  const INVEST_MILESTONES = {
    '05-04': {
      title: '年报 + 一季报后体检窗口',
      desc: 'A股年报与一季报已全部披露完毕，适合集中核验核心持仓质量与信号雷达。',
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
        '核查跨境 ETF（513100/513500 等）溢价率是否过高',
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

  // State
  const today = getTodayDate();
  const calState = {
    viewYear: today.getFullYear(),
    viewMonth: today.getMonth(), // 0-11
    selectedKey: formatDateKey(today),
    weekStartsMonday: localStorage.getItem(STORAGE_WEEKSTART_KEY) !== 'sun',
    showInvestNodes: localStorage.getItem(STORAGE_INVEST_NODES_KEY) !== '0',
    events: loadEvents(),
    activeTab: 'calendar',
  };

  function loadEvents() {
    try {
      const raw = localStorage.getItem(STORAGE_EVENTS_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch (_) {
      return {};
    }
  }

  function saveEvents() {
    try {
      localStorage.setItem(STORAGE_EVENTS_KEY, JSON.stringify(calState.events));
    } catch (_) {
      // Ignore storage quota errors
    }
  }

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
    btnColorMode: $('btn-color-mode'),
    btnTheme: $('btn-theme'),
    btnPalette: $('btn-palette'),
    palettePopover: $('palette-popover'),
    themeIconSun: $('theme-icon-sun'),
    themeIconMoon: $('theme-icon-moon'),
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
    detailLunar: $('cal-detail-lunar'),
    detailBadges: $('cal-detail-badges'),
    detailOffset: $('cal-detail-offset'),
    detailYearday: $('cal-detail-yearday'),
    detailZodiac: $('cal-detail-zodiac'),
    yearProgressLabel: $('cal-year-progress-label'),
    yearProgressPct: $('cal-year-progress-pct'),
    yearProgressFill: $('cal-year-progress-fill'),
    eventsSubtitle: $('cal-events-subtitle'),
    eventsCount: $('cal-events-count'),
    eventForm: $('cal-event-form'),
    eventTitle: $('cal-event-title'),
    eventTime: $('cal-event-time'),
    eventTag: $('cal-event-tag'),
    eventList: $('cal-event-list'),
    upcomingSection: $('cal-upcoming-section'),
    upcomingList: $('cal-upcoming-list'),
    diffTarget: $('cal-diff-target'),
    diffResult: $('cal-diff-result'),
  };

  // =========================================================================
  // Top-level Navigation, Theme & Live Clock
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
    els.btnColorMode.hidden = target !== 'markets';

    if (updateHash && window.location.hash !== `#${target}`) {
      history.replaceState(null, '', `#${target}`);
    }

    if (window.MarketApp) {
      if (target === 'markets') window.MarketApp.activate();
      else window.MarketApp.deactivate();
    }
    if (target === 'markets' && window.SignalRadarApp && typeof window.SignalRadarApp.onMarketsActivated === 'function') {
      window.SignalRadarApp.onMarketsActivated();
    }
    if (window.FeedsApp && target === 'feeds') {
      window.FeedsApp.activate();
    }
    if (window.VaultApp && target === 'vault') {
      window.VaultApp.activate();
    }
  }

  const STORAGE_PALETTE_KEY = 'aiweb_palette_v2';

  function applyTheme(theme, persist = true) {
    document.documentElement.setAttribute('data-theme', theme);
    els.themeIconSun.style.display = theme === 'dark' ? 'block' : 'none';
    els.themeIconMoon.style.display = theme === 'light' ? 'block' : 'none';
    if (persist) {
      localStorage.setItem('mkt_theme', theme);
    }
    if (window.PwaHelper) {
      window.PwaHelper.syncThemeColorMeta();
    }
    if (window.MarketApp && calState.activeTab === 'markets') {
      window.MarketApp.redraw();
    }
  }

  function applyPalette(palette, persist = true) {
    const valid = /^(titanium|champagne|dusk|celadon|mono)$/.test(palette) ? palette : 'titanium';
    document.documentElement.setAttribute('data-palette', valid);
    if (persist) {
      localStorage.setItem(STORAGE_PALETTE_KEY, valid);
    }
    if (els.palettePopover) {
      els.palettePopover.querySelectorAll('.palette-opt').forEach((btn) => {
        const isAct = btn.dataset.palette === valid;
        btn.classList.toggle('active', isAct);
        btn.setAttribute('aria-checked', String(isAct));
      });
    }
    if (window.PwaHelper) {
      window.PwaHelper.syncThemeColorMeta();
    }
    if (window.MarketApp && calState.activeTab === 'markets') {
      window.MarketApp.redraw();
    }
  }

  function updateGlobalClock() {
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
  // Calendar Rendering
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
      .map((l) => {
        const isWk = l === '六' || l === '日';
        return `<div class="cal-weekday ${isWk ? 'is-weekend' : ''}">周${l}</div>`;
      })
      .join('');
    els.weekstartBtn.textContent = calState.weekStartsMonday ? '周一起始' : '周日起始';
  }

  function renderMonthGrid() {
    els.yearSelect.value = String(calState.viewYear);
    els.monthSelect.value = String(calState.viewMonth);

    const firstDay = new Date(calState.viewYear, calState.viewMonth, 1);
    const startDow = firstDay.getDay(); // 0=Sun..6=Sat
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

      const lunar = getLunarInfo(d);
      const solarHol = SOLAR_HOLIDAYS[mmdd] || '';
      const term = getSolarTermsForYear(d.getFullYear())[mmdd] || '';

      let subText = lunar.short;
      let subCls = '';
      if (lunar.festival) {
        subText = lunar.festival;
        subCls = 'is-festival';
      } else if (solarHol) {
        subText = solarHol;
        subCls = 'is-festival';
      } else if (term) {
        subText = term;
        subCls = 'is-term';
      }

      const dayEvents = calState.events[key] || [];
      const milestone = calState.showInvestNodes ? INVEST_MILESTONES[mmdd] : null;
      const dotsHtml = [
        ...(milestone ? [`<span class="event-dot-pip pip-invest" title="${milestone.title}"></span>`] : []),
        ...dayEvents.slice(0, 4).map((ev) => `<span class="event-dot-pip pip-${ev.tag || 'work'}"></span>`),
      ].join('');

      const classes = [
        'cal-cell',
        isOutside ? 'is-outside' : '',
        isWeekend ? 'is-weekend' : '',
        isToday ? 'is-today' : '',
        isSelected ? 'is-selected' : '',
      ].filter(Boolean).join(' ');

      cellsHtml.push(`
        <button class="${classes}" type="button" data-date="${key}" role="gridcell" aria-selected="${isSelected}">
          <div>
            <div class="cal-cell-top">
              <span class="cal-solar tabular">${d.getDate()}</span>
              ${isToday ? '<span class="cal-today-tag">今</span>' : ''}
            </div>
            <div class="cal-cell-sub ${subCls}">${subText}</div>
          </div>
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
    const lunar = getLunarInfo(d);
    const solarHol = SOLAR_HOLIDAYS[mmdd] || '';
    const term = getSolarTermsForYear(d.getFullYear())[mmdd] || '';

    els.detailDay.textContent = String(d.getDate()).padStart(2, '0');
    els.detailFull.textContent = `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日 ${WEEKDAY_NAMES_CN[d.getDay()]}`;
    els.detailLunar.textContent = lunar.full || '公历日期';

    const badges = [];
    if (lunar.festival) badges.push(`<span class="day-badge">${lunar.festival}</span>`);
    if (solarHol) badges.push(`<span class="day-badge">${solarHol}</span>`);
    if (term) badges.push(`<span class="day-badge term">${term}</span>`);
    els.detailBadges.innerHTML = badges.join('');

    const diffDays = Math.round((d - today) / 86400000);
    if (diffDays === 0) els.detailOffset.textContent = '就是今天';
    else if (diffDays > 0) els.detailOffset.textContent = `${diffDays} 天后`;
    else els.detailOffset.textContent = `${Math.abs(diffDays)} 天前`;

    const doy = getDayOfYear(d);
    const totalDays = getDaysInYear(d.getFullYear());
    const week = getIsoWeek(d);
    els.detailYearday.textContent = `第 ${doy} 天 · W${week}`;
    els.detailZodiac.textContent = getZodiac(d.getMonth() + 1, d.getDate());

    const pct = ((doy / totalDays) * 100).toFixed(1);
    els.yearProgressLabel.textContent = `${d.getFullYear()} 年进度（剩余 ${totalDays - doy} 天）`;
    els.yearProgressPct.textContent = `${pct}%`;
    els.yearProgressFill.style.width = `${pct}%`;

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
    renderDateDiff();
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function renderDayEvents() {
    const key = calState.selectedKey;
    const list = calState.events[key] || [];
    els.eventsSubtitle.textContent = `${key} 的安排`;
    els.eventsCount.textContent = String(list.length);

    if (list.length === 0) {
      els.eventList.innerHTML = '<li class="event-empty">当天暂无日程，可在上方快速添加</li>';
    } else {
      const sorted = [...list].sort((a, b) => (a.time || '99:99').localeCompare(b.time || '99:99'));
      els.eventList.innerHTML = sorted
        .map((ev) => `
          <li class="event-item ${ev.done ? 'done' : ''}" data-id="${ev.id}">
            <div class="event-left">
              <input class="event-check" type="checkbox" ${ev.done ? 'checked' : ''} aria-label="标记完成" />
              <span class="event-tag-pill tag-${ev.tag || 'work'}">${TAG_LABELS[ev.tag] || '日程'}</span>
              ${ev.time ? `<span class="event-time">${escapeHtml(ev.time)}</span>` : ''}
              <span class="event-title" title="${escapeHtml(ev.title)}">${escapeHtml(ev.title)}</span>
            </div>
            <button class="event-del" type="button" title="删除日程" aria-label="删除日程">×</button>
          </li>
        `)
        .join('');
    }

    // Upcoming events across all dates >= today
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
          <div class="upcoming-row" data-jump="${u.dateKey}">
            <span>${escapeHtml(u.title)}</span>
            <span class="tabular" style="color:var(--text-muted)">${u.dateKey.slice(5)}</span>
          </div>
        `)
        .join('');
    } else {
      els.upcomingList.innerHTML = '';
      els.upcomingSection.hidden = true;
    }
  }

  function renderDateDiff() {
    const val = els.diffTarget.value;
    if (!val) {
      els.diffResult.textContent = '选择对比日期即可计算相隔天数与工作日';
      return;
    }
    const base = parseDateKey(calState.selectedKey);
    const target = parseDateKey(val);
    const diff = Math.round((target - base) / 86400000);
    const abs = Math.abs(diff);

    // Count weekdays (Mon–Fri) between base and target
    let workdays = 0;
    const step = diff >= 0 ? 1 : -1;
    for (let i = 1; i <= abs; i++) {
      const cur = new Date(base.getFullYear(), base.getMonth(), base.getDate() + i * step);
      const dow = cur.getDay();
      if (dow !== 0 && dow !== 6) workdays++;
    }

    const weeks = Math.floor(abs / 7);
    const remDays = abs % 7;
    const direction = diff === 0 ? '同一天' : diff > 0 ? '之后' : '之前';

    if (diff === 0) {
      els.diffResult.innerHTML = `<strong>${val}</strong> 与选中日期为同一天（相差 0 天）`;
    } else {
      els.diffResult.innerHTML =
        `距 <strong>${calState.selectedKey}</strong> ${direction} <strong>${abs} 天</strong>` +
        `（约 ${weeks} 周 ${remDays} 天，含 <strong>${workdays}</strong> 个工作日）`;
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
  // Event Bindings
  // =========================================================================

  function bindEvents() {
    els.tabCalendar.addEventListener('click', () => switchTab('calendar'));
    els.tabMarkets.addEventListener('click', () => switchTab('markets'));
    if (els.tabFeeds) {
      els.tabFeeds.addEventListener('click', () => switchTab('feeds'));
    }
    if (els.tabVault) {
      els.tabVault.addEventListener('click', () => switchTab('vault'));
    }

    els.btnTheme.addEventListener('click', () => {
      const cur = document.documentElement.getAttribute('data-theme');
      applyTheme(cur === 'dark' ? 'light' : 'dark', true);
    });

    if (els.btnPalette && els.palettePopover) {
      els.btnPalette.addEventListener('click', (e) => {
        e.stopPropagation();
        const willOpen = els.palettePopover.hidden;
        els.palettePopover.hidden = !willOpen;
        els.btnPalette.setAttribute('aria-expanded', String(willOpen));
      });

      els.palettePopover.addEventListener('click', (e) => {
        const opt = e.target.closest('.palette-opt');
        if (!opt) return;
        applyPalette(opt.dataset.palette, true);
        els.palettePopover.hidden = true;
        els.btnPalette.setAttribute('aria-expanded', 'false');
      });

      document.addEventListener('click', (e) => {
        if (!els.palettePopover.hidden && !e.target.closest('#palette-picker')) {
          els.palettePopover.hidden = true;
          els.btnPalette.setAttribute('aria-expanded', 'false');
        }
      });
    }

    // Follow OS light/dark changes automatically if user has not manually locked theme
    if (window.matchMedia) {
      const mql = window.matchMedia('(prefers-color-scheme: light)');
      const onSysChange = (ev) => {
        if (!localStorage.getItem('mkt_theme')) {
          applyTheme(ev.matches ? 'light' : 'dark', false);
        }
      };
      if (mql.addEventListener) mql.addEventListener('change', onSysChange);
    }

    els.prevYear.addEventListener('click', () => shiftMonth(-12));
    els.prevMonth.addEventListener('click', () => shiftMonth(-1));
    els.nextMonth.addEventListener('click', () => shiftMonth(1));
    els.nextYear.addEventListener('click', () => shiftMonth(12));

    els.yearSelect.addEventListener('change', (e) => {
      calState.viewYear = Number(e.target.value);
      renderMonthGrid();
    });

    els.monthSelect.addEventListener('change', (e) => {
      calState.viewMonth = Number(e.target.value);
      renderMonthGrid();
    });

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
        if (dest === 'markets' && window.SignalRadarApp && typeof window.SignalRadarApp.setMode === 'function') {
          window.SignalRadarApp.setMode('radar');
        } else if (dest === 'vault' && window.VaultApp && typeof window.VaultApp.openAssets === 'function') {
          window.VaultApp.openAssets();
        }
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
      if (!cell) return;
      selectDate(parseDateKey(cell.dataset.date));
    });

    // Keyboard arrow navigation when on calendar tab and not typing in an input
    window.addEventListener('keydown', (e) => {
      if (calState.activeTab !== 'calendar') return;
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

    // Add event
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
      saveEvents();
      els.eventTitle.value = '';
      els.eventTime.value = '';
      renderMonthGrid();
      renderDayEvents();
    });

    // Toggle done / delete event
    els.eventList.addEventListener('click', (e) => {
      const li = e.target.closest('.event-item');
      if (!li) return;
      const id = li.dataset.id;
      const key = calState.selectedKey;
      const list = calState.events[key] || [];

      if (e.target.classList.contains('event-del')) {
        calState.events[key] = list.filter((ev) => ev.id !== id);
        if (calState.events[key].length === 0) delete calState.events[key];
        saveEvents();
        renderMonthGrid();
        renderDayEvents();
      } else if (e.target.classList.contains('event-check')) {
        const item = list.find((ev) => ev.id === id);
        if (item) {
          item.done = e.target.checked;
          saveEvents();
          renderDayEvents();
        }
      }
    });

    // Click upcoming item to jump to date
    els.upcomingList.addEventListener('click', (e) => {
      const row = e.target.closest('.upcoming-row');
      if (!row) return;
      selectDate(parseDateKey(row.dataset.jump));
    });

    // Date calculator
    els.diffTarget.addEventListener('change', renderDateDiff);

    // Hash routing
    window.addEventListener('hashchange', () => {
      const h = window.location.hash.replace('#', '');
      if (h === 'markets' || h === 'feeds' || h === 'calendar' || h === 'tools' || h === 'vault') {
        switchTab(h, false);
      }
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

    // Default calculator target: next year's Jan 1 or 30 days later
    const nextMonth = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 30);
    els.diffTarget.value = formatDateKey(nextMonth);

    renderSelectedDayPanel();
    bindEvents();

    updateGlobalClock();
    setInterval(updateGlobalClock, 1000);

    // Default tab is Markets unless explicitly navigated via hash
    const initialHash = window.location.hash.replace('#', '');
    switchTab(['markets', 'feeds', 'calendar', 'tools', 'vault'].includes(initialHash) ? initialHash : 'markets', false);
  }

  window.addEventListener('DOMContentLoaded', init);
})();
