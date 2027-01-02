/* ==========================================================================
   AI Assistant — Encapsulated Personal AI Chat, Quick-Capture & Dual Switches
   Strictly gated behind Bearer Token auth (zero AI requests when locked).
   ========================================================================== */

(() => {
  'use strict';

  const state = {
    initialized: false,
    open: false,
    mode: 'chat', // 'chat' | 'capture'
    models: [],
    config: null,
    sessions: [],
    activeSessionId: '',
    messages: [],
    streaming: false,
    images: [],
    preparingImages: false,
    imageEpoch: 0,
    abortCtrl: null,
    historyPushed: false,
    capturePreview: null,
    parsingCapture: false,
    captureMeta: '',
    captureImages: [],
    preparingCaptureImages: false,
    captureImageEpoch: 0,
    contextScope: 'portfolio', // 'all' | 'portfolio' | 'radar' | 'life'
  };

  const STORAGE_WEB_SEARCH_DEFAULT = 'aiweb_chat_web_search_default_v1';
  const $ = (id) => document.getElementById(id);
  const els = {};

  function cacheEls() {
    const ids = [
      'btn-ai-fab', 'ai-chat-modal', 'aic-backdrop', 'aic-close',
      'aic-tab-chat', 'aic-tab-capture', 'aic-subbar', 'aic-model-sel', 'aic-economy-badge',
      'aic-new-top', 'aic-sess-toggle',
      'aic-locked-view', 'aic-goto-unlock',
      'aic-chat-panel', 'aic-sessions-drawer', 'aic-new-session', 'aic-sess-list',
      'aic-messages', 'aic-attach-data', 'aic-ctx-pill', 'aic-web-pill', 'aic-web-search', 'aic-ctx-scopes',
      'aic-form', 'aic-input', 'aic-send-btn', 'aic-stop-btn',
      'aic-image-add', 'aic-image-list', 'aic-image-note',
      'aic-picker', 'aic-picker-hint',
      'aic-picker-diagnostic', 'aic-picker-close', 'aic-picker-report',
      'aic-inline-camera', 'aic-inline-camera-open', 'aic-inline-camera-status', 'aic-inline-camera-preview',
      'aic-inline-camera-video', 'aic-inline-camera-back', 'aic-inline-camera-shot',
      'aic-capture-panel', 'aic-capture-examples', 'aic-capture-form', 'aic-capture-input', 'aic-capture-parse-btn', 'aic-capture-preview',
      'aic-cap-image-add', 'aic-cap-image-list', 'aic-cap-image-note',
      // Settings AI Dual Switches
      'ai-key-status', 'ai-daily-usage-pill',
      'ai-chat-model-sel', 'btn-ai-refresh-models', 'ai-chat-model-custom',
      'ai-chat-economy-chk', 'ai-daily-limit', 'ai-default-web-search',
      'ai-bg-external-chk', 'ai-bg-model-row', 'ai-bg-model-sel', 'ai-bg-model-custom',
      'ai-fallback-chk', 'btn-ai-save-config', 'btn-ai-test-conn', 'ai-test-result',
    ];
    ids.forEach((id) => {
      const key = id.replace(/[-_]([a-z])/g, (_, c) => c.toUpperCase());
      els[key] = $(id);
    });
  }

  const escapeHtml = (s) => window.AiCore.escapeHtml(s);

  function isUnlocked() {
    return Boolean(window.AiCore?.isCloudUnlocked?.());
  }

  function apiBase() {
    return window.AiCore?.resolveApiUrl?.() || 'https://43.134.213.133';
  }

  function authHeaders(json = true) {
    const token = window.AiCore?.readToken?.() || '';
    return {
      ...(json ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    };
  }

  async function apiJson(path, options = {}) {
    const res = await fetch(`${apiBase()}${path}`, {
      ...options,
      headers: { ...authHeaders(Boolean(options.body)), ...(options.headers || {}) },
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data.error || `HTTP ${res.status}`);
      err.status = res.status;
      throw err;
    }
    return data;
  }

  // Lightweight safe Markdown renderer (headings, bold, inline code, lists, tables, code blocks)
  function renderMarkdown(raw) {
    const escaped = escapeHtml(raw || '');
    const codeBlocks = [];
    const withCode = escaped.replace(/```([a-zA-Z0-9_-]*)\n([\s\S]*?)```/g, (_, lang, code) => {
      const idx = codeBlocks.length;
      codeBlocks.push(
        `<div class="md-code-wrap"><div class="md-code-head"><span>${lang || 'code'}</span><button type="button" class="md-copy-btn" data-copy-idx="${idx}">复制</button></div><pre><code>${code}</code></pre></div>`
      );
      return `@@CODE_${idx}@@`;
    });

    const lines = withCode.split('\n');
    const out = [];
    let inUl = false;
    let inOl = false;
    let inTable = false;

    const closeLists = () => {
      if (inUl) { out.push('</ul>'); inUl = false; }
      if (inOl) { out.push('</ol>'); inOl = false; }
      if (inTable) { out.push('</tbody></table></div>'); inTable = false; }
    };

    const inlineFmt = (txt) => txt
      .replace(/`([^`]+)`/g, '<code class="md-inline">$1</code>')
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/\*([^*\n]+)\*/g, '<em>$1</em>');

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const trim = line.trim();
      if (!trim) {
        closeLists();
        continue;
      }
      if (/^@@CODE_(\d+)@@$/.test(trim)) {
        closeLists();
        out.push(trim);
        continue;
      }
      if (trim.startsWith('|') && trim.endsWith('|')) {
        if (/^\|[\s\-:|]+\|$/.test(trim)) continue;
        const cells = trim.slice(1, -1).split('|').map((c) => inlineFmt(c.trim()));
        if (!inTable) {
          closeLists();
          out.push('<div class="md-table-wrap"><table class="md-table"><tbody>');
          inTable = true;
          out.push(`<tr>${cells.map((c) => `<th>${c}</th>`).join('')}</tr>`);
        } else {
          out.push(`<tr>${cells.map((c) => `<td>${c}</td>`).join('')}</tr>`);
        }
        continue;
      }
      const hMatch = /^(#{1,3})\s+(.+)$/.exec(trim);
      if (hMatch) {
        closeLists();
        const lvl = Math.min(4, hMatch[1].length + 1);
        out.push(`<h${lvl} class="md-h">${inlineFmt(hMatch[2])}</h${lvl}>`);
        continue;
      }
      const ulMatch = /^[-*]\s+(.+)$/.exec(trim);
      if (ulMatch) {
        if (inOl || inTable) closeLists();
        if (!inUl) { out.push('<ul>'); inUl = true; }
        out.push(`<li>${inlineFmt(ulMatch[1])}</li>`);
        continue;
      }
      const olMatch = /^\d+\.\s+(.+)$/.exec(trim);
      if (olMatch) {
        if (inUl || inTable) closeLists();
        if (!inOl) { out.push('<ol>'); inOl = true; }
        out.push(`<li>${inlineFmt(olMatch[1])}</li>`);
        continue;
      }
      closeLists();
      out.push(`<p>${inlineFmt(trim)}</p>`);
    }
    closeLists();

    let html = out.join('');
    codeBlocks.forEach((block, idx) => {
      html = html.replace(`@@CODE_${idx}@@`, block);
    });
    return html;
  }

  function populateModelSelect(sel, selectedVal) {
    if (!sel) return;
    const list = state.models.length > 0
      ? state.models
      : [{ id: 'free', label: '自带免费模型 (Workers AI)' }, { id: 'gemini-3.5-flash-lite', label: 'gemini-3.5-flash-lite (默认)' }];
    sel.innerHTML = list.map((m) => `<option value="${escapeHtml(m.id)}">${escapeHtml(m.label || m.id)}</option>`).join('');
    if (selectedVal && list.some((m) => m.id === selectedVal)) {
      sel.value = selectedVal;
    } else if (selectedVal) {
      const opt = document.createElement('option');
      opt.value = selectedVal;
      opt.textContent = `${selectedVal} (自定义)`;
      sel.appendChild(opt);
      sel.value = selectedVal;
    }
  }

  async function loadConfigAndModels(forceRefreshModels = false) {
    if (!isUnlocked()) return;
    try {
      const [cfgRes, modRes] = await Promise.all([
        apiJson('/api/ai/config'),
        apiJson(`/api/ai/models${forceRefreshModels ? '?refresh=1' : ''}`),
      ]);
      state.config = cfgRes.config || null;
      state.models = Array.isArray(modRes.models) ? modRes.models : [];
      syncSettingsUI();
      populateModelSelect(els.aicModelSel, state.config?.ai_chat_model || modRes.defaultGeminiModel || 'gemini-3.5-flash-lite');
    } catch (err) {
      window.AiCore?.showGlobalToast?.(`加载 AI 配置失败：${err.message}`, true);
    }
  }

  function syncSettingsVisibility() {
    // The settings shell owns panel visibility; chat only loads its config.
    if (isUnlocked() && (!state.config || state.models.length === 0)) {
      loadConfigAndModels(false);
    }
  }

  function renderDailyUsagePill(usage) {
    if (!els.aiDailyUsagePill) return;
    if (!usage) {
      els.aiDailyUsagePill.textContent = '今日已用 --';
      return;
    }
    const c = Number(usage.count) || 0;
    const l = Number(usage.limit) || 20;
    els.aiDailyUsagePill.textContent = `今日 ${c}/${l} 次`;
    els.aiDailyUsagePill.className = `ai-key-pill tabular ${c >= l ? 'is-warn' : 'is-ok'}`;
  }

  function syncSettingsUI() {
    if (!state.config) return;
    if (els.aiKeyStatus) {
      els.aiKeyStatus.textContent = state.config.geminiConfigured ? 'Key 已配置' : '未配置 Key';
      els.aiKeyStatus.className = `ai-key-pill ${state.config.geminiConfigured ? 'is-ok' : 'is-warn'}`;
    }
    renderDailyUsagePill(state.config.dailyUsage);
    populateModelSelect(els.aiChatModelSel, state.config.ai_chat_model);
    if (els.aiChatModelCustom) els.aiChatModelCustom.value = '';
    if (els.aiChatEconomyChk) els.aiChatEconomyChk.checked = state.config.ai_chat_economy !== false;
    if (els.aiDailyLimit) els.aiDailyLimit.value = String(state.config.ai_daily_gemini_limit || 20);
    if (els.aiBgExternalChk) els.aiBgExternalChk.checked = Boolean(state.config.ai_bg_use_external);
    if (els.aiBgModelRow) els.aiBgModelRow.hidden = !Boolean(state.config.ai_bg_use_external);
    populateModelSelect(els.aiBgModelSel, state.config.ai_bg_model);
    if (els.aiBgModelCustom) els.aiBgModelCustom.value = '';
    if (els.aiFallbackChk) els.aiFallbackChk.checked = state.config.ai_fallback_free !== false;
    if (els.aicEconomyBadge) {
      const econ = state.config.ai_chat_economy !== false;
      els.aicEconomyBadge.textContent = econ ? '省Token' : '标准深度';
      els.aicEconomyBadge.classList.toggle('is-econ', econ);
    }
  }

  async function saveSettingsConfig() {
    if (!isUnlocked()) return;
    const chatModel = (els.aiChatModelCustom?.value || '').trim() || els.aiChatModelSel?.value || 'gemini-3.5-flash-lite';
    const chatEconomy = Boolean(els.aiChatEconomyChk?.checked);
    const dailyLimit = Math.max(1, Math.min(500, Math.round(Number(els.aiDailyLimit?.value) || 20)));
    const bgUseExternal = Boolean(els.aiBgExternalChk?.checked);
    const bgModel = (els.aiBgModelCustom?.value || '').trim() || els.aiBgModelSel?.value || 'gemini-3.5-flash-lite';
    const fallbackFree = Boolean(els.aiFallbackChk?.checked);
    try {
      const res = await apiJson('/api/ai/config', {
        method: 'PUT',
        body: JSON.stringify({
          ai_chat_model: chatModel,
          ai_chat_economy: chatEconomy,
          ai_daily_gemini_limit: dailyLimit,
          ai_bg_use_external: bgUseExternal,
          ai_bg_model: bgModel,
          ai_fallback_free: fallbackFree,
        }),
      });
      state.config = res.config;
      syncSettingsUI();
      populateModelSelect(els.aicModelSel, state.config.ai_chat_model);
      window.AiCore?.showGlobalToast?.('AI 引擎与省费设置已保存');
    } catch (err) {
      window.AiCore?.showGlobalToast?.(`保存失败：${err.message}`, true);
    }
  }

  async function testConnectivity() {
    if (!isUnlocked() || !els.aiTestResult) return;
    const model = (els.aiChatModelCustom?.value || '').trim() || els.aiChatModelSel?.value || 'gemini-3.5-flash-lite';
    els.aiTestResult.hidden = false;
    els.aiTestResult.textContent = `正在测试 ${model} 连通性...`;
    els.aiTestResult.className = 'ai-test-result tabular';
    try {
      const res = await apiJson('/api/ai/test', { method: 'POST', body: JSON.stringify({ model }) });
      if (res.ok) {
        els.aiTestResult.className = 'ai-test-result tabular is-ok';
        const edge = res.edgeColo || res.colo || '--';
        const egress = res.egressColo || '--';
        els.aiTestResult.textContent = `✓ ${res.model} · ${res.reply} · ${res.latencyMs}ms · 入口=${edge} → 出口=${egress}`;
      } else {
        els.aiTestResult.className = 'ai-test-result tabular is-err';
        const edge = res.edgeColo || res.colo || '--';
        const egress = res.egressColo || '--';
        els.aiTestResult.textContent = `✗ ${res.model} (入口=${edge} → 出口=${egress})：${res.error || '失败'}`;
      }
    } catch (err) {
      els.aiTestResult.className = 'ai-test-result tabular is-err';
      els.aiTestResult.textContent = `✗ 请求失败：${err.message}`;
    }
  }

  // =========================================================================
  // Chat Modal, Sessions & SSE Streaming
  // =========================================================================

  function renderModalAuth() {
    const unlocked = isUnlocked();
    const inChat = unlocked && state.mode === 'chat';
    if (els.aicLockedView) els.aicLockedView.hidden = unlocked;
    if (els.aicChatPanel) els.aicChatPanel.hidden = !inChat;
    if (els.aicCapturePanel) els.aicCapturePanel.hidden = !unlocked || state.mode !== 'capture';
    if (els.aicSubbar) els.aicSubbar.hidden = !inChat;
    if (els.aicNewTop) els.aicNewTop.hidden = !inChat;
    if (els.aicSessToggle) els.aicSessToggle.hidden = !inChat;
    if (els.aicTabChat) els.aicTabChat.classList.toggle('active', state.mode === 'chat');
    if (els.aicTabCapture) els.aicTabCapture.classList.toggle('active', state.mode === 'capture');
  }

  function getDefaultWebSearch() {
    try { return localStorage.getItem(STORAGE_WEB_SEARCH_DEFAULT) === '1'; }
    catch (_) { return false; }
  }

  function applyDefaultWebSearch() {
    const enabled = getDefaultWebSearch();
    if (els.aiDefaultWebSearch) els.aiDefaultWebSearch.checked = enabled;
    if (els.aicWebSearch) els.aicWebSearch.checked = enabled;
    els.aicWebPill?.classList.toggle('is-on', enabled);
  }

  async function openModal(defaultMode = 'chat') {
    if (!els.aiChatModal) return;
    closePicker();
    if (!state.open) applyDefaultWebSearch();
    state.mode = defaultMode === 'capture' ? 'capture' : 'chat';
    renderModalAuth();
    state.open = true;
    window.AiCore.modalStack.open('ai-chat', els.aiChatModal, (fromPop) => closeModal(fromPop));
    scheduleChatViewport();
    if (isUnlocked()) {
      if (els.aicMessages && !els.aicMessages.children.length) renderMessages({ scrollToBottom: true });
      if (!state.config || state.models.length === 0) await loadConfigAndModels(false);
      await loadSessions();
    }
  }

  function closeModal(fromPopState = false) {
    if (!els.aiChatModal || els.aiChatModal.hidden) return;
    state.open = false;
    resetKeyboardFallback();
    closePicker();
    window.AiCore.modalStack.close('ai-chat', { fromPopState });
  }

  // Layout viewport resize needs no offset. Only subtract the part of the
  // layout viewport that is still covered after the browser's own resize/pan.
  let viewportRaf = 0;
  let keyboardFocusHeight = 0;
  let keyboardFallbackTimer = 0;
  let keyboardFallbackArmed = false;
  let keyboardWasMeasured = false;

  function resetKeyboardFallback() {
    clearTimeout(keyboardFallbackTimer);
    keyboardFocusHeight = 0;
    keyboardFallbackArmed = false;
    keyboardWasMeasured = false;
    els.aiChatModal?.classList.remove('is-keyboard-top-fallback');
  }

  function chatViewport() {
    const vv = window.visualViewport;
    const layoutHeight = document.documentElement.clientHeight || window.innerHeight;
    const useVisual = vv && Math.abs((vv.scale || 1) - 1) < 0.02 && vv.height > 0;
    const top = useVisual ? Math.min(Math.max(0, vv.offsetTop), layoutHeight) : 0;
    const visualBottom = useVisual ? Math.min(layoutHeight, top + vv.height) : layoutHeight;
    const keyboard = navigator.virtualKeyboard?.boundingRect;
    // Only reserve bottom space for a docked keyboard, not a floating one.
    const keyboardTop = keyboard?.height > 0 && keyboard.top > top && keyboard.bottom >= layoutHeight - 2
      ? keyboard.top : layoutHeight;
    const bottom = Math.max(top, Math.min(layoutHeight, visualBottom, keyboardTop));
    return { top, height: bottom - top, overlap: Math.max(0, layoutHeight - bottom) };
  }

  function syncChatViewport() {
    viewportRaf = 0;
    const modal = els.aiChatModal;
    if (!modal || modal.hidden) return;
    const { top, height, overlap } = chatViewport();
    const focused = document.activeElement === els.aicInput;
    if (focused && (overlap >= 64 || keyboardFocusHeight - height >= 80)) keyboardWasMeasured = true;
    const useTopFallback = keyboardFallbackArmed && window.innerWidth <= 768 && focused && !keyboardWasMeasured;
    modal.classList.toggle('is-keyboard-top-fallback', useTopFallback);
    modal.style.setProperty('--aic-visible-top', `${top}px`);
    modal.style.setProperty('--aic-covered-bottom', `${overlap}px`);
    modal.style.setProperty('--aic-visible-height', `${height}px`);
    modal.classList.toggle('is-keyboard-compact', height <= 520);
  }

  function scheduleChatViewport() {
    if (!viewportRaf && state.open) viewportRaf = requestAnimationFrame(syncChatViewport);
  }

  function bindChatViewport() {
    window.addEventListener('resize', scheduleChatViewport);
    window.visualViewport?.addEventListener('resize', scheduleChatViewport);
    window.visualViewport?.addEventListener('scroll', scheduleChatViewport);
    navigator.virtualKeyboard?.addEventListener('geometrychange', scheduleChatViewport);
    els.aiChatModal?.addEventListener('focusin', scheduleChatViewport);
    els.aiChatModal?.addEventListener('focusout', scheduleChatViewport);
    els.aicInput?.addEventListener('focusin', () => {
      resetKeyboardFallback();
      const isAndroidStandalone = /Android/i.test(navigator.userAgent || '') && window.PwaHelper?.isStandalone?.();
      if (!isAndroidStandalone || window.innerWidth > 768) return;
      keyboardFocusHeight = chatViewport().height;
      keyboardFallbackTimer = setTimeout(() => {
        keyboardFallbackArmed = true;
        scheduleChatViewport();
      }, 350);
    });
    els.aicInput?.addEventListener('focusout', resetKeyboardFallback);
  }

  const pickerEvents = [];
  let pickerMode = '';
  let pickerGeneration = 0;
  let activePick = null;
  let pickerSequence = 0;
  let pickerRecoveryTimer = 0;

  // Memory-only, fixed event codes and counts. Never include file names,
  // image bytes, raw exceptions, URLs, user text or authentication data.
  function recordPicker(mode, stage, details = {}) {
    pickerEvents.push({ mode, stage, ...details });
    if (pickerEvents.length > 12) pickerEvents.shift();
  }

  function closePicker() {
    closeInlineCamera();
    pickerMode = '';
    pickerGeneration++;
    activePick = null;
    clearTimeout(pickerRecoveryTimer);
    els.aicPicker.hidden = true;
    els.aicPickerHint.textContent = '';
    els.aicPickerReport.hidden = true;
    els.aicPickerReport.value = '';
  }

  function pickerShouldDisable(mode) {
    return mode === 'chat'
      ? state.streaming || state.preparingImages || state.images.length >= MAX_IMAGES
      : state.preparingCaptureImages || state.captureImages.length >= MAX_IMAGES;
  }

  function syncPickerInputs() {
    els.aicImageAdd.disabled = pickerShouldDisable('chat');
    els.aicCapImageAdd.disabled = pickerShouldDisable('capture');
    els.aicInlineCameraOpen.disabled = !pickerMode || pickerShouldDisable(pickerMode);
  }

  function isPickerContext(mode) {
    return state.open && state.mode === mode && isUnlocked();
  }

  function imageEpoch(mode) {
    return mode === 'chat' ? state.imageEpoch : state.captureImageEpoch;
  }

  function showPickerHelp(mode, message) {
    if (!isPickerContext(mode)) return;
    pickerMode = mode;
    els.aicPicker.hidden = false;
    els.aicPickerHint.textContent = message;
    syncPickerInputs();
  }

  function schedulePickerRecovery() {
    const pick = activePick;
    if (!pick || pick.offeredRecovery) return;
    clearTimeout(pickerRecoveryTimer);
    // Some native hosts silently return without firing either cancel or change.
    pickerRecoveryTimer = setTimeout(() => {
      if (activePick !== pick || !isPickerContext(pick.mode) || pick.epoch !== imageEpoch(pick.mode) ||
          document.hidden || !document.hasFocus()) return;
      pick.offeredRecovery = true;
      recordPicker(pick.mode, 'native_no_result', { source: 'photo', attempt: pick.attempt });
      showPickerHelp(pick.mode, '如果没有打开系统选图，可以重新点选文件，或试试「应用内拍照」。');
    }, 2200);
  }

  function bindNativePicker(input, mode) {
    let nativePick = null;
    const cancelHint = '未选择图片。可以重新点选文件，或试试「应用内拍照」。';
    input.addEventListener('click', () => {
      if (!isPickerContext(mode) || input.disabled) return;
      closePicker();
      const attempt = ++pickerSequence;
      nativePick = activePick = { attempt, mode, epoch: imageEpoch(mode) };
      recordPicker(mode, 'native_click', { source: 'photo', attempt });
      // The browser opens its chooser directly from this input's default action.
      schedulePickerRecovery();
    });
    input.addEventListener('cancel', () => {
      const pick = nativePick;
      nativePick = null;
      if (!pick || pick !== activePick || !isPickerContext(mode) || pick.epoch !== imageEpoch(mode)) return;
      activePick = null;
      clearTimeout(pickerRecoveryTimer);
      recordPicker(mode, 'native_cancel', { source: 'photo', attempt: pick.attempt });
      showPickerHelp(mode, cancelHint);
    });
    input.addEventListener('change', async () => {
      const pick = nativePick;
      nativePick = null;
      const files = Array.from(input.files || []);
      input.value = '';
      if (!isPickerContext(mode) || (pick && (pick !== activePick || pick.epoch !== imageEpoch(mode)))) return;
      closePicker();
      recordPicker(mode, 'native_change', { source: 'photo', attempt: pick?.attempt, count: files.length });
      if (!files.length) { showPickerHelp(mode, cancelHint); return; }
      const generation = pickerGeneration;
      const epoch = imageEpoch(mode);
      const added = await (mode === 'chat' ? addChatImages(files) : addCaptureImages(files));
      if (!added && pickerGeneration === generation && epoch === imageEpoch(mode)) {
        showPickerHelp(mode, '这张图片未能添加。可换一张 JPG/PNG，或复制诊断。');
      }
    });
  }

  let inlineCamera = null;
  const cameraHelp = '可用系统相机先拍照，再返回这里选照片；也可以用浏览器标签页打开应用。';

  function stopCameraStream(stream) {
    stream?.getTracks().forEach((track) => track.stop());
  }

  function releaseInlinePreview() {
    const video = els.aicInlineCameraVideo;
    stopCameraStream(video.srcObject);
    video.srcObject = null;
    els.aicInlineCameraPreview.hidden = true;
    els.aicInlineCameraShot.disabled = true;
  }

  function closeInlineCamera({ returnToPicker = false } = {}) {
    if (!inlineCamera) return;
    clearTimeout(inlineCamera.timer);
    inlineCamera = null;
    releaseInlinePreview();
    els.aicInlineCamera.hidden = true;
    els.aicInlineCamera.parentElement.classList.remove('is-camera-active');
    if (returnToPicker && pickerMode) els.aicInlineCameraOpen.focus({ preventScroll: true });
  }

  function failInlineCamera(attempt, code, message) {
    if (inlineCamera !== attempt) return;
    clearTimeout(attempt.timer);
    attempt.failed = true;
    releaseInlinePreview();
    recordPicker(attempt.mode, 'camera_failed', { code });
    els.aicInlineCameraStatus.textContent = `${message} ${cameraHelp}`;
  }

  function updateCameraReadiness() {
    const video = els.aicInlineCameraVideo;
    if (!inlineCamera || inlineCamera.failed || inlineCamera.taking || !video.srcObject || video.readyState < 2 || !video.videoWidth || !video.videoHeight) return;
    clearTimeout(inlineCamera.timer);
    if (!inlineCamera.ready) recordPicker(inlineCamera.mode, 'camera_ready');
    inlineCamera.ready = true;
    els.aicInlineCameraShot.disabled = false;
    els.aicInlineCameraStatus.textContent = '预览只在本机显示。拍下后先添加到草稿，不会自动上传。';
  }

  async function openInlineCamera() {
    if (!pickerMode || inlineCamera || !isUnlocked() || pickerShouldDisable(pickerMode)) return;
    const mode = pickerMode;
    activePick = null;
    clearTimeout(pickerRecoveryTimer);
    const attempt = { mode, timer: 0, ready: false, taking: false, failed: false };
    inlineCamera = attempt;
    recordPicker(mode, 'camera_request');
    els.aicInlineCamera.hidden = false;
    els.aicInlineCamera.parentElement.classList.add('is-camera-active');
    els.aicInlineCameraStatus.textContent = '正在请求相机权限…';
    const media = navigator.mediaDevices;
    if (!window.isSecureContext || typeof media?.getUserMedia !== 'function') {
      failInlineCamera(attempt, 'unavailable', '当前打开方式不支持应用内拍照。');
      return;
    }
    // An OS permission prompt may remain pending. Let the UI recover, and stop any late stream.
    attempt.timer = setTimeout(() => failInlineCamera(attempt, 'timeout', '未能及时打开相机，请检查相机权限。'), 20000);
    try {
      const stream = await media.getUserMedia({ audio: false, video: {
        facingMode: { ideal: 'environment' }, width: { ideal: 1600 }, height: { ideal: 1600 },
      } });
      if (inlineCamera !== attempt || attempt.failed || !isUnlocked() || document.hidden) {
        stopCameraStream(stream);
        if (inlineCamera === attempt && !attempt.failed) closeInlineCamera();
        return;
      }
      const video = els.aicInlineCameraVideo;
      stream.getVideoTracks().forEach((track) => track.addEventListener('ended', () => {
        failInlineCamera(attempt, 'ended', '相机预览已中断。');
      }, { once: true }));
      video.srcObject = stream;
      els.aicInlineCameraPreview.hidden = false;
      await video.play();
      if (inlineCamera === attempt) updateCameraReadiness();
    } catch (err) {
      if (inlineCamera !== attempt || attempt.failed) return;
      if (err?.name === 'NotAllowedError' || err?.name === 'SecurityError') {
        failInlineCamera(attempt, 'permission', '当前应用未获得相机权限，请检查浏览器和系统的相机权限。');
      } else if (err?.name === 'NotFoundError') {
        failInlineCamera(attempt, 'not_found', '没有找到可用相机。');
      } else {
        failInlineCamera(attempt, 'start', '相机未能启动，可能正在被其他应用使用。');
      }
    }
  }

  async function takeInlinePhoto() {
    const attempt = inlineCamera;
    const video = els.aicInlineCameraVideo;
    if (!attempt?.ready || attempt.failed || attempt.taking || els.aicInlineCameraShot.disabled || !isUnlocked()) return;
    attempt.taking = true;
    els.aicInlineCameraShot.disabled = true;
    const canvas = document.createElement('canvas');
    try {
      const scale = Math.min(1, 1600 / Math.max(video.videoWidth, video.videoHeight));
      canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
      canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
      canvas.getContext('2d', { alpha: false }).drawImage(video, 0, 0, canvas.width, canvas.height);
      releaseInlinePreview();
      els.aicInlineCameraStatus.textContent = '正在添加照片…';
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.88));
      if (inlineCamera !== attempt || !isUnlocked()) return;
      if (!blob) throw new Error('Photo encoding failed');
      recordPicker(attempt.mode, 'camera_frame');
      const added = await (attempt.mode === 'chat' ? addChatImages([blob]) : addCaptureImages([blob]));
      if (inlineCamera !== attempt) return;
      if (added) closePicker();
      else failInlineCamera(attempt, 'prepare', '照片未能添加。');
    } catch (_) {
      failInlineCamera(attempt, 'frame', '没能保存相机画面。');
    } finally {
      canvas.width = canvas.height = 1;
    }
  }

  async function copyPickerDiagnostics() {
    if (!pickerMode) return;
    const standalone = Boolean(window.PwaHelper?.isStandalone?.());
    const ua = navigator.userAgent || '';
    const browser = /MiuiBrowser/i.test(ua) ? 'xiaomi' : /Chrome|CriOS/i.test(ua) ? 'chrome' : /Safari/i.test(ua) ? 'safari' : 'other';
    const platform = /Android/i.test(ua) ? 'android' : /iPhone|iPad|iPod/i.test(ua) ? 'ios' : 'other';
    const header = `AI 图片诊断 ${window.AiCore.APP_VERSION} ${standalone ? 'PWA' : '网页'} ${platform}/${browser}`;
    const lines = pickerEvents.map(({ mode, stage, source, attempt, count, status, code }) =>
      [mode, stage, source, attempt && `#${attempt}`, Number.isInteger(count) && `n=${count}`, status && `HTTP=${status}`, code].filter(Boolean).join(' '));
    while (lines.length && [header, ...lines].join('\n').length > 580) lines.shift();
    const report = [header, ...lines].join('\n');
    els.aicPickerReport.value = report;
    els.aicPickerReport.hidden = false;
    els.aicPickerReport.scrollIntoView({ block: 'nearest' });
    try {
      await navigator.clipboard.writeText(report);
      window.AiCore.showGlobalToast('已复制图片诊断，可粘贴到反馈里');
    } catch (_) {
      window.AiCore.showGlobalToast('请长按下方诊断文本复制');
    }
  }

  async function loadSessions() {
    if (!isUnlocked()) return;
    try {
      const data = await apiJson('/api/ai/sessions');
      state.sessions = Array.isArray(data.sessions) ? data.sessions : [];
      renderSessions();
    } catch (_) {}
  }

  function renderSessions() {
    if (!els.aicSessList) return;
    if (state.sessions.length === 0) {
      els.aicSessList.innerHTML = '<div class="aic-sess-empty">暂无历史对话</div>';
      return;
    }
    els.aicSessList.innerHTML = state.sessions
      .map((s) => `
        <div class="aic-sess-row ${s.id === state.activeSessionId ? 'active' : ''}">
          <button type="button" class="aic-sess-pick" data-pick-sess="${escapeHtml(s.id)}">
            <strong>${escapeHtml(s.title || '新对话')}</strong>
            <span>${escapeHtml(window.AiCore?.formatBeijingShort?.(s.updated_at) || '')}</span>
          </button>
          <button type="button" class="event-del" data-del-sess="${escapeHtml(s.id)}" aria-label="删除对话">×</button>
        </div>
      `)
      .join('');
  }

  function revokeMessageImages() {
    for (const m of state.messages) {
      if (Array.isArray(m?.imageUrls)) {
        for (const u of m.imageUrls) URL.revokeObjectURL(u);
      }
    }
  }

  async function loadSessionMessages(sessionId) {
    if (state.streaming) return;
    clearChatImages();
    revokeMessageImages();
    state.activeSessionId = sessionId;
    renderSessions();
    try {
      const data = await apiJson(`/api/ai/sessions/${encodeURIComponent(sessionId)}/messages`);
      state.messages = Array.isArray(data.messages) ? data.messages : [];
      renderMessages();
      if (els.aicSessionsDrawer) els.aicSessionsDrawer.hidden = true;
    } catch (err) {
      window.AiCore?.showGlobalToast?.(err.message, true);
    }
  }

  function autoSizeInput() {
    if (!els.aicInput) return;
    els.aicInput.style.height = 'auto';
    const nextH = Math.min(104, Math.max(36, els.aicInput.scrollHeight));
    els.aicInput.style.height = `${nextH}px`;
  }

  function startNewChatSession() {
    if (state.streaming) return;
    applyDefaultWebSearch();
    clearChatImages();
    revokeMessageImages();
    state.activeSessionId = '';
    state.messages = [];
    renderMessages();
    renderSessions();
    if (els.aicSessionsDrawer) els.aicSessionsDrawer.hidden = true;
  }

  let streamPaintRaf = 0;
  let pendingStreamMsg = null;

  function cancelStreamPaint() {
    if (streamPaintRaf) {
      cancelAnimationFrame(streamPaintRaf);
      streamPaintRaf = 0;
    }
    pendingStreamMsg = null;
  }

  function scheduleStreamPaint(asstMsg) {
    pendingStreamMsg = asstMsg;
    if (streamPaintRaf) return;
    streamPaintRaf = requestAnimationFrame(() => {
      streamPaintRaf = 0;
      const box = els.aicMessages;
      const target = box?.querySelector('[data-streaming-asst="1"] .aic-msg-bubble');
      if (!target || !pendingStreamMsg) return;
      const nearBottom = box.scrollHeight - box.clientHeight - box.scrollTop < 72;
      target.innerHTML = pendingStreamMsg.content
        ? renderMarkdown(pendingStreamMsg.content)
        : '<div class="aic-typing" aria-label="生成中"><i></i><i></i><i></i></div>';
      if (nearBottom) box.scrollTop = box.scrollHeight;
    });
  }

  function groupMessagesIntoTurns(messages) {
    const turns = [];
    let i = 0;
    while (i < messages.length) {
      const cur = messages[i];
      if (cur.role === 'user') {
        const next = messages[i + 1];
        if (next && next.role === 'assistant') {
          turns.push({ user: cur, userIdx: i, asst: next, asstIdx: i + 1 });
          i += 2;
        } else {
          turns.push({ user: cur, userIdx: i, asst: null, asstIdx: -1 });
          i += 1;
        }
      } else {
        turns.push({ user: null, userIdx: -1, asst: cur, asstIdx: i });
        i += 1;
      }
    }
    return turns;
  }

  function renderSingleUserMsg(m) {
    const thumbsHtml = Array.isArray(m.imageUrls) && m.imageUrls.length
      ? `<div class="aic-msg-images">${m.imageUrls.map((u, i) => `<img src="${escapeHtml(u)}" alt="已发送图片 ${i + 1}" />`).join('')}</div>`
      : m.imageCount
        ? `<span class="aic-image-count">${m.imageCount} 张图片 · 仅本轮</span>`
        : '';
    return `
      <div class="aic-msg is-user">
        <div class="aic-msg-bubble">${thumbsHtml}${escapeHtml(m.content).replace(/\n/g, '<br>')}</div>
      </div>`;
  }

  function renderSingleAsstMsg(m, idx, isStreamingTarget = false) {
    const rawReason = String(m.fallbackReason || '').trim();
    const shortReason = rawReason.length > 72 ? `${rawReason.slice(0, 72)}…` : rawReason;
    const fallbackNote = m.fallbackFrom
      ? ` · 已从 ${escapeHtml(m.fallbackFrom)} 回退${shortReason ? `（原因：${escapeHtml(shortReason)}）` : ''}`
      : '';
    const webNote = m.webSearchNote ? ` · ${escapeHtml(m.webSearchNote)}` : '';
    const modelText = m.model ? `${escapeHtml(m.model === '@cf/google/gemma-3-12b-it' ? 'Workers AI · 识图' : m.provider === 'workers_ai' ? 'Workers AI' : m.model)}${fallbackNote}${webNote}` : '';
    const bodyHtml = m.content
      ? renderMarkdown(m.content)
      : '<div class="aic-typing" aria-label="生成中"><i></i><i></i><i></i></div>';
    const srcArr = Array.isArray(m.sources)
      ? m.sources.filter((s) => s && /^https?:\/\//i.test(String(s.url || ''))).slice(0, 6)
      : [];
    const sourcesHtml = srcArr.length > 0
      ? `<div class="aic-sources">` +
        `<span class="aic-sources-label">参考来源</span>` +
        srcArr
          .map((s) => `<a class="aic-source-link" href="${escapeHtml(s.url)}" target="_blank" rel="noopener noreferrer" title="${escapeHtml(s.url)}">${escapeHtml(s.title || s.url)} ↗</a>`)
          .join('') +
        `</div>`
      : '';
    const footHtml = m.content && !isStreamingTarget
      ? `${sourcesHtml}<div class="aic-msg-foot"><span class="aic-msg-meta"${rawReason ? ` title="${escapeHtml(rawReason)}"` : ''}>${modelText}</span><button type="button" class="aic-copy-msg" data-copy-msg="${idx}">复制</button></div>`
      : '';
    return `
      <div class="aic-msg is-asst"${isStreamingTarget ? ' data-streaming-asst="1"' : ''}>
        <div class="aic-msg-bubble">${bodyHtml}</div>
        ${footHtml}
      </div>`;
  }

  function renderMessages({ scrollToBottom = true } = {}) {
    if (!els.aicMessages) return;
    if (state.messages.length === 0) {
      els.aicMessages.innerHTML = `
        <div class="aic-welcome">
          <div class="aic-welcome-icon" aria-hidden="true">
            <svg viewBox="0 0 112 112" fill="none">
              <ellipse cx="56" cy="56" rx="44" ry="19" transform="rotate(-32 56 56)" stroke="#8fb3e8" stroke-opacity="0.45" stroke-width="1.6"/>
              <path d="M21 76c14 14 54-10 70-40" stroke="#8fb3e8" stroke-opacity="0.28" stroke-width="6" stroke-linecap="round"/>
              <ellipse cx="56" cy="56" rx="44" ry="19" transform="rotate(28 56 56)" stroke="currentColor" stroke-opacity="0.42" stroke-width="1.4"/>
              <ellipse cx="56" cy="56" rx="44" ry="16" stroke="currentColor" stroke-opacity="0.34" stroke-width="1.2"/>
              <circle cx="29" cy="36" r="4.5" fill="#9a8ce6" stroke="#cfe0ff" stroke-width="1.2"/>
              <circle cx="71" cy="24" r="3.8" fill="#8fb3e8" stroke="#cfe0ff" stroke-width="1.1"/>
              <circle cx="88" cy="65" r="4.2" fill="#62b6a5" stroke="#cfe0ff" stroke-width="1.2"/>
              <path d="M56 39l4.2 12.8L73 56l-12.8 4.2L56 73l-4.2-12.8L39 56l12.8-4.2L56 39Z" fill="#e5be7e" fill-opacity="0.88" stroke="#df866b" stroke-width="1.3" stroke-linejoin="round"/>
              <path d="M56 44l2.4 9.6L68 56l-9.6 2.4L56 68l-2.4-9.6L44 56l9.6-2.4L56 44Z" fill="#f7e6c4" fill-opacity="0.55"/>
            </svg>
          </div>
          <h3>有什么可以帮你？</h3>
          <p>默认纯净通用对话；开启下方「附带我的数据」可结合 D1 精确汇总分析。</p>
          <div class="aic-starter-grid">
            <button type="button" class="aic-starter-card" data-qscope="all" data-qprompt="结合我的数据，总结本月的消费预算进度和信号雷达重点。">
              <strong>今日概览</strong><span>预算进度 + 雷达要点</span>
            </button>
            <button type="button" class="aic-starter-card" data-qscope="portfolio" data-qprompt="我的资产配置和科技关联敞口有什么需要注意的风险红线？">
              <strong>风控检查</strong><span>红线与科技敞口</span>
            </button>
            <button type="button" class="aic-starter-card" data-qscope="life" data-qprompt="用 3 句话给我一个今天不焦虑的行动清单。">
              <strong>减负清单</strong><span>3 句话今日聚焦</span>
            </button>
            <button type="button" class="aic-starter-card" data-qscope="life" data-qprompt="帮我梳理最近闪念和周复盘里的关键主题。">
              <strong>复盘脉络</strong><span>闪念与周复盘归纳</span>
            </button>
          </div>
        </div>`;
      return;
    }
    const turns = groupMessagesIntoTurns(state.messages);
    const lastIdx = state.messages.length - 1;
    els.aicMessages.innerHTML = turns
      .map((turn) => {
        const userHtml = turn.user ? renderSingleUserMsg(turn.user) : '';
        const isStream = Boolean(state.streaming && turn.asstIdx === lastIdx);
        const asstHtml = turn.asst ? renderSingleAsstMsg(turn.asst, turn.asstIdx, isStream) : '';
        return `<div class="aic-turn">${userHtml}${asstHtml}</div>`;
      })
      .join('');
    if (scrollToBottom) els.aicMessages.scrollTop = els.aicMessages.scrollHeight;
  }

  function setStreaming(flag) {
    state.streaming = flag;
    if (els.aicSendBtn) els.aicSendBtn.hidden = flag;
    if (els.aicStopBtn) els.aicStopBtn.hidden = !flag;
    if (els.aicInput) els.aicInput.setAttribute('aria-busy', String(flag));
    syncImageControls();
  }

  const MAX_IMAGES = 2;
  const MAX_JPEG_BYTES = 1_250_000;

  function syncImageControls() {
    const hasImages = state.images.length > 0;
    const unavailable = state.streaming || state.preparingImages;
    syncPickerInputs();
    els.aicSendBtn.disabled = state.preparingImages;
    els.aicImageList.querySelectorAll('button').forEach((button) => { button.disabled = unavailable; });
    els.aicImageNote.hidden = !hasImages && !state.preparingImages;
    els.aicImageNote.textContent = state.preparingImages ? '正在压缩图片…' : '图片将随本轮发给当前模型分析，原图不存入云端历史。';
  }

  function renderChatImages() {
    els.aicImageList.replaceChildren();
    state.images.forEach((attachment, index) => {
      const tile = document.createElement('li');
      const img = document.createElement('img');
      img.alt = `待发送图片 ${index + 1}`;
      img.src = attachment.url;
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.dataset.removeImage = String(index);
      remove.setAttribute('aria-label', `移除图片 ${index + 1}`);
      remove.textContent = '×';
      tile.append(img, remove);
      els.aicImageList.append(tile);
    });
    els.aicImageList.hidden = !state.images.length;
    syncImageControls();
  }

  function isUrlInMessages(url) {
    return state.messages.some((m) => Array.isArray(m?.imageUrls) && m.imageUrls.includes(url));
  }

  function clearChatImages(revokeUrls = true) {
    state.imageEpoch++;
    state.preparingImages = false;
    if (revokeUrls) {
      for (const image of state.images) {
        if (!isUrlInMessages(image.url)) URL.revokeObjectURL(image.url);
      }
    }
    state.images = [];
    renderChatImages();
  }

  function readImageData(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result).split(',')[1]);
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(blob);
    });
  }

  function imagePreparationError(pickerCode, message) {
    return Object.assign(new Error(message), { pickerCode });
  }

  async function compressChatImage(file) {
    if (!/^(image\/(jpeg|png|webp|gif|avif|bmp|heic|heif))$/i.test(file.type) &&
      !(file.type === '' && /\.(jpe?g|png|webp|gif|avif|bmp|heic|heif)$/i.test(file.name))) {
      throw imagePreparationError('format', '请选择照片或截图（不支持 SVG 等矢量格式）');
    }
    if (file.size > 15_000_000) throw imagePreparationError('size', '原图超过 15 MB，请先缩小图片');
    const url = URL.createObjectURL(file);
    const image = new Image();
    const canvas = document.createElement('canvas');
    try {
      await new Promise((resolve, reject) => {
        image.onload = resolve;
        image.onerror = () => reject(imagePreparationError('decode', '手机无法读取该图片，请试试 JPG 或 PNG'));
        image.src = url;
      });
      if (!image.naturalWidth || !image.naturalHeight || image.naturalWidth * image.naturalHeight > 64_000_000) {
        throw imagePreparationError('dimensions', '原图尺寸过大，请先缩小图片');
      }
      const ctx = canvas.getContext('2d', { alpha: false });
      for (const [limit, quality] of [[1600, 0.84], [1400, 0.72], [1080, 0.64], [800, 0.55]]) {
        const scale = Math.min(1, limit / Math.max(image.naturalWidth, image.naturalHeight));
        canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
        canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
        const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
        if (blob?.type === 'image/jpeg' && blob.size <= MAX_JPEG_BYTES) {
          const data = await readImageData(blob);
          if (data) return { data, url: URL.createObjectURL(blob) };
        }
      }
      throw new Error('图片压缩失败，请选择较小的图片');
    } finally {
      URL.revokeObjectURL(url);
      canvas.width = canvas.height = 1;
    }
  }

  async function addChatImages(files) {
    if (!isUnlocked() || state.streaming || state.preparingImages || !files.length) return;
    const available = MAX_IMAGES - state.images.length;
    if (files.length > available) window.AiCore?.showGlobalToast?.('每次最多发送 2 张图片', true);
    const epoch = state.imageEpoch;
    let added = 0;
    state.preparingImages = true;
    syncImageControls();
    try {
      for (const file of files.slice(0, available)) {
        try {
          const attachment = await compressChatImage(file);
          if (epoch !== state.imageEpoch || !isUnlocked()) {
            URL.revokeObjectURL(attachment.url);
            return;
          }
          state.images.push(attachment);
          added++;
          recordPicker('chat', 'image_ready');
          renderChatImages();
        } catch (err) {
          if (epoch !== state.imageEpoch) return;
          recordPicker('chat', 'prepare_failed', { code: err.pickerCode || 'encode' });
          window.AiCore?.showGlobalToast?.(err.message || '无法添加图片', true);
        }
      }
    } finally {
      if (epoch === state.imageEpoch) {
        state.preparingImages = false;
        syncImageControls();
      }
    }
    return added;
  }

  async function sendChatMessage(text) {
    const pendingImages = state.images.slice();
    const images = pendingImages.map((attachment) => attachment.data);
    const clean = String(text || '').trim() || (images.length ? '请描述这张图片；如果有多张，请分开说明。' : '');
    if (!clean || state.streaming || state.preparingImages || !isUnlocked()) return;
    const model = els.aicModelSel?.value || state.config?.ai_chat_model || 'gemini-3.5-flash-lite';
    const attachData = Boolean(els.aicAttachData?.checked);
    const webSearch = Boolean(els.aicWebSearch?.checked);

    const draftText = els.aicInput?.value || '';
    const sentMsg = {
      role: 'user',
      content: clean,
      imageCount: images.length,
      imageUrls: pendingImages.map((attachment) => attachment.url),
    };
    state.messages.push(sentMsg);
    const asstMsg = { role: 'assistant', content: '', provider: '', model: '', fallbackFrom: '', fallbackReason: '', webSearchNote: '', sources: [] };
    state.messages.push(asstMsg);
    closePicker();
    setStreaming(true);
    renderMessages({ scrollToBottom: true });
    if (els.aicInput) {
      els.aicInput.value = '';
      autoSizeInput();
    }

    state.abortCtrl = new AbortController();

    let completed = false;
    try {
      if (images.length) recordPicker('chat', 'request', { count: images.length });
      const res = await fetch(`${apiBase()}/api/ai/chat`, {
        method: 'POST',
        headers: authHeaders(true),
        body: JSON.stringify({
          session_id: state.activeSessionId || undefined,
          message: clean,
          images: images.length ? images : undefined,
          model,
          attachData,
          contextScope: attachData ? state.contextScope : undefined,
          economy: state.config?.ai_chat_economy !== false,
          webSearch,
          stream: true,
        }),
        signal: state.abortCtrl.signal,
      });
      if (images.length) recordPicker('chat', 'response', { status: res.status });
      if (!res.ok || !res.body) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || `HTTP ${res.status}`);
      }
      const nextSid = res.headers.get('X-Chat-Session-Id');
      if (nextSid) state.activeSessionId = nextSid;

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buf = '';
      let curEvent = 'message';
      let streamFailed = false;
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        const lines = buf.split('\n');
        buf = lines.pop() || '';
        for (const rawLine of lines) {
          const line = rawLine.trim();
          if (line.startsWith('event:')) {
            curEvent = line.slice(6).trim();
          } else if (line.startsWith('data:')) {
            const payload = JSON.parse(line.slice(5).trim() || '{}');
            if (curEvent === 'meta') {
              asstMsg.provider = payload.provider || '';
              asstMsg.model = payload.model || '';
              asstMsg.fallbackFrom = payload.fallbackFrom || '';
              asstMsg.fallbackReason = payload.fallbackReason || '';
              asstMsg.webSearchNote = payload.webSearchNote || '';
              if (payload.dailyUsage) {
                if (state.config) state.config.dailyUsage = payload.dailyUsage;
                renderDailyUsagePill(payload.dailyUsage);
              }
              if (payload.fallbackReason && payload.fallbackFrom) {
                window.AiCore?.showGlobalToast?.(payload.fallbackReason);
              } else if (payload.webSearchNote) {
                window.AiCore?.showGlobalToast?.(payload.webSearchNote);
              }
            } else if (curEvent === 'delta') {
              asstMsg.content += payload.text || '';
              scheduleStreamPaint(asstMsg);
            } else if (curEvent === 'done') {
              completed = true;
              if (images.length) recordPicker('chat', 'done');
              cancelStreamPaint();
              state.streaming = false;
              asstMsg.provider = payload.provider || asstMsg.provider;
              asstMsg.model = payload.model || asstMsg.model;
              asstMsg.fallbackFrom = payload.fallbackFrom || asstMsg.fallbackFrom;
              asstMsg.fallbackReason = payload.fallbackReason || asstMsg.fallbackReason || '';
              asstMsg.webSearchNote = payload.webSearchNote || asstMsg.webSearchNote || '';
              if (Array.isArray(payload.sources)) asstMsg.sources = payload.sources;
              if (images.length) clearChatImages(false);
              if (payload.dailyUsage) {
                if (state.config) state.config.dailyUsage = payload.dailyUsage;
                renderDailyUsagePill(payload.dailyUsage);
              }
              renderMessages({ scrollToBottom: true });
            } else if (curEvent === 'error') {
              cancelStreamPaint();
              state.streaming = false;
              streamFailed = true;
              if (images.length) recordPicker('chat', 'ai_error');
              const errMsg = payload.error || '生成失败';
              asstMsg.content += `\n\n[错误] ${errMsg}`;
              window.AiCore?.showGlobalToast?.(errMsg, true);
              renderMessages({ scrollToBottom: true });
            }
          }
        }
      }
      if (!completed && !streamFailed) throw new Error('回复连接提前结束，请重试');
      loadSessions();
    } catch (err) {
      if (images.length) recordPicker('chat', err?.name === 'AbortError' ? 'aborted' : 'request_failed');
      cancelStreamPaint();
      state.streaming = false;
      if (err?.name === 'AbortError') {
        asstMsg.content += asstMsg.content ? '\n\n（已中止）' : '（已中止）';
      } else {
        const msg = err instanceof TypeError
          ? '网络连接失败，请检查线路或网络状态'
          : (err.message || '发送失败');
        asstMsg.content = `[错误] ${msg}`;
        window.AiCore?.showGlobalToast?.(msg, true);
      }
      renderMessages({ scrollToBottom: true });
    } finally {
      cancelStreamPaint();
      if (images.length && !completed && isUnlocked() && els.aicInput && !els.aicInput.value) {
        els.aicInput.value = draftText;
        autoSizeInput();
      }
      state.abortCtrl = null;
      setStreaming(false);
    }
  }

  // =========================================================================
  // Quick Capture (自然语言快记 -> 结构化预览 -> 一键入库)
  // =========================================================================

  function renderCapturePreview() {
    if (!els.aicCapturePreview) return;
    const p = state.capturePreview;
    if (!p) {
      els.aicCapturePreview.hidden = true;
      return;
    }
    const kindLabels = { expense: '消费记录', book: '书单', note: '闪念', feedback: '反馈' };
    const d = p.data || {};
    let fieldsHtml = '';
    if (p.kind === 'expense') {
      fieldsHtml = `
        <input id="qcp-title" value="${escapeHtml(d.title || '')}" placeholder="项目名称" />
        <div class="vault-form-grid-2">
          <input id="qcp-amount" type="number" step="0.01" value="${escapeHtml(String(d.amount || ''))}" placeholder="金额" />
          <input id="qcp-date" type="date" value="${escapeHtml(d.date || new Date().toISOString().slice(0, 10))}" />
        </div>
        <select id="qcp-cat">
          <option value="self_care" ${d.category === 'self_care' ? 'selected' : ''}>生活品质/爱自己</option>
          <option value="food" ${d.category === 'food' ? 'selected' : ''}>餐饮</option>
          <option value="transport" ${d.category === 'transport' ? 'selected' : ''}>交通</option>
          <option value="shopping" ${d.category === 'shopping' ? 'selected' : ''}>购物</option>
          <option value="fixed" ${d.category === 'fixed' ? 'selected' : ''}>固定支出</option>
          <option value="entertainment" ${d.category === 'entertainment' ? 'selected' : ''}>娱乐</option>
          <option value="other" ${d.category === 'other' ? 'selected' : ''}>其他</option>
        </select>
      `;
    } else if (p.kind === 'book') {
      fieldsHtml = `
        <input id="qcp-title" value="${escapeHtml(d.title || '')}" placeholder="书名" />
        <div class="vault-form-grid-2">
          <input id="qcp-author" value="${escapeHtml(d.author || '')}" placeholder="作者" />
          <select id="qcp-status">
            <option value="want" ${d.status === 'want' ? 'selected' : ''}>想读</option>
            <option value="reading" ${d.status === 'reading' ? 'selected' : ''}>在读</option>
            <option value="done" ${d.status === 'done' ? 'selected' : ''}>已读</option>
          </select>
        </div>
      `;
    } else if (p.kind === 'feedback') {
      fieldsHtml = `
        <select id="qcp-cat">
          <option value="bug" ${d.category === 'bug' ? 'selected' : ''}>Bug</option>
          <option value="ux" ${d.category === 'ux' ? 'selected' : ''}>体验优化</option>
          <option value="idea" ${d.category === 'idea' ? 'selected' : ''}>新想法</option>
        </select>
        <textarea id="qcp-content" rows="2">${escapeHtml(d.content || '')}</textarea>
      `;
    } else {
      fieldsHtml = `
        <select id="qcp-dim">
          <option value="growth_ai" ${d.dimension === 'growth_ai' ? 'selected' : ''}>发展&AI</option>
          <option value="wealth" ${d.dimension === 'wealth' ? 'selected' : ''}>财富</option>
          <option value="health" ${d.dimension === 'health' ? 'selected' : ''}>健康</option>
          <option value="relationship" ${d.dimension === 'relationship' ? 'selected' : ''}>亲密关系</option>
        </select>
        <textarea id="qcp-content" rows="2">${escapeHtml(d.content || '')}</textarea>
      `;
    }

    els.aicCapturePreview.hidden = false;
    els.aicCapturePreview.innerHTML = `
      <div class="qcp-head">
        <span class="radar-focus-badge">${kindLabels[p.kind] || '记录'}</span>
        <span class="qcp-model">${escapeHtml(state.captureMeta)}</span>
      </div>
      <div class="qcp-fields">${fieldsHtml}</div>
      <button type="button" class="pwa-primary-btn" id="qcp-confirm-btn">确认入库</button>
    `;
  }

  function syncCaptureImageControls() {
    if (!els.aicCapImageAdd || !els.aicCapImageList || !els.aicCapImageNote) return;
    const hasImages = state.captureImages.length > 0;
    syncPickerInputs();
    if (els.aicCaptureParseBtn) els.aicCaptureParseBtn.disabled = state.preparingCaptureImages || state.parsingCapture;
    els.aicCapImageList.querySelectorAll('button').forEach((btn) => { btn.disabled = state.preparingCaptureImages; });
    els.aicCapImageNote.hidden = !hasImages && !state.preparingCaptureImages;
    els.aicCapImageNote.textContent = state.preparingCaptureImages ? '正在压缩截图…' : '解析时仅用于当次识别，原图不会存入云端历史。';
  }

  function renderCaptureImages() {
    if (!els.aicCapImageList) return;
    els.aicCapImageList.replaceChildren();
    state.captureImages.forEach((attachment, index) => {
      const tile = document.createElement('li');
      const img = document.createElement('img');
      img.alt = `待解析截图 ${index + 1}`;
      img.src = attachment.url;
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.dataset.removeCapImage = String(index);
      remove.setAttribute('aria-label', `移除截图 ${index + 1}`);
      remove.textContent = '×';
      tile.append(img, remove);
      els.aicCapImageList.append(tile);
    });
    els.aicCapImageList.hidden = !state.captureImages.length;
    syncCaptureImageControls();
  }

  function clearCaptureImages() {
    state.captureImageEpoch++;
    state.preparingCaptureImages = false;
    for (const img of state.captureImages) URL.revokeObjectURL(img.url);
    state.captureImages = [];
    renderCaptureImages();
  }

  async function addCaptureImages(files) {
    if (!isUnlocked() || state.preparingCaptureImages || !files.length) return;
    const available = MAX_IMAGES - state.captureImages.length;
    if (files.length > available) window.AiCore?.showGlobalToast?.('每次最多上传 2 张截图', true);
    const epoch = state.captureImageEpoch;
    let added = 0;
    state.preparingCaptureImages = true;
    syncCaptureImageControls();
    try {
      for (const file of files.slice(0, available)) {
        try {
          const attachment = await compressChatImage(file);
          if (epoch !== state.captureImageEpoch || !isUnlocked()) {
            URL.revokeObjectURL(attachment.url);
            return;
          }
          state.captureImages.push(attachment);
          added++;
          recordPicker('capture', 'image_ready');
          renderCaptureImages();
        } catch (err) {
          if (epoch !== state.captureImageEpoch) return;
          recordPicker('capture', 'prepare_failed', { code: err.pickerCode || 'encode' });
          window.AiCore?.showGlobalToast?.(err.message || '无法添加截图', true);
        }
      }
    } finally {
      if (epoch === state.captureImageEpoch) {
        state.preparingCaptureImages = false;
        syncCaptureImageControls();
      }
    }
    return added;
  }

  async function handleQuickCaptureParse(e) {
    e.preventDefault();
    const text = (els.aicCaptureInput?.value || '').trim();
    const images = state.captureImages.map((img) => img.data);
    if (state.parsingCapture || ((!text && !images.length) || state.preparingCaptureImages || !isUnlocked())) {
      if (!text && !images.length && isUnlocked()) {
        window.AiCore?.showGlobalToast?.('请输入快记文字或上传小票/截图', true);
      }
      return;
    }
    state.parsingCapture = true;
    if (els.aicCaptureParseBtn) {
      els.aicCaptureParseBtn.disabled = true;
      els.aicCaptureParseBtn.textContent = images.length ? '识图解析中...' : '解析中...';
    }
    try {
      if (images.length) recordPicker('capture', 'request', { count: images.length });
      const res = await apiJson('/api/ai/quick-capture', {
        method: 'POST',
        body: JSON.stringify({
          text,
          images: images.length ? images : undefined,
        }),
      });
      if (images.length) recordPicker('capture', 'done');
      state.capturePreview = res.preview;
      state.captureMeta = res.provider === 'workers_ai' ? 'Workers AI' : res.model || '';
      if (res.dailyUsage) {
        if (state.config) state.config.dailyUsage = res.dailyUsage;
        renderDailyUsagePill(res.dailyUsage);
      }
      if (res.fallbackReason && res.fallbackFrom) {
        window.AiCore?.showGlobalToast?.(`已回退免费模型：${res.fallbackReason}`);
      }
      renderCapturePreview();
    } catch (err) {
      const msg = err instanceof TypeError
        ? '网络连接失败，请检查线路或网络状态'
        : (err.message || '解析失败');
      if (images.length) recordPicker('capture', 'request_failed', Number.isInteger(err.status) ? { status: err.status } : {});
      window.AiCore?.showGlobalToast?.(msg, true);
    } finally {
      state.parsingCapture = false;
      if (els.aicCaptureParseBtn) {
        els.aicCaptureParseBtn.disabled = state.preparingCaptureImages;
        els.aicCaptureParseBtn.textContent = 'AI 解析预览';
      }
    }
  }

  async function confirmCaptureSave() {
    const p = state.capturePreview;
    if (!p) return;
    const req = window.AiCore?.requestOrQueue;
    if (!req) return;
    try {
      if (p.kind === 'expense') {
        const title = $('qcp-title')?.value.trim();
        const amount = Number($('qcp-amount')?.value);
        const date = $('qcp-date')?.value || new Date().toISOString().slice(0, 10);
        const category = $('qcp-cat')?.value || 'other';
        if (!title || !Number.isFinite(amount) || amount <= 0) return;
        await req('/api/expenses', { method: 'POST', body: { id: `exp_${Date.now()}`, title, amount, date, category, note: '' } }, { label: '快记消费' });
      } else if (p.kind === 'book') {
        const title = $('qcp-title')?.value.trim();
        const author = $('qcp-author')?.value.trim() || '';
        const status = $('qcp-status')?.value || 'want';
        if (!title) return;
        await req('/api/books', { method: 'POST', body: { id: `bk_${Date.now()}`, title, author, status, rating: 0, note: '' } }, { label: '快记书单' });
      } else if (p.kind === 'feedback') {
        const content = $('qcp-content')?.value.trim();
        const category = $('qcp-cat')?.value || 'idea';
        if (!content) return;
        await req('/api/feedback', {
          method: 'POST',
          body: {
            id: `fb_${Date.now()}`,
            category,
            content,
            status: 'open',
            context_view: window.AiCore?.getCurrentContextLabel?.() || '快记',
            viewport: `${window.innerWidth}×${window.innerHeight}`,
            app_version: window.AiCore?.APP_VERSION || 'v28',
          },
        }, { label: '快记反馈' });
      } else {
        const content = $('qcp-content')?.value.trim();
        const dimension = $('qcp-dim')?.value || 'growth_ai';
        if (!content) return;
        await req('/api/notes', { method: 'POST', body: { id: `note_${Date.now()}`, dimension, content } }, { label: '快记闪念' });
      }
      state.capturePreview = null;
      if (els.aicCaptureInput) els.aicCaptureInput.value = '';
      clearCaptureImages();
      renderCapturePreview();
      window.AiCore?.showGlobalToast?.('快记已入库');
      window.dispatchEvent(new CustomEvent('aiweb:sync-flushed', { detail: { synced: 1, remaining: 0 } }));
    } catch (err) {
      window.AiCore?.showGlobalToast?.(err.message || '入库失败', true);
    }
  }

  function bindEvents() {
    if (els.btnAiFab) els.btnAiFab.addEventListener('click', () => openModal('chat'));
    if (els.aicClose) els.aicClose.addEventListener('click', () => closeModal(false));
    if (els.aicBackdrop) els.aicBackdrop.addEventListener('click', () => closeModal(false));
    if (els.aicGotoUnlock) {
      els.aicGotoUnlock.addEventListener('click', () => {
        closeModal(false);
        window.AppShell?.switchTab?.('vault');
      });
    }
    if (els.aicTabChat) {
      els.aicTabChat.addEventListener('click', () => { state.mode = 'chat'; closePicker(); renderModalAuth(); });
    }
    if (els.aicTabCapture) {
      els.aicTabCapture.addEventListener('click', () => { state.mode = 'capture'; closePicker(); renderModalAuth(); });
    }
    if (els.aicSessToggle) {
      els.aicSessToggle.addEventListener('click', () => {
        if (els.aicSessionsDrawer) els.aicSessionsDrawer.hidden = !els.aicSessionsDrawer.hidden;
      });
    }
    if (els.aicNewSession) {
      els.aicNewSession.addEventListener('click', startNewChatSession);
    }
    if (els.aicNewTop) {
      els.aicNewTop.addEventListener('click', startNewChatSession);
    }
    if (els.aicSessList) {
      els.aicSessList.addEventListener('click', async (e) => {
        const pick = e.target.closest('[data-pick-sess]');
        if (pick) { loadSessionMessages(pick.dataset.pickSess); return; }
        const del = e.target.closest('[data-del-sess]');
        if (del) {
          const sid = del.dataset.delSess;
          try {
            await apiJson(`/api/ai/sessions/${encodeURIComponent(sid)}`, { method: 'DELETE' });
            state.sessions = state.sessions.filter((s) => s.id !== sid);
            if (state.activeSessionId === sid) { state.activeSessionId = ''; state.messages = []; renderMessages(); }
            renderSessions();
          } catch (err) {
            window.AiCore?.showGlobalToast?.(err.message, true);
          }
        }
      });
    }
    if (els.aicModelSel) {
      els.aicModelSel.addEventListener('change', () => {
        if (isUnlocked()) {
          apiJson('/api/ai/config', { method: 'PUT', body: JSON.stringify({ ai_chat_model: els.aicModelSel.value }) })
            .then((r) => { state.config = r.config; syncSettingsUI(); })
            .catch(() => {});
        }
      });
    }
    window.addEventListener('focus', schedulePickerRecovery);
    els.aicPickerClose.addEventListener('click', () => {
      const opener = pickerMode === 'chat' ? els.aicImageAdd : els.aicCapImageAdd;
      closePicker();
      opener.focus({ preventScroll: true });
    });
    els.aicPickerDiagnostic.addEventListener('click', copyPickerDiagnostics);
    els.aicInlineCameraOpen.addEventListener('click', openInlineCamera);
    els.aicInlineCameraBack.addEventListener('click', () => closeInlineCamera({ returnToPicker: true }));
    els.aicInlineCameraShot.addEventListener('click', takeInlinePhoto);
    els.aicInlineCameraVideo.addEventListener('loadeddata', updateCameraReadiness);
    els.aicInlineCameraVideo.addEventListener('playing', updateCameraReadiness);
    window.addEventListener('pagehide', () => closeInlineCamera());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && els.aicInlineCameraVideo.srcObject) closeInlineCamera();
      if (!document.hidden) schedulePickerRecovery();
    });
    bindNativePicker(els.aicImageAdd, 'chat');
    bindNativePicker(els.aicCapImageAdd, 'capture');
    els.aicImageList.addEventListener('click', (e) => {
      const remove = e.target.closest('button[data-remove-image]');
      if (!remove || state.streaming || state.preparingImages) return;
      const [image] = state.images.splice(Number(remove.dataset.removeImage), 1);
      if (image && !isUrlInMessages(image.url)) URL.revokeObjectURL(image.url);
      renderChatImages();
    });
    if (els.aicForm) {
      els.aicForm.addEventListener('submit', (e) => {
        e.preventDefault();
        sendChatMessage(els.aicInput?.value || '');
      });
    }
    if (els.aicInput) {
      els.aicInput.addEventListener('input', autoSizeInput);
      els.aicInput.addEventListener('paste', (e) => {
        const items = [...(e.clipboardData?.items || [])];
        const files = items
          .filter((it) => it.kind === 'file' && it.type.startsWith('image/'))
          .map((it) => it.getAsFile())
          .filter(Boolean);
        if (files.length) {
          e.preventDefault();
          addChatImages(files);
        }
      });
      els.aicInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && e.keyCode !== 229) {
          e.preventDefault();
          sendChatMessage(els.aicInput.value);
        }
      });
    }
    if (els.aicStopBtn) {
      els.aicStopBtn.addEventListener('click', () => { state.abortCtrl?.abort?.(); });
    }
    if (els.aicAttachData) {
      els.aicAttachData.addEventListener('change', () => {
        const on = Boolean(els.aicAttachData.checked);
        if (els.aicCtxScopes) els.aicCtxScopes.hidden = !on;
        if (els.aicCtxPill) els.aicCtxPill.classList.toggle('is-on', on);
      });
    }
    if (els.aicWebSearch) {
      els.aicWebSearch.addEventListener('change', () => {
        if (els.aicWebPill) els.aicWebPill.classList.toggle('is-on', Boolean(els.aicWebSearch.checked));
      });
    }
    if (els.aicCtxScopes) {
      els.aicCtxScopes.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-ctx-scope]');
        if (!btn) return;
        state.contextScope = btn.dataset.ctxScope || 'portfolio';
        els.aicCtxScopes.querySelectorAll('[data-ctx-scope]').forEach((b) => b.classList.toggle('active', b === btn));
      });
    }
    if (els.aicCaptureExamples) {
      els.aicCaptureExamples.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-cap-ex]');
        if (!btn || !els.aicCaptureInput) return;
        els.aicCaptureInput.value = btn.dataset.capEx || '';
        els.aicCaptureInput.focus();
      });
    }
    window.addEventListener('aiweb:ai-usage-updated', (ev) => {
      if (ev?.detail) {
        if (state.config) state.config.dailyUsage = ev.detail;
        renderDailyUsagePill(ev.detail);
      }
    });
    if (els.aicMessages) {
      els.aicMessages.addEventListener('click', (e) => {
        const starter = e.target.closest('[data-qprompt]');
        if (starter) {
          if (state.images.length || state.preparingImages) {
            window.AiCore?.showGlobalToast?.('请先发送或移除图片，再使用快捷提问');
            return;
          }
          if (els.aicAttachData) els.aicAttachData.checked = true;
          if (els.aicCtxPill) els.aicCtxPill.classList.add('is-on');
          if (starter.dataset.qscope) {
            state.contextScope = starter.dataset.qscope;
            if (els.aicCtxScopes) {
              els.aicCtxScopes.hidden = false;
              els.aicCtxScopes.querySelectorAll('[data-ctx-scope]').forEach((x) => x.classList.toggle('active', x.dataset.ctxScope === state.contextScope));
            }
          }
          sendChatMessage(starter.dataset.qprompt);
          return;
        }
        const copyWhole = e.target.closest('[data-copy-msg]');
        if (copyWhole) {
          const msg = state.messages[Number(copyWhole.dataset.copyMsg)];
          if (msg?.content && navigator.clipboard?.writeText) {
            navigator.clipboard.writeText(msg.content).then(() => {
              window.AiCore?.showGlobalToast?.('已复制回复');
            }).catch(() => {});
          }
          return;
        }
        const cp = e.target.closest('.md-copy-btn');
        if (!cp) return;
        const pre = cp.closest('.md-code-wrap')?.querySelector('code');
        if (pre && navigator.clipboard?.writeText) {
          navigator.clipboard.writeText(pre.textContent || '').then(() => {
            window.AiCore?.showGlobalToast?.('已复制代码');
          }).catch(() => {});
        }
      });
    }
    if (els.aicCaptureForm) els.aicCaptureForm.addEventListener('submit', handleQuickCaptureParse);
    if (els.aicCapImageList) {
      els.aicCapImageList.addEventListener('click', (e) => {
        const remove = e.target.closest('button[data-remove-cap-image]');
        if (!remove || state.preparingCaptureImages) return;
        const [img] = state.captureImages.splice(Number(remove.dataset.removeCapImage), 1);
        if (img) URL.revokeObjectURL(img.url);
        renderCaptureImages();
      });
    }
    if (els.aicCaptureInput) {
      els.aicCaptureInput.addEventListener('paste', (e) => {
        const items = [...(e.clipboardData?.items || [])];
        const files = items
          .filter((it) => it.kind === 'file' && it.type.startsWith('image/'))
          .map((it) => it.getAsFile())
          .filter(Boolean);
        if (files.length) {
          e.preventDefault();
          addCaptureImages(files);
        }
      });
    }
    if (els.aicCapturePreview) {
      els.aicCapturePreview.addEventListener('click', (e) => {
        if (e.target.closest('#qcp-confirm-btn')) confirmCaptureSave();
      });
    }

    // Settings AI Dual Switches
    els.aiDefaultWebSearch?.addEventListener('change', () => {
      try {
        localStorage.setItem(STORAGE_WEB_SEARCH_DEFAULT, els.aiDefaultWebSearch.checked ? '1' : '0');
        window.AiCore?.showGlobalToast?.('联网搜索默认值已保存到本机');
      } catch (_) {
        window.AiCore?.showGlobalToast?.('无法保存联网搜索默认值', true);
      }
      applyDefaultWebSearch();
    });
    window.addEventListener('storage', (event) => {
      if (event.key === STORAGE_WEB_SEARCH_DEFAULT || event.key === null) {
        if (els.aiDefaultWebSearch) els.aiDefaultWebSearch.checked = getDefaultWebSearch();
      }
    });
    if (els.btnAiRefreshModels) {
      els.btnAiRefreshModels.addEventListener('click', async () => {
        els.btnAiRefreshModels.disabled = true;
        els.btnAiRefreshModels.textContent = '拉取中...';
        await loadConfigAndModels(true);
        els.btnAiRefreshModels.disabled = false;
        els.btnAiRefreshModels.textContent = '刷新模型';
        window.AiCore?.showGlobalToast?.(`已刷新 ${state.models.length} 个可用模型`);
      });
    }
    if (els.aiBgExternalChk) {
      els.aiBgExternalChk.addEventListener('change', () => {
        if (els.aiBgModelRow) els.aiBgModelRow.hidden = !els.aiBgExternalChk.checked;
      });
    }
    if (els.btnAiSaveConfig) els.btnAiSaveConfig.addEventListener('click', saveSettingsConfig);
    if (els.btnAiTestConn) els.btnAiTestConn.addEventListener('click', testConnectivity);

    window.addEventListener('aiweb:vault-auth-changed', () => {
      syncSettingsVisibility();
      if (state.open) renderModalAuth();
      if (!isUnlocked()) {
        state.abortCtrl?.abort();
        resetKeyboardFallback();
        closePicker();
        pickerEvents.length = 0;
        clearChatImages();
        clearCaptureImages();
        revokeMessageImages();
        state.config = null;
        state.sessions = [];
        state.messages = [];
      }
    });
  }

  function init() {
    if (state.initialized) return;
    state.initialized = true;
    cacheEls();
    applyDefaultWebSearch();
    bindEvents();
    bindChatViewport();
    syncSettingsVisibility();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  window.AiChatApp = {
    openModal,
    closeModal,
    syncSettingsVisibility,
    loadConfigAndModels,
  };
})();
