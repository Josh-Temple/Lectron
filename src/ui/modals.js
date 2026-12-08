import { OVERDRIVE_BREAKTHROUGHS } from '../data/anomalies.js';
import { isCoreAllowedInBuild } from '../data/achievements.js';
import { renderIcon } from './icons.js';
import { buildActiveCoreCardHtml } from './loadout.js';
import { BOSS_MODS, TACTICAL_ANOMALIES, TACTICAL_BOSSES } from '../data/anomalies.js';
import { OVERDRIVE_RELICS, TACTICAL_RELICS, relicIcon, roleBadgeHtml } from '../data/relics.js';
import { CORE_MAP, QUANTUM_CORES, normalizeCoreId } from '../data/cores.js';
import { clampAscension } from '../data/ascension.js';
import { getDailyConfig } from '../core/daily.js';
import { ENABLE_DAILY_RUN } from '../config.js';
import { hasCoreSelectionUnlocked, isCoreUnlocked, isOfficialRun, recordDailyResult, recordRunFinished } from '../core/meta.js';
import {
  buildScoreSubmitPayload,
  fetchRanking,
  getLocalCoreBest,
  getOrCreateClientUuid,
  isNewCoreBestScore,
  loadSavedNickname,
  submitScore,
  validateNickname
} from '../net/ranking.js';
import {
  TUNING_SCHEMA,
  calcOverdriveTarget,
  defaultTuning,
  formatBestStage,
  isTuningCustom,
  validateTuning
} from '../data/config.js';
import {
  clearRunSave,
  commitBestRecords,
  curInv,
  formatScore,
  maxSlots,
  relicCatalog,
  savePreferences,
  saveRunState,
  shouldAutosaveStage
} from '../core/state.js';
import { acquireRelic } from '../core/economy.js';
import { enterTacticalRoute } from '../core/tactical.js';
import { startStage } from '../core/simulation.js';
import { buildSharePayload } from './share.js';
import { shareOrDownloadResultCard } from '../render/shareCard.js';

