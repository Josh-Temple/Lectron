import {
  TUNING_SCHEMA,
  calcOverdriveTarget,
  defaultTuning,
  validateTuning
} from '../data/config.js';
import {
  clearRunSave,
  commitBestRecords,
  curInv,
  maxSlots,
  relicCatalog,
  savePreferences
} from '../core/state.js';
import { enterTacticalRoute } from '../core/tactical.js';
import { startStage } from '../core/simulation.js';

export function createModals({
  game,
  doc,
  win,
  audio,
  debugEnabled,
  reducedMotion,
  showToast,
  pulseCoin,
  updateUI,
  renderShop,
  closeLoadoutSheet
}) {
  function syncPreferencesUI() {
    doc.getElementById('prefNumbers').checked = game.preferences.numbers;
    doc.getElementById('prefMotion').checked = game.preferences.reduceMotion;
    doc.getElementById('btnMute').textContent = audio.muted ? '🔇' : '🔊';
    doc.getElementById('btnMute').setAttribute('aria-pressed', String(audio.muted));
    doc.body.classList.toggle('reduce-motion', reducedMotion());
  }

  function saveOrWarn() {
    if (!savePreferences(game)) showToast('設定を端末に保存できません（このページ内では適用済み）', '#ffb020');
  }

  function syncTuningUI() {
    const { tuning } = game;
    doc.getElementById('trTacSlots').value = tuning.tacSlots;
    doc.getElementById('tvTacSlots').textContent = tuning.tacSlots;
    doc.getElementById('trOdSlots').value = tuning.odSlots;
    doc.getElementById('tvOdSlots').textContent = tuning.odSlots;
    doc.getElementById('trCurve').value = tuning.odCurve;
    doc.getElementById('tvCurve').textContent = tuning.odCurve + 'x';
    doc.getElementById('trProb').value = tuning.probMult;
    doc.getElementById('tvProb').textContent = tuning.probMult.toFixed(1) + 'x';
    doc.getElementById('trSpeed').value = tuning.speedMult;
    doc.getElementById('tvSpeed').textContent = tuning.speedMult.toFixed(1) + 'x';
    doc.getElementById('trAssist').value = tuning.assistRate;
    doc.getElementById('tvAssist').textContent = tuning.assistRate + '%';
    doc.getElementById('trInitLv').value = tuning.initBurstLv;
    doc.getElementById('trLvInc').value = tuning.refillLvInc;
    doc.getElementById('tvLv').textContent = `初期Lv.${tuning.initBurstLv} / 基準+${tuning.refillLvInc}`;
    doc.getElementById('jsonBox').value = JSON.stringify(tuning, null, 2);
  }

  function afterTuningChange() {
    if (game.mode === 'overdrive') game.state.targetScore = calcOverdriveTarget(game.state.stage, game.tuning.odCurve);
    syncTuningUI();
    updateUI();
  }

  function resetPreferences() {
    Object.assign(game.tuning, defaultTuning());
    game.preferences.numbers = false;
    game.preferences.reduceMotion = false;
    audio.muted = false;
    syncPreferencesUI();
    afterTuningChange();
    saveOrWarn();
  }

  function toggleMute() {
    audio.muted = !audio.muted;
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
    if (id === 'tuneOverlay') {
      game.state.peekMode = false;
      el.classList.remove('peek-mode');
      doc.getElementById('btnPeek').classList.remove('active-peek');
      if (el.contains(doc.activeElement)) doc.getElementById('btnTune').focus();
    } else if (id === 'helpOverlay') {
      if (el.contains(doc.activeElement)) doc.getElementById('btnHelp').focus();
    }
  }

  function openTuning() {
    closeLoadoutSheet();
    syncTuningUI();
    audio.mechClick('equip');
    doc.getElementById('tuneOverlay').classList.add('open');
    doc.getElementById('btnPeek').focus();
  }

  function toggleTunePeek() {
    game.state.peekMode = !game.state.peekMode;
    doc.getElementById('tuneOverlay').classList.toggle('peek-mode', game.state.peekMode);
    doc.getElementById('btnPeek').classList.toggle('active-peek', game.state.peekMode);
  }

  function applyTune() {
    const raw = Object.fromEntries(Object.entries(TUNING_SCHEMA).map(([key, v]) => [key, doc.getElementById(v[4]).value]));
    Object.assign(game.tuning, validateTuning(raw).values);
    afterTuningChange();
    saveOrWarn();
  }

  function exportTuneJson() {
    doc.getElementById('jsonBox').value = JSON.stringify(game.tuning, null, 2);
    showToast('設定JSONを更新しました', '#00e5ff');
  }

  function importTuneJson() {
    let obj;
    try { obj = JSON.parse(doc.getElementById('jsonBox').value); }
    catch (_) { showToast('⚠️ JSON構文エラー', '#ff2e7e'); return; }
    const result = validateTuning(obj);
    if (result.invalidRoot) { showToast('⚠️ 設定値エラー：JSONオブジェクトが必要です', '#ff2e7e'); return; }
    Object.assign(game.tuning, result.values);
    afterTuningChange();
    const detail = [
      result.ignored.length ? '無視 ' + result.ignored.length + '件' : '',
      result.adjusted.length ? '補正 ' + result.adjusted.length + '件' : ''
    ].filter(Boolean).join(' / ');
    const saved = savePreferences(game);
    showToast('設定JSONを適用' + (detail ? '（' + detail + '）' : '') + (saved ? '' : '・保存不可'), detail || !saved ? '#ffb020' : '#00e58b');
  }

  function onGameOver() {
    const { state } = game;
    state.runOver = true;
    clearRunSave(game);
    audio.chime(false);

    const prev = state.startBest || { stage: 0, score: 0, chain: 0 };
    const isNewStage = state.stage > prev.stage;
    const isNewScore = state.runScore > prev.score && state.runScore > 0;
    const isNewChain = state.maxChainRun > prev.chain && state.maxChainRun > 0;
    commitBestRecords(game);
    updateUI();

    const inv = curInv(game);
    const maxS = maxSlots(game);
    const area = Math.floor((state.stage - 1) / 3) + 1;
    const sub = ((state.stage - 1) % 3) + 1;
    const stageDisp = game.mode === 'tactical'
      ? `Stage ${String(state.stage).padStart(2, '0')}`
      : `Area ${area}-${sub} (S${state.stage})`;

    state.lastShareText =
      `⚡ Lectron [${game.mode.toUpperCase()}]\n` +
      `到達: ${stageDisp} | スコア: ${state.runScore.toLocaleString()} | 最大連鎖: ${state.maxChainRun} | 装備レリック: ${inv.equipped.length}/${maxS}\n` +
      `#Lectron`;

    const badge = '<span class="new-best-badge">NEW BEST</span>';
    const best = game.records[game.mode];
    const bestStageDisp = game.mode === 'tactical'
      ? `Stage ${String(best.stage).padStart(2, '0')}`
      : `Area ${Math.floor((best.stage - 1) / 3) + 1}-${((best.stage - 1) % 3) + 1}`;
    doc.getElementById('resTitle').textContent = (isNewStage || isNewScore || isNewChain) ? '🏆 NEW RECORD · RUN ENDED' : '💥 RUN ENDED';
    doc.getElementById('resTitle').style.color = (isNewStage || isNewScore || isNewChain) ? 'var(--amber)' : 'var(--pink)';
    doc.getElementById('resBody').innerHTML =
      `<div class="res-stats">` +
        `<div class="res-row"><span>モード</span><span class="res-val-wrap">${game.mode.toUpperCase()}</span></div>` +
        `<div class="res-row"><span>到達ステージ</span><span class="res-val-wrap">${isNewStage ? badge : ''}<span>${stageDisp}</span></span></div>` +
        `<div class="res-row"><span>累計スコア</span><span class="res-val-wrap">${isNewScore ? badge : ''}<span>${state.runScore.toLocaleString()}</span></span></div>` +
        `<div class="res-row"><span>最大連鎖</span><span class="res-val-wrap">${isNewChain ? badge : ''}<span>${state.maxChainRun}</span></span></div>` +
        `<div class="res-row"><span>装備レリック</span><span class="res-val-wrap"><span>${inv.equipped.length} / ${maxS}</span></span></div>` +
      `</div>` +
      `<div class="res-best-foot" style="margin-top:6px;">自己ベスト — ${bestStageDisp} · ${best.score.toLocaleString()} pt · ${best.chain} 連鎖</div>`;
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
        if (ok) showToast('📋 戦績テキストをコピーしました！', '#00e58b');
        else showToast('⚠️ クリップボードへコピーできませんでした', '#ffb020');
      } catch (_) {
        showToast('⚠️ クリップボードへコピーできませんでした', '#ffb020');
      }
    };
    const nav = win.navigator;
    if (nav?.clipboard && typeof nav.clipboard.writeText === 'function') {
      nav.clipboard.writeText(text).then(
        () => showToast('📋 戦績テキストをコピーしました！', '#00e58b'),
        fallbackCopy
      );
    } else {
      fallbackCopy();
    }
  }

  function debugUnlockAll() {
    if (!debugEnabled) return;
    const inv = curInv(game);
    relicCatalog(game).forEach(r => { if (!inv.owned.includes(r.id)) inv.owned.push(r.id); });
    showToast('🔓 全レリックを控えライブラリへ追加しました', '#00e58b');
    updateUI();
  }

  function debugAddCoins() {
    if (!debugEnabled) return;
    game.state.coins += 50;
    pulseCoin();
    showToast('+50🪙 付与しました', '#ffb020');
    if (doc.getElementById('shopOverlay').classList.contains('open')) renderShop();
    updateUI();
  }

  function debugSkipStage() {
    if (!debugEnabled) return;
    if (game.mode === 'tactical' && ['shop', 'blessing'].includes(game.tacticalRoute.phase)) return;
    closeModal('tuneOverlay');
    game.state.stage++;
    if (game.mode === 'tactical' && game.tacticalRoute.phase !== 'stage') enterTacticalRoute(game);
    else startStage(game, false);
  }

  function regenCurrentStage() {
    if (!debugEnabled) return;
    if (game.mode === 'tactical' && game.tacticalRoute.phase !== 'stage') return;
    closeModal('tuneOverlay');
    startStage(game, false);
  }

  return {
    syncPreferencesUI,
    saveOrWarn,
    syncTuningUI,
    afterTuningChange,
    resetPreferences,
    toggleMute,
    openHelp,
    closeModal,
    openTuning,
    toggleTunePeek,
    applyTune,
    exportTuneJson,
    importTuneJson,
    onGameOver,
    copyRunShare,
    debugUnlockAll,
    debugAddCoins,
    debugSkipStage,
    regenCurrentStage
  };
}
