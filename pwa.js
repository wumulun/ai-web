/* ==========================================================================
   PWA Registration, Native Install Prompt & Cross-Platform Install Guide
   (Banner removed from home screen in v21 — entry lives inside ⚙ Settings)
   ========================================================================== */

(() => {
  'use strict';

  let deferredPrompt = null;
  let openModalFn = null;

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
    meta.setAttribute('content', theme === 'light' ? '#f4f5f7' : '#0e1014');
  }

  function initInstallUI() {
    const modal = $('pwa-modal');
    const backdrop = $('pwa-modal-backdrop');
    const btnClose = $('pwa-modal-close');
    const btnNative = $('pwa-native-install-btn');
    const inAppWarn = $('pwa-inapp-warn');
    const guideTabs = document.querySelectorAll('.pwa-guide-tab');
    const guidePanels = document.querySelectorAll('.pwa-guide-panel');

    if (!modal) return;

    const env = detectPlatform();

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

    const defaultOs = env.isIOS ? 'ios' : env.isAndroid ? 'android' : 'desktop';
    selectGuideTab(defaultOs);

    if (inAppWarn) {
      inAppWarn.hidden = !env.isInApp;
    }

    function openModal() {
      if (window.AiCore?.modalStack) {
        window.AiCore.modalStack.open('pwa', modal, closeModal);
      } else {
        modal.hidden = false;
        document.body.style.overflow = 'hidden';
      }
    }

    function closeModal(fromPopState = false) {
      if (window.AiCore?.modalStack) {
        window.AiCore.modalStack.close('pwa', { fromPopState });
      } else {
        modal.hidden = true;
        document.body.style.overflow = '';
      }
    }

    openModalFn = openModal;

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
          closeModal();
        }
      } catch (_) {
        openModal();
      }
    }

    if (btnNative) btnNative.addEventListener('click', triggerNativeInstall);
    if (btnClose) btnClose.addEventListener('click', () => closeModal(false));
    if (backdrop) backdrop.addEventListener('click', () => closeModal(false));

    guideTabs.forEach((tab) => {
      tab.addEventListener('click', () => selectGuideTab(tab.dataset.os));
    });

    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      deferredPrompt = e;
      if (btnNative) btnNative.hidden = false;
    });

    window.addEventListener('appinstalled', () => {
      deferredPrompt = null;
      if (btnNative) btnNative.hidden = true;
      closeModal();
    });
  }

  window.PwaHelper = {
    syncThemeColorMeta,
    isStandalone,
    openModal: () => {
      if (typeof openModalFn === 'function') openModalFn();
    },
  };

  function lockPortraitIfStandalone() {
    if (!isStandalone()) return;
    try {
      const p = screen.orientation?.lock?.('portrait-primary');
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } catch (_) {
      // Silently ignore on unsupported browsers / desktop
    }
  }

  registerServiceWorker();
  window.addEventListener('DOMContentLoaded', () => {
    syncThemeColorMeta();
    initInstallUI();
    lockPortraitIfStandalone();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') lockPortraitIfStandalone();
  });
})();