export function createModals({
  game,
  platform,
  doc,
  win,
  audio,
  bgm,
  i18n,
  debugEnabled,
  reducedMotion,
  showToast,
  pulseCoin,
  updateUI,
  renderShop,
  closeLoadoutSheet,
  onLanguageChanged,
  syncTitleBg
}) {
  const t = (key, params) => i18n.t(key, params);
  let codexTab = 'relics';
  let inspectedCoreId = null;

  function syncPreferencesUI() {
    doc.getElementById('prefNumbers').checked = game.preferences.numbers;
    doc.getElementById('prefMotion').checked = game.preferences.reduceMotion;
    const prefMute = doc.getElementById('prefMute');
    if (prefMute) prefMute.checked = audio.muted;
    const spd = Number(game.preferences.gameSpeed) || 1;
    for (const [bid, v] of [['btnSpeed1', 1], ['btnSpeed15', 1.5], ['btnSpeed2', 2]]) {
      const b = doc.getElementById(bid);
      if (b) {
        b.classList.toggle('active-lang', spd === v);
        b.setAttribute('aria-pressed', String(spd === v));
      }
    }
    doc.getElementById('btnMute').innerHTML = renderIcon(audio.muted ? 'sound_off' : 'sound_on', { size: 15 });
    doc.getElementById('btnMute').setAttribute('aria-pressed', String(audio.muted));
    doc.body.classList.toggle('reduce-motion', reducedMotion());
    doc.body.classList.toggle('reduced-motion', reducedMotion());
    syncTitleBg?.();
    const bgmVol = game.preferences.bgmVolume ?? 55;
    const sfxVol = game.preferences.sfxVolume ?? 85;
    const bgmInput = doc.getElementById('prefBgmVol');
    const sfxInput = doc.getElementById('prefSfxVol');
    if (bgmInput) bgmInput.value = String(bgmVol);
    if (sfxInput) sfxInput.value = String(sfxVol);
    const bgmVal = doc.getElementById('valBgmVol');
    const sfxVal = doc.getElementById('valSfxVol');
    if (bgmVal) bgmVal.textContent = `${bgmVol}%`;
    if (sfxVal) sfxVal.textContent = `${sfxVol}%`;
    audio.setSfxVolume?.(sfxVol);
    bgm?.setVolume?.(bgmVol);
    const winMode = game.preferences.windowMode || 'windowed';
    for (const [id, m] of [['btnWinWindowed', 'windowed'], ['btnWinBorderless', 'borderless'], ['btnWinFullscreen', 'fullscreen']]) {
      const el = doc.getElementById(id);
      if (el) {
        el.classList.toggle('active-lang', winMode === m);
        el.setAttribute('aria-pressed', String(winMode === m));
      }
    }
    const uiScale = Number(game.preferences.uiScale) || 100;
    for (const sc of [90, 100, 110, 125]) {
      const el = doc.getElementById('btnScale' + sc);
      if (el) {
        el.classList.toggle('active-lang', uiScale === sc);
        el.setAttribute('aria-pressed', String(uiScale === sc));
      }
    }
    const lang = i18n.getLang();
    const btnJa = doc.getElementById('btnLangJa');
    const btnEn = doc.getElementById('btnLangEn');
    if (btnJa) {
      btnJa.classList.toggle('active-lang', lang === 'ja');
      btnJa.setAttribute('aria-pressed', String(lang === 'ja'));
    }
    if (btnEn) {
      btnEn.classList.toggle('active-lang', lang === 'en');
      btnEn.setAttribute('aria-pressed', String(lang === 'en'));
    }
    const btnTitleJa = doc.getElementById('btnTitleLangJa');
    const btnTitleEn = doc.getElementById('btnTitleLangEn');
    if (btnTitleJa) {
      btnTitleJa.classList.toggle('active-lang', lang === 'ja');
      btnTitleJa.setAttribute('aria-pressed', String(lang === 'ja'));
    }
    if (btnTitleEn) {
      btnTitleEn.classList.toggle('active-lang', lang === 'en');
      btnTitleEn.setAttribute('aria-pressed', String(lang === 'en'));
    }
    const btnTitleZh = doc.getElementById('btnTitleLangZh');
    if (btnTitleZh) {
      btnTitleZh.hidden = true;
      btnTitleZh.classList.toggle('active-lang', lang === 'zh-CN');
      btnTitleZh.setAttribute('aria-pressed', String(lang === 'zh-CN'));
    }
    const btnLangZh = doc.getElementById('btnLangZh');
    if (btnLangZh) {
      btnLangZh.hidden = true;
      btnLangZh.classList.toggle('active-lang', lang === 'zh-CN');
      btnLangZh.setAttribute('aria-pressed', String(lang === 'zh-CN'));
    }
  }

  function saveOrWarn() {
    if (!savePreferences(game)) showToast(t('toast.prefSaveFailed'), '#ffb020');
  }

  function syncTuningUI() {
    const ct = game.customTuning;
    doc.getElementById('trTacSlots').value = ct.tacSlots;
    doc.getElementById('tvTacSlots').textContent = ct.tacSlots;
    const trRng = doc.getElementById('trTacRange');
    const tvRng = doc.getElementById('tvTacRange');
    if (trRng && tvRng) {
      trRng.value = ct.tacRange ?? 4;
      tvRng.textContent = Number(ct.tacRange) <= 0 ? '∞' : String(ct.tacRange ?? 4);
    }
    doc.getElementById('trOdSlots').value = ct.odSlots;
    doc.getElementById('tvOdSlots').textContent = ct.odSlots;
    doc.getElementById('trCurve').value = ct.odCurve;
    doc.getElementById('tvCurve').textContent = ct.odCurve + 'x';
    doc.getElementById('trProb').value = ct.probMult;
    doc.getElementById('tvProb').textContent = ct.probMult.toFixed(1) + 'x';
    doc.getElementById('trSpeed').value = ct.speedMult;
    doc.getElementById('tvSpeed').textContent = ct.speedMult.toFixed(1) + 'x';
    doc.getElementById('trAssist').value = ct.assistRate;
    doc.getElementById('tvAssist').textContent = ct.assistRate + '%';
    doc.getElementById('trInitLv').value = ct.initBurstLv;
    doc.getElementById('trLvInc').value = ct.refillLvInc;
    doc.getElementById('tvLv').textContent = t('custom.lvLabel', { init: ct.initBurstLv, inc: ct.refillLvInc });
    doc.getElementById('jsonBox').value = JSON.stringify(ct, null, 2);
    const statusEl = doc.getElementById('customRunStatus');
    if (statusEl) {
      statusEl.textContent = game.state.isCustomRun ? t('custom.statusCustom') : t('custom.statusOfficial');
      statusEl.classList.toggle('is-custom', game.state.isCustomRun);
    }
  }

  function afterCustomDraftChange() {
    // Only live-apply into active run if this run is ALREADY a custom run;
    // official runs are strictly isolated until explicit user confirmation.
    if (game.state.isCustomRun) {
      Object.assign(game.tuning, defaultTuning(), game.customTuning);
      if (game.mode === 'overdrive') game.state.targetScore = calcOverdriveTarget(game.state.stage, game.tuning.odCurve);
      if (shouldAutosaveStage(game)) saveRunState(game, game.mode === 'tactical' && game.tacticalRoute?.phase !== 'stage' ? 'route' : 'stage');
    }
    syncTuningUI();
    updateUI();
  }

  function resetPreferences() {
    Object.assign(game.customTuning, defaultTuning());
    game.preferences.numbers = false;
    game.preferences.reduceMotion = false;
    game.preferences.bgmVolume = 55;
    game.preferences.sfxVolume = 85;
    game.preferences.gameSpeed = 1;
    game.preferences.windowMode = 'windowed';
    game.preferences.uiScale = 100;
    platform?.applyUiScale?.(100);
    if (platform?.isDesktop) platform.setWindowMode('windowed');
    audio.muted = false;
    syncPreferencesUI();
    afterCustomDraftChange();
    saveOrWarn();
  }

  function setLanguage(lang) {
    const next = i18n.setLang(lang);
    game.preferences.lang = next;
    syncPreferencesUI();
    onLanguageChanged();
    saveOrWarn();
  }

  function toggleMute() {
    audio.muted = !audio.muted;
    bgm?.sync?.();
    syncPreferencesUI();
    if (!audio.muted) audio.mechClick('equip');
    saveOrWarn();
  }

  const CRT_OFF_MS = 215;
  const CRT_ON_MS = 240;
  const CRT_MODAL_IDS = new Set(['helpOverlay', 'tuneOverlay', 'customOverlay', 'codexOverlay', 'rankingOverlay', 'confirmOverlay']);
  let crtBusy = false;
  let pendingConfirmCb = null;

  function canAnimateCrt(opts = {}) {
    if (reducedMotion()) return false;
    if (opts.animate === true) return true;
    if (opts.animate === false || opts.immediate === true) return false;
    return typeof win.getComputedStyle === 'function';
  }

  function fireTitleCrtBeam() {
    const beam = doc.getElementById('crtBeam');
    const dot = doc.getElementById('crtDot');
    if (beam) {
      beam.classList?.remove('fire-classic');
      void beam.offsetWidth;
      beam.classList?.add('fire-classic');
    }
    if (dot) {
      dot.classList?.remove('fire-classic');
      void dot.offsetWidth;
      dot.classList?.add('fire-classic');
    }
  }

  function runTitleCrtSwap(onSwap, opts = {}) {
    const shell = doc.getElementById('titleShell');
    const mainView = doc.getElementById('titleMainView');
    const setupView = doc.getElementById('titleSetupView');
    if (!canAnimateCrt(opts) || !shell || !mainView || !setupView) {
      onSwap();
      return;
    }
    if (crtBusy) return;
    crtBusy = true;
    const activeView = mainView.hidden ? setupView : mainView;
    shell.classList?.add('crt-busy');
    activeView.classList?.remove('crt-off-classic', 'crt-on-classic');
    void activeView.offsetWidth;
    activeView.classList?.add('crt-off-classic');
    fireTitleCrtBeam();
    audio.crtSwitch?.('off');

    win.setTimeout(() => {
      activeView.classList?.remove('crt-off-classic');
      onSwap();
      const nextView = mainView.hidden ? setupView : mainView;
      nextView.classList?.remove('crt-off-classic', 'crt-on-classic');
      void nextView.offsetWidth;
      nextView.classList?.add('crt-on-classic');
      audio.crtSwitch?.('on');
      win.setTimeout(() => {
        nextView.classList?.remove('crt-on-classic');
        shell.classList?.remove('crt-busy');
        crtBusy = false;
      }, CRT_ON_MS + 10);
    }, CRT_OFF_MS);
  }

  function animateModalOpen(overlayEl, opts = {}) {
    if (!overlayEl) return;
    const modalEl = overlayEl.querySelector?.('.modal');
    if (!modalEl) return;
    modalEl.classList?.remove('crt-off-classic', 'crt-on-classic');
    if (canAnimateCrt(opts)) {
      void modalEl.offsetWidth;
      modalEl.classList?.add('crt-on-classic');
      audio.crtSwitch?.('on');
    }
  }

  function openConfirmModal({ title, message, confirmLabel, cancelLabel, onConfirm, animate } = {}) {
    const ov = doc.getElementById('confirmOverlay');
    if (!ov) {
      onConfirm?.();
      return;
    }
    pendingConfirmCb = typeof onConfirm === 'function' ? onConfirm : null;
    const titleEl = doc.getElementById('confirmTitle');
    const bodyEl = doc.getElementById('confirmBody');
    const okBtn = doc.getElementById('btnConfirmOk');
    const cancelBtn = doc.getElementById('btnConfirmCancel');
    if (titleEl) titleEl.textContent = title || t('confirm.overwriteTitle');
    if (bodyEl) bodyEl.textContent = message || t('title.confirmOverwrite');
    if (okBtn) okBtn.textContent = confirmLabel || t('confirm.startNewBtn');
    if (cancelBtn) cancelBtn.textContent = cancelLabel || t('confirm.cancelBtn');
    ov.classList.add('open');
    animateModalOpen(ov, { animate });
    cancelBtn?.focus?.();
  }

  function confirmModalCancel(opts = {}) {
    pendingConfirmCb = null;
    closeModal('confirmOverlay', opts);
  }

  function confirmModalAccept(opts = {}) {
    const cb = pendingConfirmCb;
    pendingConfirmCb = null;
    closeModal('confirmOverlay', { immediate: true, ...opts });
    if (cb) cb();
  }

  function renderHelpActiveCore() {
    const card = doc.getElementById('helpActiveCore');
    if (!card) return;
    const inTitle = doc.getElementById('titleOverlay')?.classList.contains('open');
    const cid = normalizeCoreId(game.state.coreId);
    card.innerHTML = buildActiveCoreCardHtml(cid, t);
    card.hidden = Boolean(inTitle && !game.hasActiveRun);
  }

  function openHelp() {
    closeLoadoutSheet();
    renderHelpActiveCore();
    audio.mechClick('equip');
    const helpOv = doc.getElementById('helpOverlay');
    helpOv.classList.add('open');
    animateModalOpen(helpOv);
    doc.getElementById('btnHelpClose').focus();
  }

  const modalCloseTimers = new Map();
  let rankingReqSeq = 0;

  function closeModal(id, opts = {}) {
    const el = doc.getElementById(id);
    if (!el) return;
    if (modalCloseTimers.has(id)) {
      win.clearTimeout?.(modalCloseTimers.get(id));
      modalCloseTimers.delete(id);
    }
    const finishClose = () => {
      modalCloseTimers.delete(id);
      el.classList.remove('open');
      const modalEl = el.querySelector?.('.modal');
      modalEl?.classList?.remove('crt-off-classic', 'crt-on-classic');
      if (id === 'customOverlay') {
        game.state.peekMode = false;
        el.classList.remove('peek-mode');
        doc.getElementById('btnPeek').classList.remove('active-peek');
        if (el.contains(doc.activeElement)) doc.getElementById('btnTune').focus();
      } else if (id === 'tuneOverlay') {
        if (el.contains(doc.activeElement)) doc.getElementById('btnTune').focus();
      } else if (id === 'helpOverlay') {
        if (el.contains(doc.activeElement)) doc.getElementById('btnHelp').focus();
      }
    };
    const modalEl = el.querySelector?.('.modal');
    if (CRT_MODAL_IDS.has(id) && el.classList.contains('open') && modalEl && canAnimateCrt(opts)) {
      modalEl.classList?.remove('crt-on-classic', 'crt-off-classic');
      void modalEl.offsetWidth;
      modalEl.classList?.add('crt-off-classic');
      audio.crtSwitch?.('off');
      modalCloseTimers.set(id, win.setTimeout(finishClose, CRT_OFF_MS));
      return;
    }
    finishClose();
  }

  function openTuning() {
    closeLoadoutSheet();
    syncPreferencesUI();
    audio.mechClick('equip');
    const tuneOv = doc.getElementById('tuneOverlay');
    tuneOv.classList.add('open');
    animateModalOpen(tuneOv);
    doc.getElementById('btnSettingsClose')?.focus();
  }

  function openCustomRules() {
    closeModal('tuneOverlay');
    closeLoadoutSheet();
    syncTuningUI();
    audio.mechClick('equip');
    const customOv = doc.getElementById('customOverlay');
    customOv.classList.add('open');
    animateModalOpen(customOv);
    doc.getElementById('btnPeek').focus();
  }

  function toggleTunePeek() {
    game.state.peekMode = !game.state.peekMode;
    doc.getElementById('customOverlay').classList.toggle('peek-mode', game.state.peekMode);
    doc.getElementById('btnPeek').classList.toggle('active-peek', game.state.peekMode);
  }

  function applyTune() {
    const raw = Object.fromEntries(Object.entries(TUNING_SCHEMA).map(([key, v]) => [key, doc.getElementById(v[4]).value]));
    Object.assign(game.customTuning, validateTuning(raw).values);
    afterCustomDraftChange();
    saveOrWarn();
  }

  function resetCustomTuning() {
    Object.assign(game.customTuning, defaultTuning());
    afterCustomDraftChange();
    saveOrWarn();
    showToast(t('toast.customResetDefault'), '#00e5ff');
  }

  function applyCustomToCurrentRun() {
    const customActive = isTuningCustom(game.customTuning);
    Object.assign(game.tuning, defaultTuning(), game.customTuning);
    if (customActive) game.state.isCustomRun = true;
    if (game.mode === 'overdrive') {
      game.state.targetScore = calcOverdriveTarget(game.state.stage, game.tuning.odCurve);
    }
    syncTuningUI();
    updateUI();
    if (!game.state.runOver) {
      const phase = doc.getElementById('shopOverlay').classList.contains('open')
        ? 'shop'
        : (game.mode === 'tactical' && game.tacticalRoute?.phase !== 'stage' ? 'route' : 'stage');
      saveRunState(game, phase);
    }
    closeModal('customOverlay');
    showToast(t('toast.customAppliedCurrent'), '#ffb020');
  }

  function startCustomRun() {
    clearRunSave(game);
    closeModal('resultOverlay');
    closeModal('shopOverlay');
    closeModal('customOverlay');
    closeModal('breakthroughOverlay');
    closeModal('relicDraftOverlay');
    closeModal('titleOverlay');
    game.hasActiveRun = true;
    closeLoadoutSheet();
    audio.mechClick('equip');
    startStage(game, true, { custom: true });
    if (game.state.isCustomRun) showToast(t('toast.customStartedNew'), '#ffb020');
  }

  function exportTuneJson() {
    doc.getElementById('jsonBox').value = JSON.stringify(game.customTuning, null, 2);
    showToast(t('toast.jsonExported'), '#00e5ff');
  }

  function importTuneJson() {
    let obj;
    try { obj = JSON.parse(doc.getElementById('jsonBox').value); }
    catch (_) { showToast(t('toast.jsonSyntaxErr'), '#ff2e7e'); return; }
    const result = validateTuning(obj);
    if (result.invalidRoot) { showToast(t('toast.jsonRootErr'), '#ff2e7e'); return; }
    Object.assign(game.customTuning, result.values);
    afterCustomDraftChange();
    const parts = [
      result.ignored.length ? t('toast.jsonIgnored', { n: result.ignored.length }) : '',
      result.adjusted.length ? t('toast.jsonAdjusted', { n: result.adjusted.length }) : ''
    ].filter(Boolean);
    const detail = parts.length ? ` (${parts.join(' / ')})` : '';
    const saved = savePreferences(game);
    const saveNote = saved ? '' : t('toast.jsonUnsaved');
    showToast(t('toast.jsonApplied', { detail, saveNote }), detail || !saved ? '#ffb020' : '#00e58b');
  }

  function runTagLabel() {
    const { isCustomRun, isDebugUsed, isSeededRun } = game.state;
    if (isCustomRun && isDebugUsed) return 'CUSTOM · DEV';
    if (isDebugUsed) return 'DEV';
    if (isCustomRun) return 'CUSTOM';
    if (isSeededRun) return 'SEEDED';
    return '';
  }

  function setTitleStep(step = 'main') {
    const mainView = doc.getElementById('titleMainView');
    const setupView = doc.getElementById('titleSetupView');
    const shell = doc.getElementById('titleShell');
    const isSetup = step === 'setup';
    if (mainView) mainView.hidden = isSetup;
    if (setupView) setupView.hidden = !isSetup;
    if (shell) shell.classList.toggle('is-setup', isSetup);
  }

  function openTitleSetup(mode, opts = {}) {
    inspectedCoreId = null;
    if (mode === 'overdrive' || mode === 'tactical') {
      game.setupMode = mode;
    } else if (!game.setupMode) {
      game.setupMode = 'overdrive';
    }
    audio.mechClick('equip');
    runTitleCrtSwap(() => {
      renderTitleScreen();
      setTitleStep('setup');
    }, opts);
  }

  function selectSetupMode(mode) {
    game.setupMode = mode === 'tactical' ? 'tactical' : 'overdrive';
    audio.mechClick('equip');
    renderTitleScreen();
  }

  function closeTitleSetup(opts = {}) {
    audio.mechClick('equip');
    runTitleCrtSwap(() => {
      setTitleStep('main');
    }, opts);
  }

  function renderTitleScreen() {
    const contWrap = doc.getElementById('titleContinueWrap');
    if (!contWrap) return;
    const hasActive = !!game.hasActiveRun && !game.state.runOver;
    contWrap.hidden = !hasActive;
    const shell = doc.getElementById('titleShell');
    if (shell) shell.classList.toggle('has-continue', hasActive);
    if (hasActive) {
      const st = game.state;
      const area = Math.floor((st.stage - 1) / 3) + 1;
      const sub = ((st.stage - 1) % 3) + 1;
      const stageDisp = game.mode === 'tactical'
        ? t('hud.stageTac', { num: String(st.stage).padStart(2, '0') })
        : t('hud.stageOvd', { area, sub });
      const metaEl = doc.getElementById('titleContinueMeta');
      if (metaEl) metaEl.textContent = t('title.continueMeta', { mode: game.mode.toUpperCase(), stage: stageDisp });
      const badgeEl = doc.getElementById('titleContinueBadge');
      if (badgeEl) {
        const tag = runTagLabel();
        badgeEl.hidden = !tag;
        badgeEl.textContent = tag;
        badgeEl.className = st.isDebugUsed ? 'tag-chip dev-badge' : 'tag-chip custom-badge';
      }
    }

    const tacBest = game.records.tactical;
    const ovdBest = game.records.overdrive;
    const tacEl = doc.getElementById('titleBestTac');
    if (tacEl) {
      if (tacBest && tacBest.stage > 0) {
        const stDisp = t('hud.stageTac', { num: String(tacBest.stage).padStart(2, '0') });
        tacEl.textContent = t('title.bestTac', { stage: stDisp, chain: tacBest.chain });
      } else {
        tacEl.textContent = t('title.bestNone');
      }
    }
    const ovdEl = doc.getElementById('titleBestOvd');
    if (ovdEl) {
      if (ovdBest && ovdBest.stage > 0) {
        const area = Math.floor((ovdBest.stage - 1) / 3) + 1;
        const sub = ((ovdBest.stage - 1) % 3) + 1;
        const stDisp = t('hud.stageOvd', { area, sub });
        ovdEl.textContent = t('title.bestOvd', { stage: stDisp, score: formatScore(ovdBest.score) });
      } else {
        ovdEl.textContent = t('title.bestNone');
      }
    }

    const setupMode = game.setupMode === 'tactical' ? 'tactical' : 'overdrive';
    const segOvd = doc.getElementById('btnSetupModeOvd');
    const segTac = doc.getElementById('btnSetupModeTac');
    if (segOvd) {
      segOvd.classList.toggle('is-active', setupMode === 'overdrive');
      segOvd.setAttribute('aria-selected', String(setupMode === 'overdrive'));
    }
    if (segTac) {
      segTac.classList.toggle('is-active', setupMode === 'tactical');
      segTac.setAttribute('aria-selected', String(setupMode === 'tactical'));
    }

    const coreSelectionOpen = hasCoreSelectionUnlocked(game);
    const coreBox = doc.getElementById('titleCoreBox');
    const coreList = doc.getElementById('titleCoreList');
    if (!coreSelectionOpen || !isCoreUnlocked(game, game.selectedCoreId)) game.selectedCoreId = 'standard';
    if (!coreSelectionOpen) inspectedCoreId = null;
    if (coreBox) coreBox.hidden = !coreSelectionOpen;
    if (coreList) {
      coreList.innerHTML = '';
      const visibleCores = coreSelectionOpen ? QUANTUM_CORES : QUANTUM_CORES.filter(c => c.id === 'standard');
      for (const core of visibleCores) {
        const unlocked = isCoreUnlocked(game, core.id) && isCoreAllowedInBuild(core.id, platform?.buildTarget);
        const prog = core.progress(game.meta);
        const btn = doc.createElement('button');
        btn.type = 'button';
        btn.className = 'core-chip core-tile' +
          (game.selectedCoreId === core.id ? ' selected' : '') +
          (!unlocked ? ' locked' : '') +
          (!unlocked && inspectedCoreId === core.id ? ' inspecting' : '');
        btn.setAttribute('data-core-id', core.id);
        const coreLabel = t(`core.${core.id}.name`);
        const ariaLabel = unlocked
          ? coreLabel
          : `${coreLabel} - ${t('codex.locked', { cur: prog.current, tgt: prog.target })}`;
        btn.setAttribute('aria-label', ariaLabel);
        btn.setAttribute('title', ariaLabel);
        btn.setAttribute('role', 'radio');
        btn.setAttribute('aria-checked', String(game.selectedCoreId === core.id));
        if (!unlocked) btn.setAttribute('aria-disabled', 'true');
        btn.innerHTML = unlocked
          ? `${renderIcon(core.icon, { size: 22 })}<span class="core-tile-lbl">${coreLabel}</span>`
          : `<span class="core-tile-silhouette" aria-hidden="true">${renderIcon(core.icon, { size: 22 })}<span class="core-tile-lock-badge">${renderIcon('lock', { size: 11 })}</span></span>` +
            `<span class="core-tile-lbl">${coreLabel}</span>` +
            `<span class="core-tile-prog">${prog.current}/${prog.target}</span>`;
        btn.onclick = () => selectTitleCore(core.id);
        btn.onfocus = () => inspectTitleCore(core.id);
        coreList.appendChild(btn);
      }
    }
    renderCoreSummary(inspectedCoreId || game.selectedCoreId);

    const maxAscTac = game.meta?.maxAscension?.tactical ?? 0;
    const maxAscOvd = game.meta?.maxAscension?.overdrive ?? 0;
    const maxAscAll = Math.max(maxAscTac, maxAscOvd);
    const modeMaxAsc = setupMode === 'tactical' ? maxAscTac : maxAscOvd;
    const curModeAsc = clampAscension(game.selectedAscension?.[setupMode] ?? 0);
    const clampedAsc = Math.min(modeMaxAsc, curModeAsc);
    if (game.selectedAscension) {
      game.selectedAscension[setupMode] = clampedAsc;
    }
    const ascRow = doc.getElementById('titleAscRow');
    if (ascRow) ascRow.hidden = maxAscAll <= 0;
    const ascVal = doc.getElementById('valTitleAsc');
    if (ascVal) ascVal.textContent = t('title.ascShort', { lv: clampedAsc });
    const decBtn = doc.getElementById('btnAscDec');
    const incBtn = doc.getElementById('btnAscInc');
    if (decBtn) decBtn.disabled = clampedAsc <= 0;
    if (incBtn) incBtn.disabled = clampedAsc >= modeMaxAsc;

    const daily = getDailyConfig(game.challengeDailyDate || undefined);
    const dHead = doc.getElementById('titleDailyHead');
    const dBadge = doc.getElementById('titleDailyBadge');
    const dBtn = doc.getElementById('btnTitleDaily');
    if (dHead) dHead.textContent = t('title.dailyBtn');
    if (dBadge) dBadge.textContent = daily.dateKey;
    if (dBtn) {
      dBtn.hidden = !ENABLE_DAILY_RUN;
      dBtn.classList.toggle('is-challenge-target', Boolean(game.challengeDailyDate));
    }

    const badgeEl = doc.getElementById('titleChallengeBadge');
    if (badgeEl) {
      if (game.challengeSeed) {
        badgeEl.hidden = false;
        badgeEl.textContent = game.challengeMode
          ? t('title.challengeBadgeMode', { mode: game.challengeMode.toUpperCase(), seed: game.challengeSeed })
          : t('title.challengeBadge', { seed: game.challengeSeed });
      } else {
        badgeEl.hidden = true;
        badgeEl.textContent = '';
      }
    }
  }

  function applyChallengeFromUrl(challenge) {
    if (!challenge || !challenge.hasChallenge) return false;
    const tacBtn = doc.getElementById('btnTitleTac');
    const ovdBtn = doc.getElementById('btnTitleOvd');
    const dailyBtn = doc.getElementById('btnTitleDaily');
    tacBtn?.classList.remove('is-challenge-target');
    ovdBtn?.classList.remove('is-challenge-target');
    dailyBtn?.classList.remove('is-challenge-target');

    if (challenge.seed) {
      game.challengeDailyDate = null;
      game.challengeSeed = challenge.seed;
      game.challengeMode = challenge.mode || null;
      if (challenge.mode === 'tactical' || challenge.mode === 'overdrive') {
        game.setupMode = challenge.mode;
      }
      const seedInput = doc.getElementById('inputSeedRun');
      if (seedInput) seedInput.value = challenge.seed;
      const seedDetails = doc.getElementById('titleSeedRow');
      if (seedDetails) {
        seedDetails.open = true;
        seedDetails.setAttribute?.('open', '');
      }
      renderTitleScreen();
      setTitleStep('setup');
      if (challenge.mode === 'tactical') tacBtn?.classList.add('is-challenge-target');
      else if (challenge.mode === 'overdrive') ovdBtn?.classList.add('is-challenge-target');
      showToast(t('toast.challengeSeedLoaded', { seed: challenge.seed }), '#00e5ff');
      return true;
    }

    if (challenge.daily) {
      game.challengeSeed = null;
      game.challengeMode = null;
      game.challengeDailyDate = challenge.daily;
      renderTitleScreen();
      setTitleStep('main');
      dailyBtn?.classList.add('is-challenge-target');
      showToast(t('toast.challengeDailyLoaded', { date: challenge.daily }), '#00e58b');
      return true;
    }
    return false;
  }

  function renderCoreSummary(id) {
    const coreDesc = doc.getElementById('titleCoreDesc');
    if (!coreDesc) return;
    const norm = normalizeCoreId(id);
    const core = CORE_MAP[norm];
    const allowedInBuild = isCoreAllowedInBuild(norm, platform?.buildTarget);
    const unlocked = isCoreUnlocked(game, norm) && allowedInBuild;
    const prog = core.progress(game.meta);
    const pct = Math.min(100, Math.round((prog.current / Math.max(1, prog.target)) * 100));
    coreDesc.classList.toggle('is-locked-preview', !unlocked);
    if (unlocked) {
      coreDesc.innerHTML =
        `<span class="core-summary-icon">${renderIcon(core.icon, { size: 24 })}</span>` +
        `<span class="core-summary-bar" aria-hidden="true"></span>` +
        `<span class="core-summary-text">` +
          `<strong class="core-summary-name">${t(`core.${norm}.name`)}</strong>` +
          `<span class="core-summary-desc">${t(`core.${norm}.desc`)}</span>` +
        `</span>`;
    } else {
      const condText = !allowedInBuild
        ? t('title.coreDemoLocked')
        : t('title.coreUnlockCond', { cond: t(`core.${norm}.unlock`) });
      coreDesc.innerHTML =
        `<span class="core-summary-icon is-locked">${renderIcon(core.icon, { size: 24 })}<span class="core-tile-lock-badge">${renderIcon('lock', { size: 11 })}</span></span>` +
        `<span class="core-summary-bar is-locked" aria-hidden="true"></span>` +
        `<span class="core-summary-text">` +
          `<span class="core-summary-head-row">` +
            `<strong class="core-summary-name">${t(`core.${norm}.name`)}</strong>` +
            `<span class="core-summary-lock-meta">${t('codex.locked', { cur: prog.current, tgt: prog.target })}</span>` +
          `</span>` +
          `<span class="core-summary-unlock">${condText}</span>` +
          `<span class="core-summary-prog" aria-hidden="true"><span class="core-summary-prog-fill" style="width:${pct}%"></span></span>` +
        `</span>`;
    }
    const coreList = doc.getElementById('titleCoreList');
    if (coreList?.children) {
      for (const el of coreList.children) {
        const cid = el.getAttribute?.('data-core-id');
        el.classList?.toggle('inspecting', !unlocked && cid === norm);
      }
    }
  }

  function inspectTitleCore(id) {
    if (!hasCoreSelectionUnlocked(game)) return;
    const norm = normalizeCoreId(id);
    const unlocked = isCoreUnlocked(game, norm) && isCoreAllowedInBuild(norm, platform?.buildTarget);
    inspectedCoreId = unlocked ? null : norm;
    renderCoreSummary(unlocked ? game.selectedCoreId : norm);
  }

  function selectTitleCore(id) {
    if (!hasCoreSelectionUnlocked(game)) {
      game.selectedCoreId = 'standard';
      inspectedCoreId = null;
      renderTitleScreen();
      return;
    }
    const norm = normalizeCoreId(id);
    const unlocked = isCoreUnlocked(game, norm) && isCoreAllowedInBuild(norm, platform?.buildTarget);
    if (!unlocked) {
      inspectedCoreId = norm;
      audio.mechClick('cancel');
      renderCoreSummary(norm);
      return;
    }
    inspectedCoreId = null;
    game.selectedCoreId = norm;
    audio.mechClick('equip');
    renderTitleScreen();
    const coreDesc = doc.getElementById('titleCoreDesc');
    if (coreDesc && !reducedMotion()) {
      coreDesc.classList.remove('is-core-scan');
      void coreDesc.offsetWidth;
      coreDesc.classList.add('is-core-scan');
    }
  }

  function renderCodex() {
    const body = doc.getElementById('codexBody');
    if (!body || !game.meta) return;
    const allRelics = [...TACTICAL_RELICS, ...OVERDRIVE_RELICS];
    const foundRelics = allRelics.filter(r => game.meta.discoveredRelics[r.id]).length;
    const anomalyEntries = Object.entries(TACTICAL_ANOMALIES).map(([id, cfg]) => ({ id, icon: cfg.icon }));
    const allThreats = [...anomalyEntries.map(a => a.id), ...TACTICAL_BOSSES.map(b => `tac_${b.id}`), ...BOSS_MODS.map(b => b.id)];
    const foundThreats = game.meta.seenAnomalies.length + game.meta.seenBosses.length;
    const foundCores = game.meta.unlockedCores.length;

    const tabs = [
      ['codexTabRelics', 'relics', t('codex.tabRelics', { found: foundRelics, total: allRelics.length })],
      ['codexTabThreats', 'threats', t('codex.tabThreats', { found: foundThreats, total: allThreats.length })],
      ['codexTabCores', 'cores', t('codex.tabCores', { found: foundCores, total: QUANTUM_CORES.length })],
      ['codexTabStats', 'stats', t('codex.tabStats')]
    ];
    for (const [elId, tabId, label] of tabs) {
      const el = doc.getElementById(elId);
      if (el) {
        el.textContent = label;
        el.classList.toggle('active-lang', codexTab === tabId);
      }
    }

    if (codexTab === 'relics') {
      const renderGroup = (titleKey, list) => `<div class="sec-lbl">${t(titleKey)}</div><div class="codex-grid">` + list.map(r => {
        const rec = game.meta.discoveredRelics[r.id];
        if (!rec) {
          return `<div class="codex-card locked">` +
            `<div class="codex-card-head">` +
              `<span class="codex-icon codex-relic-icon is-locked" aria-hidden="true">?</span>` +
              `<div class="codex-head-info"><div class="codex-name">${t('codex.unknown')}</div></div>` +
            `</div>` +
            `<div class="codex-desc">${t('codex.unknownHint')}</div>` +
          `</div>`;
        }
        return `<div class="codex-card${r.rarity ? ' rarity-' + r.rarity : ''}">` +
          `<div class="codex-card-head">` +
            `<span class="codex-icon codex-relic-icon" aria-hidden="true">${relicIcon(r.id)}</span>` +
            `<div class="codex-head-info">` +
              `<div class="codex-name">${t(`relic.${r.id}.name`)}</div>` +
              `<div class="codex-badges">${roleBadgeHtml('relic', r, t)}</div>` +
            `</div>` +
          `</div>` +
          `<div class="codex-desc">${t(`relic.${r.id}.desc`)}</div>` +
          `<div class="codex-meta">${t('codex.relicMeta', { count: rec.count, stage: rec.maxStage })}</div>` +
        `</div>`;
      }).join('') + '</div>';
      body.innerHTML = renderGroup('codex.secTacRelics', TACTICAL_RELICS) + renderGroup('codex.secOvdRelics', OVERDRIVE_RELICS);
    } else if (codexTab === 'threats') {
      const anomHtml = `<div class="sec-lbl">${t('codex.secAnomalies')}</div><div class="codex-grid">` + anomalyEntries.map(a => {
        const seen = game.meta.seenAnomalies.includes(a.id);
        return seen
          ? `<div class="codex-card"><div class="codex-card-head"><span class="codex-icon codex-threat-icon" aria-hidden="true">${renderIcon(a.icon, { size: 18 })}</span><div class="codex-head-info"><div class="codex-name">${t(`anomaly.${a.id}.name`)}</div></div></div><div class="codex-desc">${t(`anomaly.${a.id}.rule`)}</div></div>`
          : `<div class="codex-card locked"><div class="codex-card-head"><span class="codex-icon codex-threat-icon is-locked" aria-hidden="true">?</span><div class="codex-head-info"><div class="codex-name">${t('codex.unknown')}</div></div></div><div class="codex-desc">${t('codex.unknownHint')}</div></div>`;
      }).join('') + '</div>';
      const bossEntries = [
        ...TACTICAL_BOSSES.map(b => ({
          id: `tac_${b.id}`,
          name: b.traits.map(tr => t(`anomaly.${tr}.name`)).join(t('route.bossTraitsJoin')),
          desc: b.traits.map(tr => t(`anomaly.${tr}.rule`)).join(' / '),
          icon: 'boss_tac'
        })),
        ...BOSS_MODS.map(b => ({
          id: b.id,
          name: t(`boss.${b.id}.name`),
          desc: t(`boss.${b.id}.desc`),
          icon: 'boss_ovd'
        }))
      ];
      const bossHtml = `<div class="sec-lbl">${t('codex.secBosses')}</div><div class="codex-grid">` + bossEntries.map(b => {
        const seen = game.meta.seenBosses.includes(b.id);
        return seen
          ? `<div class="codex-card"><div class="codex-card-head"><span class="codex-icon codex-threat-icon" aria-hidden="true">${renderIcon(b.icon, { size: 18 })}</span><div class="codex-head-info"><div class="codex-name">${b.name}</div></div></div><div class="codex-desc">${b.desc}</div></div>`
          : `<div class="codex-card locked"><div class="codex-card-head"><span class="codex-icon codex-threat-icon is-locked" aria-hidden="true">?</span><div class="codex-head-info"><div class="codex-name">${t('codex.unknown')}</div></div></div><div class="codex-desc">${t('codex.unknownHint')}</div></div>`;
      }).join('') + '</div>';
      body.innerHTML = anomHtml + bossHtml;
    } else if (codexTab === 'cores') {
      body.innerHTML = `<div class="codex-grid">` + QUANTUM_CORES.map(c => {
        const unlocked = isCoreUnlocked(game, c.id);
        const prog = c.progress(game.meta);
        const pct = Math.min(100, Math.round((prog.current / Math.max(1, prog.target)) * 100));
        return `<div class="codex-card${unlocked ? '' : ' locked'}">` +
          `<div class="codex-card-head">` +
            `<span class="codex-icon codex-core-icon${unlocked ? '' : ' is-locked'}" aria-hidden="true">${renderIcon(c.icon, { size: 18 })}</span>` +
            `<div class="codex-head-info">` +
              `<div class="codex-name">${t(`core.${c.id}.name`)}</div>` +
              `<div class="codex-meta">${unlocked ? t('codex.unlocked') : t('codex.locked', { cur: prog.current, tgt: prog.target })}</div>` +
            `</div>` +
          `</div>` +
          `<div class="codex-desc">${t(`core.${c.id}.desc`)}</div>` +
          `<div class="codex-unlock-cond">${t(`core.${c.id}.unlock`)}</div>` +
          `<div class="codex-bar"><div class="codex-bar-fill" style="width:${pct}%"></div></div>` +
        `</div>`;
      }).join('') + `</div>`;
    } else {
      const st = game.meta.stats;
      const statsHtml = `<div class="res-stats">` +
        `<div class="res-row"><span>${t('codex.statRuns')}</span><span>${st.totalRuns}</span></div>` +
        `<div class="res-row"><span>${t('codex.statIon')}</span><span>${formatScore(st.totalIonizations)}</span></div>` +
        `<div class="res-row"><span>${t('codex.statRefl')}</span><span>${formatScore(st.totalReflections)}</span></div>` +
        `<div class="res-row"><span>${t('codex.statMaxChain')}</span><span>${st.maxChain}</span></div>` +
        `<div class="res-row"><span>${t('codex.statMaxGold')}</span><span>${st.maxGold}</span></div>` +
        `<div class="res-row"><span>${t('codex.statMaxRelics')}</span><span>${st.maxRelicsInRun}</span></div>` +
      `</div>`;
      const recentHtml = `<div class="sec-lbl" style="margin-top:8px;">${t('codex.recentTitle')}</div>` + (
        game.meta.recentRuns.length
          ? `<div class="codex-recent">` + game.meta.recentRuns.map(r => {
              const core = CORE_MAP[normalizeCoreId(r.coreId)];
              return `<div class="codex-recent-row"><span>${renderIcon(core.icon, { size: 14 })} ${r.mode.toUpperCase()} · S${r.stage}</span><span>${formatScore(r.score)} / ${r.chain}ch</span></div>`;
            }).join('') + `</div>`
          : `<div class="codex-desc">${t('codex.recentEmpty')}</div>`
      );
      body.innerHTML = statsHtml + recentHtml;
    }
  }

  function stepAscension(delta) {
    const mode = game.setupMode === 'tactical' ? 'tactical' : 'overdrive';
    const maxForMode = game.meta?.maxAscension?.[mode] ?? 0;
    const cur = clampAscension(game.selectedAscension?.[mode] ?? 0);
    const next = Math.max(0, Math.min(maxForMode, cur + delta));
    if (!game.selectedAscension) game.selectedAscension = { tactical: 0, overdrive: 0 };
    game.selectedAscension[mode] = next;
    audio.mechClick('equip');
    renderTitleScreen();
  }

  function openVictoryModal({ mode, unlockedAscension } = {}) {
    const descEl = doc.getElementById('victoryDesc');
    if (descEl) descEl.textContent = mode === 'overdrive' ? t('victory.descOvd') : t('victory.descTac');
    const ascEl = doc.getElementById('victoryAscNote');
    if (ascEl) {
      ascEl.hidden = !unlockedAscension;
      if (unlockedAscension) ascEl.textContent = t('victory.ascUnlocked', { lv: unlockedAscension });
    }
    doc.getElementById('victoryOverlay')?.classList.add('open');
  }

  function openCodex(tab = codexTab) {
    codexTab = tab || 'relics';
    audio.mechClick('equip');
    renderCodex();
    const codexOv = doc.getElementById('codexOverlay');
    if (codexOv) { codexOv.classList.add('open'); animateModalOpen(codexOv); }
  }

  function setCodexTab(tab) {
    codexTab = tab;
    audio.mechClick('equip');
    renderCodex();
  }

  let rankingTab = 'overdrive';
  let rankingCoreFilter = 'all';
  let rankingCoreOpen = false;
  let lastRankingData = { entries: [], source: 'local', offline: true };

  function renderRankingCoreFilterBar() {
    const toggleBtn = doc.getElementById('btnRankingCoreToggle');
    const toggleLabel = doc.getElementById('rankingCoreToggleLabel');
    const bar = doc.getElementById('rankingCoreFilterBar');
    if (toggleBtn) {
      toggleBtn.setAttribute('aria-expanded', String(rankingCoreOpen));
      toggleBtn.classList.toggle('is-open', rankingCoreOpen);
      toggleBtn.classList.toggle('is-filtered', rankingCoreFilter !== 'all');
    }
    if (toggleLabel) {
      toggleLabel.textContent = rankingCoreFilter === 'all'
        ? t('ranking.coreFilterBtn')
        : t('ranking.coreFilterActive', { core: t(`core.${rankingCoreFilter}.name`) });
    }
    if (!bar) return;
    bar.hidden = !rankingCoreOpen;
    if (!rankingCoreOpen) return;
    bar.innerHTML = '';
    const allBtn = doc.createElement('button');
    allBtn.type = 'button';
    allBtn.className = 'ranking-core-chip';
    allBtn.classList?.add('ranking-core-chip');
    if (rankingCoreFilter === 'all') allBtn.classList?.add('is-active');
    allBtn.textContent = t('ranking.coreAll');
    allBtn.onclick = () => setRankingCoreFilter('all');
    bar.appendChild(allBtn);
    for (const core of QUANTUM_CORES) {
      const btn = doc.createElement('button');
      btn.type = 'button';
      btn.className = 'ranking-core-chip';
      btn.classList?.add('ranking-core-chip');
      if (rankingCoreFilter === core.id) btn.classList?.add('is-active');
      btn.innerHTML = `${renderIcon(core.icon, { size: 13 })}<span>${t(`core.${core.id}.name`)}</span>`;
      btn.onclick = () => setRankingCoreFilter(core.id);
      bar.appendChild(btn);
    }
  }

  function toggleRankingCoreFilter() {
    rankingCoreOpen = !rankingCoreOpen;
    audio.mechClick('equip');
    renderRankingCoreFilterBar();
  }

  function setRankingCoreFilter(coreId) {
    rankingCoreFilter = coreId && coreId !== 'all' ? normalizeCoreId(coreId) : 'all';
    audio.mechClick('equip');
    renderRankingCoreFilterBar();
    return loadAndRenderRanking(rankingTab);
  }

  function formatRankingTime(ts) {
    if (!ts || !Number.isFinite(ts) || ts <= 0) return '--';
    try {
      const d = new Date(ts);
      const y = d.getFullYear();
      const mo = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      const hh = String(d.getHours()).padStart(2, '0');
      const mm = String(d.getMinutes()).padStart(2, '0');
      return `${y}-${mo}-${day} ${hh}:${mm}`;
    } catch (_) {
      return '--';
    }
  }

  function renderRankingList(data, mode = rankingTab) {
    const listEl = doc.getElementById('rankingList');
    const srcBadge = doc.getElementById('rankingSourceBadge');
    const tabOvd = doc.getElementById('rankingTabOverdrive');
    const tabTac = doc.getElementById('rankingTabTactical');
    if (tabOvd) {
      tabOvd.classList.toggle('active-lang', mode === 'overdrive');
      tabOvd.setAttribute('aria-selected', String(mode === 'overdrive'));
    }
    if (tabTac) {
      tabTac.classList.toggle('active-lang', mode === 'tactical');
      tabTac.setAttribute('aria-selected', String(mode === 'tactical'));
    }
    if (srcBadge) {
      const isOnline = data?.source === 'online' && !data?.offline;
      srcBadge.textContent = isOnline ? t('ranking.sourceOnline') : t('ranking.sourceLocal');
      srcBadge.classList.toggle('is-online', isOnline);
      srcBadge.classList.toggle('is-local', !isOnline);
    }
    if (!listEl) return;
    listEl.innerHTML = '';

    const entries = Array.isArray(data?.entries) ? data.entries : [];
    if (!entries.length) {
      const empty = doc.createElement('div');
      empty.className = 'ranking-empty';
      empty.textContent = t('ranking.empty');
      listEl.appendChild(empty);
      return;
    }

    for (const entry of entries) {
      const row = doc.createElement('div');
      row.className = 'ranking-row';
      row.classList?.add('ranking-row');
      if (entry.isSelf) row.classList?.add('is-self-record');

      const rankCell = doc.createElement('span');
      rankCell.className = 'ranking-col-rank';
      rankCell.textContent = `#${entry.rank}`;
      row.appendChild(rankCell);

      const coreWrap = doc.createElement('span');
      coreWrap.className = 'ranking-col-core';
      const coreCfg = CORE_MAP[normalizeCoreId(entry.coreId)];
      coreWrap.innerHTML = renderIcon(coreCfg.icon, { size: 15 });
      row.appendChild(coreWrap);

      const nameWrap = doc.createElement('span');
      nameWrap.className = 'ranking-col-name';
      const nameText = doc.createElement('span');
      nameText.className = 'ranking-nick';
      nameText.textContent = String(entry.nickname || 'PLAYER');
      nameWrap.appendChild(nameText);
      if (entry.isSelf && entry.isPersonalBest) {
        const b = doc.createElement('span');
        b.className = 'ranking-self-chip';
        b.textContent = t('ranking.selfBestBadge');
        nameWrap.appendChild(b);
      } else if (entry.isSelf && entry.isRecent) {
        const b = doc.createElement('span');
        b.className = 'ranking-self-chip is-recent';
        b.textContent = t('ranking.selfRecentBadge');
        nameWrap.appendChild(b);
      }
      row.appendChild(nameWrap);

      const scoreCell = doc.createElement('span');
      scoreCell.className = 'ranking-col-score';
      scoreCell.textContent = formatScore(entry.score);
      row.appendChild(scoreCell);

      const metaCell = doc.createElement('span');
      metaCell.className = 'ranking-col-meta';
      const stageSpan = doc.createElement('span');
      stageSpan.className = 'ranking-stage';
      stageSpan.textContent = formatBestStage(mode, entry.stage);
      const timeSpan = doc.createElement('span');
      timeSpan.className = 'ranking-date';
      timeSpan.textContent = formatRankingTime(entry.createdAt);
      metaCell.appendChild(stageSpan);
      metaCell.appendChild(timeSpan);
      row.appendChild(metaCell);

      listEl.appendChild(row);
    }
  }

  async function loadAndRenderRanking(mode = rankingTab, fetchOpts = {}) {
    const seq = ++rankingReqSeq;
    rankingTab = mode === 'tactical' ? 'tactical' : 'overdrive';
    const listEl = doc.getElementById('rankingList');
    if (listEl) {
      listEl.innerHTML = '';
      const loadEl = doc.createElement('div');
      loadEl.className = 'ranking-loading';
      loadEl.textContent = t('ranking.loading');
      listEl.appendChild(loadEl);
    }
    const clientUuid = getOrCreateClientUuid(game.storage);
    renderRankingCoreFilterBar();
    const res = await fetchRanking(rankingTab, 50, {
      game,
      storage: game.storage,
      clientUuid,
      coreId: rankingCoreFilter,
      fetch: fetchOpts.fetch ?? win.fetch,
      apiBase: fetchOpts.apiBase
    });
    if (seq !== rankingReqSeq) return res;
    lastRankingData = res;
    renderRankingList(res, rankingTab);
    return res;
  }

  function renderRankingFromCache() {
    renderRankingCoreFilterBar();
    renderRankingList(lastRankingData, rankingTab);
  }

  function openRanking(mode = rankingTab) {
    rankingTab = mode === 'tactical' ? 'tactical' : 'overdrive';
    rankingCoreFilter = 'all';
    rankingCoreOpen = false;
    renderRankingCoreFilterBar();
    audio.mechClick('equip');
    const rankOv = doc.getElementById('rankingOverlay');
    if (rankOv) { rankOv.classList.add('open'); animateModalOpen(rankOv); }
    return loadAndRenderRanking(rankingTab);
  }

  function setRankingTab(mode) {
    rankingTab = mode === 'tactical' ? 'tactical' : 'overdrive';
    audio.mechClick('equip');
    return loadAndRenderRanking(rankingTab);
  }

  async function submitOfficialScore(opts = {}) {
    const statusEl = doc.getElementById('rankSubmitStatus');
    const nickInput = doc.getElementById('inputRankNickname');
    const submitBtn = doc.getElementById('btnSubmitScore');
    if (!isOfficialRun(game)) {
      if (statusEl) {
        statusEl.textContent = t('result.unofficialRankNote');
        statusEl.className = 'res-rank-status is-error';
      }
      return { ok: false, error: 'unofficial', rank: null };
    }
    const allowOfflineRetry = game.state.submittedRankSource === 'local' && game.state.isNewCoreBest === true;
    if (!opts.force && !allowOfflineRetry && !isNewCoreBestScore(game.storage, game.mode, game.state.coreId, game.state.runScore)) {
      if (statusEl) {
        statusEl.textContent = t('result.notNewBestRankNote');
        statusEl.className = 'res-rank-status';
      }
      return { ok: false, error: 'not_new_best', rank: null };
    }

    const rawNick = opts.nickname !== undefined ? opts.nickname : (nickInput?.value || '');
    const check = validateNickname(rawNick);
    if (!check.valid) {
      const errKey = check.reason === 'empty'
        ? 'result.nickErrEmpty'
        : check.reason === 'too_long'
          ? 'result.nickErrTooLong'
          : 'result.nickErrInvalid';
      if (statusEl) {
        statusEl.textContent = t(errKey);
        statusEl.className = 'res-rank-status is-error';
      }
      return { ok: false, error: check.reason, rank: null };
    }

    const clientUuid = getOrCreateClientUuid(game.storage);
    const payload = buildScoreSubmitPayload(game, {
      runToken: game.state.runToken || null,
      clientUuid,
      nickname: check.value
    });
    if (!payload) {
      return { ok: false, error: 'unofficial', rank: null };
    }

    if (submitBtn) submitBtn.disabled = true;
    if (statusEl) {
      statusEl.textContent = t('result.submitting');
      statusEl.className = 'res-rank-status';
    }

    const res = await submitScore(payload, {
      storage: game.storage,
      fetch: opts.fetch ?? win.fetch,
      apiBase: opts.apiBase
    });

    if (res.ok && Number.isInteger(res.rank) && res.rank >= 1) {
      game.state.submittedRank = res.rank;
      game.state.submittedRankSource = res.source;
      game.state.lastSharePayload = buildSharePayload(game, { t, lang: i18n.getLang(), win });
      audio.mechClick('equip');
      const badgeEl = doc.getElementById('resultRankBadge');
      if (badgeEl) {
        badgeEl.hidden = false;
        badgeEl.textContent = t('result.rankBadge', { rank: res.rank });
      }
      if (statusEl) {
        const msgKey = opts.auto
          ? (res.offline ? 'result.autoSubmittedLocal' : 'result.autoSubmittedOnline')
          : (res.offline ? 'result.submittedLocal' : 'result.submittedOnline');
        statusEl.textContent = t(msgKey, { rank: res.rank });
        statusEl.className = 'res-rank-status is-ok';
      }
      if (submitBtn && res.offline) submitBtn.disabled = false;
      return res;
    }

    if (submitBtn) submitBtn.disabled = false;
    return res;
  }

  function renderResultModal() {
    const { state } = game;
    const unranked = state.isCustomRun || state.isDebugUsed || state.isSeededRun;
    const prev = state.startBest || { stage: 0, score: 0, chain: 0 };
    const isNewStage = !unranked && state.stage > prev.stage;
    const isNewScore = !unranked && state.runScore > prev.score && state.runScore > 0;
    const isNewChain = !unranked && state.maxChainRun > prev.chain && state.maxChainRun > 0;

    const inv = curInv(game);
    const maxS = maxSlots(game);
    const area = Math.floor((state.stage - 1) / 3) + 1;
    const sub = ((state.stage - 1) % 3) + 1;
    const stageDisp = game.mode === 'tactical'
      ? t('result.stageTac', { num: String(state.stage).padStart(2, '0') })
      : t('result.stageOvd', { area, sub, stage: state.stage });

    const shareTag = (state.isCustomRun ? ' [CUSTOM]' : '') + (state.isDebugUsed ? ' [DEV]' : '') + (state.isDailyRun && state.dailyDate ? t('result.dailyTag', { date: state.dailyDate }) : '') + (state.ascension > 0 ? ` [ASC ${state.ascension}]` : '');
    state.lastShareText = t('result.share', {
      mode: game.mode.toUpperCase(),
      tag: shareTag,
      stage: stageDisp,
      score: formatScore(state.runScore),
      chain: state.maxChainRun,
      eq: inv.equipped.length,
      max: maxS
    }) + (state.isDailyRun ? ' #LectronDaily' : '');
    state.lastSharePayload = buildSharePayload(game, { t, lang: i18n.getLang(), win });

    const badge = `<span class="new-best-badge">${t('result.newBest')}</span>`;
    const best = game.records[game.mode];
    const bestStageDisp = game.mode === 'tactical'
      ? t('result.stageTac', { num: String(best.stage).padStart(2, '0') })
      : t('result.stageOvdBest', { area: Math.floor((best.stage - 1) / 3) + 1, sub: ((best.stage - 1) % 3) + 1 });

    const tag = runTagLabel();
    if (unranked) {
      doc.getElementById('resTitle').textContent = t('result.titleUnranked', { tag });
      doc.getElementById('resTitle').style.color = 'var(--amber)';
    } else if (state.victoryAchieved) {
      doc.getElementById('resTitle').textContent = t('result.titleVictory');
      doc.getElementById('resTitle').style.color = 'var(--emerald)';
    } else if (isNewStage || isNewScore || isNewChain) {
      doc.getElementById('resTitle').textContent = t('result.titleNewBest');
      doc.getElementById('resTitle').style.color = 'var(--amber)';
    } else {
      doc.getElementById('resTitle').textContent = t('result.titleEnded');
      doc.getElementById('resTitle').style.color = 'var(--pink)';
    }

    const unrankedBanner = unranked
      ? `<div class="res-unranked-note">${t('result.unrankedNote', { tag })}</div>`
      : '';
    doc.getElementById('resBody').innerHTML =
      unrankedBanner +
      `<div class="res-stats">` +
        `<div class="res-row"><span>${t('result.rowMode')}</span><span class="res-val-wrap">${game.mode.toUpperCase()}${tag ? ` <span class="tag-chip custom-badge">${tag}</span>` : ''}</span></div>` +
        `<div class="res-row"><span>${t('result.rowCore')}</span><span class="res-val-wrap">${renderIcon(CORE_MAP[normalizeCoreId(state.coreId)].icon, { size: 14 })} ${t(`core.${normalizeCoreId(state.coreId)}.name`)}</span></div>` +
        `<div class="res-row"><span>${t('result.rowStage')}</span><span class="res-val-wrap">${isNewStage ? badge : ''}<span>${stageDisp}</span></span></div>` +
        `<div class="res-row"><span>${t('result.rowScore')}</span><span class="res-val-wrap">${isNewScore ? badge : ''}<span>${formatScore(state.runScore)}</span></span></div>` +
        `<div class="res-row"><span>${t('result.rowChain')}</span><span class="res-val-wrap">${isNewChain ? badge : ''}<span>${state.maxChainRun}</span></span></div>` +
        `<div class="res-row"><span>${t('result.rowRelics')}</span><span class="res-val-wrap"><span>${inv.equipped.length} / ${maxS}</span></span></div>` +
      `</div>` +
      `<div class="res-best-foot" style="margin-top:6px;">${t('result.bestFoot', { stage: bestStageDisp, score: formatScore(best.score), chain: best.chain })}</div>` +
      (() => {
        const cid = normalizeCoreId(state.coreId);
        const coreRec = getLocalCoreBest(game.storage, game.mode, cid);
        const coreBestScore = Math.max(coreRec?.score || 0, !unranked ? (state.runScore || 0) : 0);
        if (coreBestScore <= 0) return '';
        return `<div class="res-best-foot res-core-best-foot" id="resCoreBestFoot">${t('result.coreBestFoot', { core: t(`core.${cid}.name`), score: formatScore(coreBestScore) })}</div>`;
      })() +
      (() => {
        const unlocked = new Set(game.meta?.unlockedCores || ['standard']);
        let bestCand = null;
        for (const c of QUANTUM_CORES) {
          if (unlocked.has(c.id)) continue;
          const p = c.progress(game.meta || { stats: {}, unlockedCores: ['standard'] });
          const ratio = p.target > 0 ? Math.min(1, p.current / p.target) : 0;
          if (!bestCand || ratio > bestCand.ratio) bestCand = { id: c.id, cur: p.current, target: p.target, ratio };
        }
        if (!bestCand) return '';
        const pct = Math.round(bestCand.ratio * 100);
        return `<div class="res-next-unlock" id="resNextUnlock"><div class="res-next-head"><span>${t('result.nextUnlock', { name: t(`core.${bestCand.id}.name`) })}</span><span>${bestCand.cur}/${bestCand.target}</span></div><div class="res-next-bar"><div class="res-next-fill" style="width:${pct}%;"></div></div></div>`;
      })();

    const official = isOfficialRun(game);
    const hasRank = Number.isInteger(state.submittedRank) && state.submittedRank >= 1;
    const isHighScoreEligible = official && (
      hasRank ||
      state.isNewCoreBest === true ||
      ((state.runScore || 0) > 0 && isNewCoreBestScore(game.storage, game.mode, state.coreId, state.runScore))
    );
    const submitBox = doc.getElementById('resultRankSubmitBox');
    const unofficialNote = doc.getElementById('resultRankUnofficialNote');
    const rankBadgeEl = doc.getElementById('resultRankBadge');
    const nickInput = doc.getElementById('inputRankNickname');
    const submitBtn = doc.getElementById('btnSubmitScore');
    const statusEl = doc.getElementById('rankSubmitStatus');

    if (submitBox) submitBox.hidden = !isHighScoreEligible;
    if (unofficialNote) {
      unofficialNote.hidden = isHighScoreEligible;
      if (!official) unofficialNote.textContent = t('result.unofficialRankNote');
      else if (!isHighScoreEligible) unofficialNote.textContent = t('result.notNewBestRankNote');
    }
    if (nickInput && !nickInput.value) {
      const savedNick = loadSavedNickname(game.storage);
      if (savedNick) nickInput.value = savedNick;
    }
    if (rankBadgeEl) {
      rankBadgeEl.hidden = !hasRank;
      rankBadgeEl.textContent = hasRank ? t('result.rankBadge', { rank: state.submittedRank }) : '';
    }
    if (submitBtn) submitBtn.disabled = !isHighScoreEligible || (hasRank && state.submittedRankSource === 'online');
    const shareXBtn = doc.getElementById('btnResultShareX');
    if (shareXBtn) shareXBtn.hidden = true;
    if (statusEl && !hasRank) {
      statusEl.textContent = '';
      statusEl.className = 'res-rank-status';
    }
  }

  function onGameOver() {
    game.state.runOver = true;
    game.hasActiveRun = false;
    game.state.isNewCoreBest = isOfficialRun(game) && (game.state.runScore || 0) > 0 &&
      isNewCoreBestScore(game.storage, game.mode, game.state.coreId, game.state.runScore);
    clearRunSave(game);
    audio.chime(false);
    commitBestRecords(game);
    recordDailyResult(game);
    recordRunFinished(game);
    updateUI();
    renderResultModal();
    doc.getElementById('resultOverlay').classList.add('open');

    // Auto-resubmit on new core best if this device already registered a nickname
    if (game.state.isNewCoreBest) {
      const savedNick = loadSavedNickname(game.storage);
      if (savedNick) {
        submitOfficialScore({ nickname: savedNick, auto: true }).catch(() => {});
      }
    }
  }

  function copyRunShare() {
    const payload = buildSharePayload(game, { t, lang: i18n.getLang(), win });
    game.state.lastSharePayload = payload;
    const text = payload?.text ? `${payload.text}\n${payload.shareUrl}` : game.state.lastShareText;
    if (!text) return;
    audio.mechClick('equip');
    const fallbackCopy = () => {
      try {
        const ta = doc.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        doc.body.appendChild(ta);
        ta.select?.();
        const ok = doc.execCommand?.('copy');
        ta.remove?.();
        if (ok) showToast(t('toast.shareCopied'), '#00e58b');
        else showToast(t('toast.shareFailed'), '#ffb020');
      } catch (_) {
        showToast(t('toast.shareFailed'), '#ffb020');
      }
    };
    const nav = win.navigator;
    if (nav?.clipboard && typeof nav.clipboard.writeText === 'function') {
      nav.clipboard.writeText(text).then(
        () => showToast(t('toast.shareCopied'), '#00e58b'),
        fallbackCopy
      );
    } else {
      fallbackCopy();
    }
  }

  function debugUnlockAll() {
    if (!debugEnabled) return;
    game.state.isDebugUsed = true;
    const inv = curInv(game);
    relicCatalog(game).forEach(r => { if (!inv.owned.includes(r.id)) inv.owned.push(r.id); });
    showToast(t('toast.devUnlocked'), '#00e58b');
    updateUI();
  }

  function debugAddCoins() {
    if (!debugEnabled) return;
    game.state.isDebugUsed = true;
    game.state.coins += 50;
    pulseCoin();
    showToast(t('toast.devCoins'), '#ffb020');
    if (doc.getElementById('shopOverlay').classList.contains('open')) renderShop();
    updateUI();
  }

  function debugSkipStage() {
    if (!debugEnabled) return;
    if (game.mode === 'tactical' && ['shop', 'blessing'].includes(game.tacticalRoute.phase)) return;
    game.state.isDebugUsed = true;
    closeModal('tuneOverlay');
    game.state.stage++;
    if (game.mode === 'tactical' && game.tacticalRoute.phase !== 'stage') enterTacticalRoute(game);
    else startStage(game, false);
  }

  function regenCurrentStage() {
    if (!debugEnabled) return;
    if (game.mode === 'tactical' && game.tacticalRoute.phase !== 'stage') return;
    game.state.isDebugUsed = true;
    closeModal('tuneOverlay');
    startStage(game, false);
  }

  let tutStep = 0;

  function renderTutorialStep() {
    const dots = doc.getElementById('tutStepDots');
    const head = doc.getElementById('tutStepHead');
    const badge = doc.getElementById('tutStepBadge');
    const desc = doc.getElementById('tutStepDesc');
    const prevBtn = doc.getElementById('btnTutPrev');
    const nextBtn = doc.getElementById('btnTutNext');
    if (!head || !desc) return;
    const stepNum = tutStep + 1;
    if (dots) {
      dots.innerHTML = [0, 1, 2].map(i => `<span class="tut-dot${i === tutStep ? ' active' : ''}"></span>`).join('');
    }
    head.textContent = t(`tut.s${stepNum}.head`);
    if (badge) badge.textContent = `${stepNum} / 3`;
    desc.textContent = t(`tut.s${stepNum}.desc`);
    if (prevBtn) prevBtn.disabled = tutStep === 0;
    if (nextBtn) nextBtn.textContent = tutStep === 2 ? t('tut.finish') : t('tut.next');
  }

  function setGameSpeed(val) {
    const v = [1, 1.5, 2].includes(Number(val)) ? Number(val) : 1;
    game.preferences.gameSpeed = v;
    syncPreferencesUI();
    saveOrWarn();
  }

  function maybeOpenOnboarding() {
    let seen = false;
    try { seen = win.localStorage?.getItem('lectron.tutorialSeen.v1') === '1'; } catch (_) {}
    if (!seen) openTutorial();
  }

  let pendingBreakthroughDone = null;

  function openBreakthrough(onDone) {
    pendingBreakthroughDone = typeof onDone === 'function' ? onDone : null;
    const owned = new Set(game.state.breakthroughs || []);
    const pool = OVERDRIVE_BREAKTHROUGHS.filter(b => !owned.has(b.id));
    const choices = (pool.length ? pool : OVERDRIVE_BREAKTHROUGHS).slice(0, 3);
    const box = doc.getElementById('btChoices');
    if (box) {
      box.innerHTML = choices.map(b =>
        `<button type="button" class="bt-card" onclick="chooseBreakthrough('${b.id}')"><div class="bt-card-name">${t(`bt.${b.id}.name`)}</div><div class="bt-card-desc">${t(`bt.${b.id}.desc`)}</div></button>`
      ).join('');
    }
    const ov = doc.getElementById('breakthroughOverlay');
    if (ov) ov.classList.add('open');
    else if (pendingBreakthroughDone) { const cb = pendingBreakthroughDone; pendingBreakthroughDone = null; cb(); }
  }

  function chooseBreakthrough(id) {
    const list = game.state.breakthroughs || (game.state.breakthroughs = []);
    if (!list.includes(id)) list.push(id);
    const ov = doc.getElementById('breakthroughOverlay');
    if (ov) ov.classList.remove('open');
    showToast(t('bt.picked', { name: t(`bt.${id}.name`) }), '#ffb020');
    updateUI();
    const cb = pendingBreakthroughDone;
    pendingBreakthroughDone = null;
    if (cb) cb();
  }

  let pendingRelicDraftDone = null;

  function renderRelicDraftChoices() {
    const box = doc.getElementById('relicDraftChoices');
    if (!box) return;
    const ids = Array.isArray(game.state.pendingRelicDraft) ? game.state.pendingRelicDraft : [];
    const relics = ids.map(id => OVERDRIVE_RELICS.find(r => r.id === id)).filter(Boolean);
    box.innerHTML = relics.map(r =>
      `<button type="button" class="bt-card draft-relic-card${r.rarity ? ' rarity-' + r.rarity : ''}" onclick="chooseRelicDraft('${r.id}')">` +
        `<div class="draft-relic-head">` +
          `<span class="draft-relic-icon" aria-hidden="true">${relicIcon(r.id)}</span>` +
          `<div class="draft-relic-title-wrap">` +
            `<div class="bt-card-name">${t(`relic.${r.id}.name`)}</div>` +
            `<div class="draft-relic-badges">${roleBadgeHtml('relic', r, t)}</div>` +
          `</div>` +
        `</div>` +
        `<div class="bt-card-desc">${t(`relic.${r.id}.desc`)}</div>` +
      `</button>`
    ).join('');
  }

  function openRelicDraft(choiceIds, onDone) {
    pendingRelicDraftDone = typeof onDone === 'function' ? onDone : null;
    const owned = new Set(curInv(game).owned);
    const validIds = (Array.isArray(choiceIds) ? choiceIds : [])
      .filter(id => OVERDRIVE_RELICS.some(r => r.id === id) && !owned.has(id))
      .slice(0, 3);
    game.state.pendingRelicDraft = validIds;
    if (!validIds.length) {
      const cb = pendingRelicDraftDone;
      pendingRelicDraftDone = null;
      if (cb) cb();
      return;
    }
    renderRelicDraftChoices();
    const ov = doc.getElementById('relicDraftOverlay');
    if (ov) {
      ov.classList.add('open');
    } else {
      chooseRelicDraft(validIds[0]);
    }
  }

  function chooseRelicDraft(id) {
    const pending = Array.isArray(game.state.pendingRelicDraft) ? game.state.pendingRelicDraft : [];
    const targetId = pending.includes(id) ? id : pending[0];
    const relic = targetId ? OVERDRIVE_RELICS.find(r => r.id === targetId) : null;
    game.state.pendingRelicDraft = [];
    const ov = doc.getElementById('relicDraftOverlay');
    if (ov) ov.classList.remove('open');
    if (relic && !curInv(game).owned.includes(relic.id)) {
      acquireRelic(game, relic);
      audio.mechClick('buy');
    }
    updateUI();
    saveRunState(game, 'shop');
    const cb = pendingRelicDraftDone;
    pendingRelicDraftDone = null;
    if (cb) cb();
  }

  function openTutorial() {
    tutStep = 0;
    renderTutorialStep();
    const ov = doc.getElementById('tutorialOverlay');
    if (ov) ov.classList.add('open');
  }

  function closeTutorial(markSeen = true) {
    const ov = doc.getElementById('tutorialOverlay');
    if (ov) ov.classList.remove('open');
    if (markSeen) {
      try { win.localStorage?.setItem('lectron.tutorialSeen.v1', '1'); } catch (_) {}
      const banner = doc.getElementById('onboardingBanner');
      if (banner) banner.hidden = true;
    }
  }

  function stepTutorial(delta) {
    const next = tutStep + Number(delta || 0);
    if (next < 0) return;
    if (next > 2) {
      closeTutorial(true);
      return;
    }
    tutStep = next;
    renderTutorialStep();
  }

  function shareRunToX() {
    const payload = buildSharePayload(game, { t, lang: i18n.getLang(), win });
    game.state.lastSharePayload = payload;
    audio.mechClick('equip');
    try {
      win.open?.(payload.xIntentUrl, '_blank', 'noopener,noreferrer');
      showToast(t('toast.shareXOpened'), '#00e5ff');
    } catch (_) {
      showToast(t('toast.shareFailed'), '#ffb020');
    }
    return payload;
  }

  async function shareResultCard() {
    const payload = buildSharePayload(game, { t, lang: i18n.getLang(), win });
    game.state.lastSharePayload = payload;
    audio.mechClick('equip');
    const res = await shareOrDownloadResultCard(game, payload, win, doc, { t, lang: i18n.getLang() });
    if (res.ok && res.method === 'share') {
      showToast(t('toast.cardShared'), '#00e58b');
    } else if (res.ok && res.method === 'download') {
      try {
        win.open?.(payload.xIntentUrl, '_blank', 'noopener,noreferrer');
        showToast(t('toast.cardDownloadedX'), '#00e58b');
      } catch (_) {
        showToast(t('toast.cardDownloaded'), '#00e58b');
      }
    } else if (!res.aborted) {
      showToast(t('result.cardFail'), '#ff70ab');
    }
    return res;
  }

  function exportBuildCard() {
    return shareResultCard();
  }

  return {
    setGameSpeed,
    maybeOpenOnboarding,
    openBreakthrough,
    chooseBreakthrough,
    renderRelicDraftChoices,
    openRelicDraft,
    chooseRelicDraft,
    inspectTitleCore,
    openTutorial,
    closeTutorial,
    stepTutorial,
    shareRunToX,
    shareResultCard,
    exportBuildCard,
    applyChallengeFromUrl,
    syncPreferencesUI,
    saveOrWarn,
    syncTuningUI,
    afterCustomDraftChange,
    resetPreferences,
    setLanguage,
    toggleMute,
    openConfirmModal,
    confirmModalCancel,
    confirmModalAccept,
    renderHelpActiveCore,
    openHelp,
    closeModal,
    openTuning,
    openCustomRules,
    toggleTunePeek,
    applyTune,
    resetCustomTuning,
    applyCustomToCurrentRun,
    startCustomRun,
    exportTuneJson,
    importTuneJson,
    renderTitleScreen,
    setTitleStep,
    openTitleSetup,
    closeTitleSetup,
    selectSetupMode,
    selectTitleCore,
    openRanking,
    setRankingTab,
    toggleRankingCoreFilter,
    setRankingCoreFilter,
    loadAndRenderRanking,
    renderRankingFromCache,
    submitOfficialScore,
    stepAscension,
    openVictoryModal,
    openCodex,
    setCodexTab,
    renderCodex,
    renderResultModal,
    onGameOver,
    copyRunShare,
    debugUnlockAll,
    debugAddCoins,
    debugSkipStage,
    regenCurrentStage
  };
}
