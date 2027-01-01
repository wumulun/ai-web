/* ==========================================================================
   PWA Registration, Native Install Prompt & Cross-Platform Install Guide
   ========================================================================== */

(() => {
  'use strict';

  const DISMISS_BANNER_KEY = 'aiweb_pwa_banner_dismissed_v1';
  let deferredPrompt = null;

  const $ = (id) => document.getElementById(id);

  function isStandalone() {
    return (
      window.matchMedia('(display-mode: standalone)').matches ||
      window.navigator.standalone === true
    );
  }

  function detectPlatform() {
    const ua = navigator.userAgent || '';
    const isIOS =
      /iPad|iPhone|iPod/.test(ua) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const isAndroid = /Android/i.test(ua);
    const isInApp = /MicroMessenger|Lark|Feishu|Weibo|QQ\/|DingTalk/i.test(ua);
    const isSafari = /Safari/i.test(ua) && !/Chrome|CriOS|FxiOS|Edg|OPR/i.test(ua);
    return { isIOS, isAndroid, isInApp, isSafari, isMobile: isIOS || isAndroid };
  }

  function registerServiceWorker() {
    if (!('serviceWorker' in navigator)) return;
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {
        // Silently ignore if SW cannot register (e.g. file:// preview)
      });
    });
  }

  function syncThemeColorMeta() {
    const meta = $('meta-theme-color');
    if (!meta) return;
    const computedBg = getComputedStyle(document.documentElement)
      .getPropertyValue('--md-surface')
      .trim();
    if (computedBg) {
      meta.setAttribute('content', computedBg);
      return;
    }
    const theme = document.documentElement.getAttribute('data-theme');
    meta.setAttribute('content', theme === 'light' ? '#f7faf2' : '#10150e');
  }

  function initInstallUI() {
    const btnOpen = $('btn-install-app');
    const modal = $('pwa-modal');
    const backdrop = $('pwa-modal-backdrop');
    const btnClose = $('pwa-modal-close');
    const btnNative = $('pwa-native-install-btn');
    const inAppWarn = $('pwa-inapp-warn');
    const banner = $('pwa-install-banner');
    const bannerText = $('pwa-banner-text');
    const bannerAction = $('pwa-banner-action');
    const bannerClose = $('pwa-banner-close');
    const guideTabs = document.querySelectorAll('.pwa-guide-tab');
    const guidePanels = document.querySelectorAll('.pwa-guide-panel');

    if (!btnOpen || !modal) return;

    const env = detectPlatform();

    // Hide install triggers if already running as installed standalone App
    if (isStandalone()) {
      btnOpen.hidden = true;
      if (banner) banner.hidden = true;
      return;
    }

    btnOpen.hidden = false;

    function selectGuideTab(target) {
      guideTabs.forEach((t) => {
        const active = t.dataset.os === target;
        t.classList.toggle('active', active);
        t.setAttribute('aria-selected', String(active));
      });
      guidePanels.forEach((p) => {
        p.hidden = p.dataset.os !== target;
      });
    }

    // Default guide tab based on user's OS
    const defaultOs = env.isIOS ? 'ios' : env.isAndroid ? 'android' : 'desktop';
    selectGuideTab(defaultOs);

    if (inAppWarn) {
      inAppWarn.hidden = !env.isInApp;
    }

    function openModal() {
      modal.hidden = false;
      document.body.style.overflow = 'hidden';
    }

    function closeModal() {
      modal.hidden = true;
      document.body.style.overflow = '';
    }

    async function triggerNativeInstall() {
      if (!deferredPrompt) {
        openModal();
        return;
      }
      deferredPrompt.prompt();
      try {
        const choice = await deferredPrompt.userChoice;
        if (choice && choice.outcome === 'accepted') {
          deferredPrompt = null;
          if (btnNative) btnNative.hidden = true;
          if (banner) banner.hidden = true;
          closeModal();
        }
      } catch (_) {
        openModal();
      }
    }

    btnOpen.addEventListener('click', () => {
      if (deferredPrompt && !env.isIOS) {
        openModal();
      } else {
        openModal();
      }
    });

    if (btnNative) {
      btnNative.addEventListener('click', triggerNativeInstall);
    }

    if (btnClose) btnClose.addEventListener('click', closeModal);
    if (backdrop) backdrop.addEventListener('click', closeModal);
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !modal.hidden) closeModal();
    });

    guideTabs.forEach((tab) => {
      tab.addEventListener('click', () => selectGuideTab(tab.dataset.os));
    });

    // Show subtle bottom/top install hint banner if user hasn't dismissed it
    const dismissed = localStorage.getItem(DISMISS_BANNER_KEY) === '1';
    if (banner && !dismissed) {
      if (env.isInApp) {
        bannerText.textContent = '支持安装到手机桌面全屏使用 · 请先在系统浏览器中打开';
      } else if (env.isIOS) {
        bannerText.textContent = '可添加到 iPhone 主屏幕，享受全屏原生 App 体验';
      } else if (env.isAndroid) {
        bannerText.textContent = '支持安装为手机桌面 App，全屏看日历与全球行情';
      } else {
        bannerText.textContent = '支持安装为桌面独立 App（PWA），随时一键启动';
      }
      banner.hidden = false;
    }

    if (bannerAction) {
      bannerAction.addEventListener('click', () => {
        if (deferredPrompt) triggerNativeInstall();
        else openModal();
      });
    }

    if (bannerClose && banner) {
      bannerClose.addEventListener('click', () => {
        banner.hidden = true;
        localStorage.setItem(DISMISS_BANNER_KEY, '1');
      });
    }

    // Listen for browser's native PWA install prompt (Chrome / Edge / Android)
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      deferredPrompt = e;
      if (btnNative) btnNative.hidden = false;
      if (bannerAction) bannerAction.textContent = '立即安装';
    });

    window.addEventListener('appinstalled', () => {
      deferredPrompt = null;
      btnOpen.hidden = true;
      if (banner) banner.hidden = true;
      closeModal();
    });
  }

  // Expose theme color sync helper for calendar.js theme toggle
  window.PwaHelper = { syncThemeColorMeta };

  registerServiceWorker();
  window.addEventListener('DOMContentLoaded', () => {
    syncThemeColorMeta();
    initInstallUI();
  });
})();
