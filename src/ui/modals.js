import {
  TUNING_SCHEMA,
  calcOverdriveTarget,
  defaultTuning,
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
import { enterTacticalRoute } from '../core/tactical.js';
import { startStage } from '../core/simulation.js';

export function createModals({
  game,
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
  onLanguageChanged
}) {
  const t = (key, params) => i18n.t(key, params);

  function syncPreferencesUI() {
    doc.getElementById('prefNumbers').checked = game.preferences.numbers;
    doc.getElementById('prefMotion').checked = game.preferences.reduceMotion;
    const prefMute = doc.getElementById('prefMute');
    if (prefMute) prefMute.checked = audio.muted;
    doc.getElementById('btnMute').textContent = audio.muted ? '🔇' : '🔊';
    doc.getElementById('btnMute').setAttribute('aria-pressed', String(audio.muted));
    doc.body.classList.toggle('reduce-motion', reducedMotion());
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
  }

  function saveOrWarn() {
    if (!savePreferences(game)) showToast(t('toast.prefSaveFailed'), '#ffb020');
  }

  function syncTuningUI() {
    const ct = game.customTuning;
    doc.getElementById('trTacSlots').value = ct.tacSlots;
    doc.getElementById('tvTacSlots').textContent = ct.tacSlots;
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

  function openHelp() {
    closeLoadoutSheet();
    audio.mechClick('equip');
    doc.getElementById('helpOverlay').classList.add('open');
    doc.getElementById('btnHelpClose').focus();
  }

  function closeModal(id) {
    const el = doc.getElementById(id);
    if (!el) return;
    el.classList.remove('open');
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
  }

  function openTuning() {
    closeLoadoutSheet();
    syncPreferencesUI();
    audio.mechClick('equip');
    doc.getElementById('tuneOverlay').classList.add('open');
    doc.getElementById('btnSettingsClose')?.focus();
  }

  function openCustomRules() {
    closeModal('tuneOverlay');
    closeLoadoutSheet();
    syncTuningUI();
    audio.mechClick('equip');
    doc.getElementById('customOverlay').classList.add('open');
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
    const { isCustomRun, isDebugUsed } = game.state;
    if (isCustomRun && isDebugUsed) return 'CUSTOM · DEV';
    if (isDebugUsed) return 'DEV';
    if (isCustomRun) return 'CUSTOM';
    return '';
  }

  function renderTitleScreen() {
    const contWrap = doc.getElementById('titleContinueWrap');
    if (!contWrap) return;
    const hasActive = !!game.hasActiveRun && !game.state.runOver;
    contWrap.hidden = !hasActive;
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
  }

  function renderResultModal() {
    const { state } = game;
    const unranked = state.isCustomRun || state.isDebugUsed;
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

    const shareTag = (state.isCustomRun ? ' [CUSTOM]' : '') + (state.isDebugUsed ? ' [DEV]' : '');
    state.lastShareText = t('result.share', {
      mode: game.mode.toUpperCase(),
      tag: shareTag,
      stage: stageDisp,
      score: formatScore(state.runScore),
      chain: state.maxChainRun,
      eq: inv.equipped.length,
      max: maxS
    });

    const badge = `<span class="new-best-badge">${t('result.newBest')}</span>`;
    const best = game.records[game.mode];
    const bestStageDisp = game.mode === 'tactical'
      ? t('result.stageTac', { num: String(best.stage).padStart(2, '0') })
      : t('result.stageOvdBest', { area: Math.floor((best.stage - 1) / 3) + 1, sub: ((best.stage - 1) % 3) + 1 });

    const tag = runTagLabel();
    if (unranked) {
      doc.getElementById('resTitle').textContent = t('result.titleUnranked', { tag });
      doc.getElementById('resTitle').style.color = 'var(--amber)';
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
        `<div class="res-row"><span>${t('result.rowStage')}</span><span class="res-val-wrap">${isNewStage ? badge : ''}<span>${stageDisp}</span></span></div>` +
        `<div class="res-row"><span>${t('result.rowScore')}</span><span class="res-val-wrap">${isNewScore ? badge : ''}<span>${formatScore(state.runScore)}</span></span></div>` +
        `<div class="res-row"><span>${t('result.rowChain')}</span><span class="res-val-wrap">${isNewChain ? badge : ''}<span>${state.maxChainRun}</span></span></div>` +
        `<div class="res-row"><span>${t('result.rowRelics')}</span><span class="res-val-wrap"><span>${inv.equipped.length} / ${maxS}</span></span></div>` +
      `</div>` +
      `<div class="res-best-foot" style="margin-top:6px;">${t('result.bestFoot', { stage: bestStageDisp, score: formatScore(best.score), chain: best.chain })}</div>`;
  }

  function onGameOver() {
    game.state.runOver = true;
    game.hasActiveRun = false;
    clearRunSave(game);
    audio.chime(false);
    commitBestRecords(game);
    updateUI();
    renderResultModal();
    doc.getElementById('resultOverlay').classList.add('open');
  }

  function copyRunShare() {
    const text = game.state.lastShareText;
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

  return {
    syncPreferencesUI,
    saveOrWarn,
    syncTuningUI,
    afterCustomDraftChange,
    resetPreferences,
    setLanguage,
    toggleMute,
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
    renderResultModal,
    onGameOver,
    copyRunShare,
    debugUnlockAll,
    debugAddCoins,
    debugSkipStage,
    regenCurrentStage
  };
}
