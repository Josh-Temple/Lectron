import { OVERDRIVE_STAGE_TRAIT_MAP } from '../data/anomalies.js';
import { normalizeCoreId } from '../data/cores.js';
import { renderIcon } from './icons.js';
import { getAreaTheme } from '../data/config.js';
import { MAX_TACTICAL_TAPS, TOOLS, formatBestStage, formatGold, waveColor } from '../data/config.js';
import { relicIcon } from '../data/relics.js';
import { calcUpgradeStats } from '../data/upgrades.js';
import { beamRangeCells } from '../core/simulation.js';
import {
  countRemainingDrops,
  curInv,
  formatScore,
  hasRelic,
  maxSlots,
  overdriveStartingTaps,
  relicCatalog,
  saveRunState,
  shouldAutosaveStage
} from '../core/state.js';
import {
  chooseTacticalBlessing,
  isTacticalFreezeBoss,
  labBenchRelic,
  labRareAvailable,
  resolveTacticalEvent,
  selectTacticalCard,
  tacticalBoss,
  tacticalCard,
  tacticalTraits
} from '../core/tactical.js';

export function createHud({
  game,
  doc,
  win,
  canvas,
  audio,
  t,
  reducedMotion,
  resizeCanvas,
  renderLoadout,
  describeKeyboardCell,
  isWideCockpit = () => false
}) {
  let toastTimer = null;
  let beatTimer = null;
  let anomalyFeedbackTimer = null;
  const procTimers = {};

  function showToast(msg, color = '#ffb020') {
    const el = doc.getElementById('toast');
    el.textContent = msg;
    el.style.borderColor = color;
    el.classList.add('show');
    win.clearTimeout(toastTimer);
    toastTimer = win.setTimeout(() => el.classList.remove('show'), 1800);
  }

  function pulseChassis() {
    if (reducedMotion()) return;
    const ch = doc.getElementById('boardChassis');
    if (!ch) return;
    ch.classList.add('pulse-beat');
    win.clearTimeout(beatTimer);
    beatTimer = win.setTimeout(() => ch.classList.remove('pulse-beat'), 75);
  }

  function pulseCoin() {
    const el = doc.getElementById('coinBadge');
    if (!el || reducedMotion()) return;
    el.classList.remove('pulse');
    void el.offsetWidth;
    el.classList.add('pulse');
    win.setTimeout(() => el.classList.remove('pulse'), 180);
  }

  function bumpMultCore() {
    const el = doc.getElementById('multCore');
    if (!el) return;
    el.classList.remove('bump');
    void el.offsetWidth;
    el.classList.add('bump');
    win.setTimeout(() => el.classList.remove('bump'), 140);
  }

  function showCutin(text, color = '#ffb020', ms = 1100) {
    const el = doc.getElementById('cutin');
    el.textContent = text;
    el.style.borderColor = color;
    el.style.color = color;
    el.classList.add('show');
    win.clearTimeout(el._t);
    el._t = win.setTimeout(() => el.classList.remove('show'), ms);
  }

  function renderRelicProcLog() {
    const entries = game.state.tapRelicLog || [];
    const html = !entries.length
      ? `<span class="proc-log-empty">${t('hud.procLogEmpty')}</span>`
      : entries.slice(-5).map(e =>
        `<span class="proc-log-chip">${t(`relic.${e.id}.short`)} x${e.count}</span>`
      ).join('');
    for (const id of ['relicProcLog', 'desktopProcLog']) {
      const logEl = doc.getElementById(id);
      if (logEl) logEl.innerHTML = html;
    }
  }

  const TUTORIAL_SEEN_KEY = 'lectron.tutorialSeen.v1';
  const TUTORIAL_STEP_KEY = 'lectron.tutorialStep.v1';

  function getOnboardingStep() {
    try {
      if (win.localStorage?.getItem(TUTORIAL_SEEN_KEY) === '1') return 3;
      const raw = win.localStorage?.getItem(TUTORIAL_STEP_KEY);
      if (raw !== null && raw !== '') {
        const n = Number(raw);
        if (Number.isInteger(n) && n >= 0 && n <= 3) return n;
      }
    } catch (_) {}
    return 0;
  }

  function setOnboardingStep(step) {
    const clamped = Math.max(0, Math.min(3, Math.floor(Number(step) || 0)));
    try {
      win.localStorage?.setItem(TUTORIAL_STEP_KEY, String(clamped));
      if (clamped >= 3) win.localStorage?.setItem(TUTORIAL_SEEN_KEY, '1');
    } catch (_) {}
  }

  function isTutorialSeen() {
    return getOnboardingStep() >= 3;
  }

  function markTutorialSeen() {
    setOnboardingStep(3);
  }

  function advanceOnboardingFromShop() {
    if (getOnboardingStep() === 1) {
      setOnboardingStep(2);
    }
    syncOnboardingBanner();
  }

  function dismissOnboardingBanner() {
    markTutorialSeen();
    const banner = doc.getElementById('onboardingBanner');
    const shopBanner = doc.getElementById('shopOnboardingBanner');
    const deck = doc.getElementById('relicDeck');
    if (deck) deck.classList.remove('onboard-highlight');
    if (shopBanner) shopBanner.hidden = true;
    if (banner && !banner.hidden) {
      banner.hidden = true;
      banner.removeAttribute?.('data-step');
      resizeCanvas();
    }
  }

  function syncOnboardingBanner() {
    const banner = doc.getElementById('onboardingBanner');
    const shopBanner = doc.getElementById('shopOnboardingBanner');
    const deck = doc.getElementById('relicDeck');
    if (!banner && !shopBanner) return;
    const inTitle = Boolean(doc.getElementById('titleOverlay')?.classList?.contains('open'));
    const inShop = Boolean(doc.getElementById('shopOverlay')?.classList?.contains('open'));
    const onRoute = game.mode === 'tactical' && game.tacticalRoute && game.tacticalRoute.phase !== 'stage';
    let step = getOnboardingStep();

    if (step === 0 && game.state.tappedThisStage) {
      setOnboardingStep(1);
      step = 1;
    } else if (step === 2 && game.state.stage >= 2 && game.state.tappedThisStage) {
      setOnboardingStep(3);
      step = 3;
    }

    const showStep1 = step === 0 && !inTitle && !inShop && !onRoute && !game.state.runOver &&
      game.state.stage === 1 && !game.state.tappedThisStage;
    const showStep2 = (step === 1 || (game.mode === 'tactical' && step === 0)) && !inTitle && inShop && !game.state.runOver;
    const showStep3 = step === 2 && !inTitle && !inShop && !onRoute && !game.state.runOver &&
      game.state.stage >= 2 && !game.state.tappedThisStage;

    if (shopBanner) {
      shopBanner.hidden = !showStep2;
      if (showStep2) {
        const sBadge = doc.getElementById('shopOnboardBadge');
        const sTxt = doc.getElementById('shopOnboardText');
        if (sBadge) sBadge.textContent = t('onboard.step2Badge');
        if (sTxt) sTxt.textContent = t(game.mode === 'tactical' ? 'onboard.step2HintTac' : 'onboard.step2Hint');
      }
    }

    if (deck) {
      deck.classList.toggle('onboard-highlight', showStep3);
    }

    if (banner) {
      const shouldShow = showStep1 || showStep3;
      const wasHidden = Boolean(banner.hidden);
      banner.hidden = !shouldShow;
      if (shouldShow) {
        const activeStep = showStep1 ? '1' : '3';
        banner.setAttribute?.('data-step', activeStep);
        if (banner.dataset) banner.dataset.step = activeStep;
        const badge = doc.getElementById('onboardBadge');
        const txt = doc.getElementById('onboardText');
        if (badge) badge.textContent = t(showStep1 ? 'onboard.step1Badge' : 'onboard.step3Badge');
        if (txt) txt.textContent = t(showStep1 ? 'onboard.step1Hint' : 'onboard.step3Hint');
      } else {
        banner.removeAttribute?.('data-step');
      }
      if (wasHidden !== banner.hidden) resizeCanvas();
    }
  }

  function renderDesktopCockpit() {
    const { state } = game;
    const cid = normalizeCoreId(state.coreId);
    const coreEl = doc.getElementById('cockpitCoreVal');
    if (coreEl) coreEl.textContent = t(`core.${cid}.name`);
    const coreDescEl = doc.getElementById('cockpitCoreDesc');
    if (coreDescEl) {
      const desc = t(`core.${cid}.desc`);
      coreDescEl.textContent = desc;
      coreDescEl.setAttribute('title', desc);
    }
    const rngEl = doc.getElementById('cockpitRangeVal');
    if (rngEl) {
      const cells = beamRangeCells(game, { forPreview: true });
      rngEl.textContent = t('hud.rangeChip', { val: Number.isFinite(cells) ? String(cells) : '∞' });
    }
    const scoreEl = doc.getElementById('cockpitScoreVal');
    if (scoreEl) scoreEl.textContent = formatScore(state.runScore || 0);
    const chainEl = doc.getElementById('cockpitChainVal');
    if (chainEl) chainEl.textContent = String(state.maxChainRun || 0);
  }

  function triggerRelicProc(id) {
    const log = game.state.tapRelicLog || (game.state.tapRelicLog = []);
    const existing = log.find(e => e.id === id);
    if (existing) existing.count++;
    else log.push({ id, count: 1 });
    renderRelicProcLog();
    const slot = doc.querySelector(`.relic-slot[data-relic-id="${id}"]`);
    if (!slot) return;
    slot.classList.remove('proc');
    void slot.offsetWidth;
    slot.classList.add('proc');
    win.clearTimeout(procTimers[id]);
    procTimers[id] = win.setTimeout(() => slot.classList.remove('proc'), 380);
  }

  function flashAnomaly(message) {
    const badge = doc.getElementById('tacBoardMeta');
    const feedback = doc.getElementById('anomalyFeedback');
    win.clearTimeout(anomalyFeedbackTimer);
    feedback.textContent = message;
    feedback.hidden = !message;
    badge.classList.toggle('anomaly-flash', !!message && !reducedMotion());
    if (!message) return;
    anomalyFeedbackTimer = win.setTimeout(() => {
      badge.classList.remove('anomaly-flash');
      feedback.hidden = true;
    }, reducedMotion() ? 650 : 900);
  }

  function renderMutationStatus() {
    const isOvd = game.mode === 'overdrive';
    const m = game.state.inv.overdrive.mutations;
    const inlineEl = doc.getElementById('deckMutInline');
    inlineEl.hidden = !isOvd;
    if (isOvd) {
      inlineEl.innerHTML =
        `<span class="${m.cross ? 'm-on' : ''}" style="${m.cross ? 'color:#ff7ab8' : ''}">✕${m.cross}</span>` +
        `<span class="${m.golden ? 'm-on' : ''}" style="${m.golden ? 'color:#ffb020' : ''}">◆${m.golden}</span>` +
        `<span class="${m.prism ? 'm-on' : ''}" style="${m.prism ? 'color:#c084fc' : ''}">△${m.prism}</span>`;
    }
    const barHtml = isOvd
      ? `<div class="mut-bar-cell"><span>${t('hud.mutCrossLabel')}</span><strong style="color:${m.cross ? '#ff7ab8' : 'var(--mute)'}">Lv.${m.cross} (+${m.cross * 12}%)</strong></div>` +
        `<div class="mut-bar-cell"><span>${t('hud.mutGoldenLabel')}</span><strong style="color:${m.golden ? '#ffb020' : 'var(--mute)'}">Lv.${m.golden} (+${m.golden * 10}%)</strong></div>` +
        `<div class="mut-bar-cell"><span>${t('hud.mutPrismLabel')}</span><strong style="color:${m.prism ? '#c084fc' : 'var(--mute)'}">Lv.${m.prism} (+${m.prism * 8}%)</strong></div>`
      : '';
    for (const id of ['loadoutMutBar', 'shopMutBar']) {
      const el = doc.getElementById(id);
      el.hidden = !isOvd;
      if (isOvd) el.innerHTML = barHtml;
    }
  }

  function renderOvdTapStatus() {
    if (game.mode !== 'overdrive') return;
    const { state } = game;
    const baseMax = overdriveStartingTaps(game);
    const pipCount = Math.max(baseMax, state.taps);
    const ovdRow = doc.getElementById('ovdTapsRow');
    ovdRow.classList.toggle('onetry-cover', !!(state.bossMod && state.bossMod.id === 'onetap'));
    const pipsEl = doc.getElementById('ovdTapPips');
    let pHtml = '';
    for (let i = 0; i < pipCount; i++) {
      const lit = i < state.taps;
      pHtml += `<div class="ovd-tap-pip${lit ? ' lit' : ''}${lit && state.taps <= 1 ? ' urgent' : ''}"></div>`;
    }
    pipsEl.innerHTML = pHtml;
    const notes = [];
    if (state.mirrorShieldActive) notes.push(t('hud.mirrorOn'));
    const recLv = state.inv.overdrive.upgrades.pulse_recycle || 0;
    if (recLv > 0) {
      const recSt = calcUpgradeStats('pulse_recycle', recLv);
      if (state.recycleEarnedStage < recSt.stageCap) {
        const need = recSt.req + state.recycleEarnedStage * recSt.stepInc;
        notes.push(t('hud.recycleProgress', { cur: state.recycleProgress, need }));
      } else {
        notes.push(t('hud.recycleMax'));
      }
    } else if (state.snowballBonus) {
      notes.push(t('hud.basePtsBonus', { val: state.snowballBonus }));
    }
    doc.getElementById('ovdTapNote').textContent = notes.join(' · ');
  }

  function updateLiveHUD() {
    const { state } = game;
    doc.getElementById('valCoins').textContent = game.mode === 'overdrive' ? formatGold(state.coins) : state.coins;
    if (game.mode === 'tactical') {
      doc.getElementById('valRemCells').textContent = countRemainingDrops(game);
      const valTaps = doc.getElementById('valTapsTac');
      valTaps.textContent = `${state.taps} / ${state.maxTaps}`;
      valTaps.classList.toggle('low', state.taps <= 2);
      const magEl = doc.getElementById('magCells');
      let magHtml = '';
      for (let i = 0; i < state.maxTaps; i++) {
        const filled = i < state.taps;
        magHtml += `<div class="mag-cell${filled ? ' filled' : ''}${filled && state.taps <= 2 ? ' low' : ''}"></div>`;
      }
      magEl.style.gridTemplateColumns = `repeat(${state.maxTaps}, minmax(0, 1fr))`;
      magEl.innerHTML = magHtml;

      const reqChain = hasRelic(game, 'chain_tax') ? 2 : 3;
      const curMod = state.chainCount % reqChain;
      doc.getElementById('chainPipLbl').textContent = t('hud.chainRecover', { req: reqChain });
      const pipEl = doc.getElementById('chainPips');
      let pipHtml = '';
      for (let i = 0; i < reqChain; i++) {
        pipHtml += `<div class="c-pip${i < curMod ? ' lit' : ''}"></div>`;
      }
      pipEl.innerHTML = pipHtml;
    } else {
      doc.getElementById('valScoreOvd').textContent = formatScore(state.score);
      doc.getElementById('valTargetOvd').textContent = `/ ${formatScore(state.targetScore)}`;
      const pct = Math.min(100, (state.score / Math.max(1, state.targetScore)) * 100);
      const fill = doc.getElementById('pressureFill');
      fill.style.width = pct.toFixed(1) + '%';
      fill.classList.toggle('cleared', state.score >= state.targetScore);

      const wc = waveColor(state.wave);
      doc.getElementById('boardChassis').style.setProperty('--wave-col', wc);
      const mc = doc.getElementById('multCore');
      mc.style.borderColor = wc;
      doc.getElementById('valMult').style.color = wc;
      doc.getElementById('valMult').textContent = `×${state.waveMult >= 1e6 ? state.waveMult.toExponential(1) : state.waveMult}`;
      doc.getElementById('valWaveSub').textContent = (state.bossMod && state.bossMod.id === 'onetap')
        ? t('hud.waveSub2x', { wave: state.wave })
        : t('hud.waveSub', { wave: state.wave });
      renderOvdTapStatus();
    }
    renderDesktopCockpit();
  }

  function updateUI() {
    const { state } = game;
    const theme = getAreaTheme(state.stage);
    if (doc.body?.dataset) doc.body.dataset.theme = theme.id;
    if (doc.body?.style?.setProperty) {
      doc.body.style.setProperty('--board-floor', theme.boardFloor);
      doc.body.style.setProperty('--board-grid-line', theme.gridLine);
      doc.body.style.setProperty('--area-accent', theme.accent);
    }
    const isTac = game.mode === 'tactical';
    doc.getElementById('tacGaugeRow').style.display = isTac ? 'flex' : 'none';
    doc.getElementById('ovdGaugeRow').style.display = isTac ? 'none' : 'flex';
    doc.getElementById('tacScoreReadout').style.display = isTac ? 'inline' : 'none';

    const area = Math.floor((state.stage - 1) / 3) + 1;
    const sub = ((state.stage - 1) % 3) + 1;
    doc.getElementById('valStage').textContent = isTac
      ? t('hud.stageTac', { num: String(state.stage).padStart(2, '0') })
      : t('hud.stageOvd', { area, sub });
    doc.getElementById('subStage').textContent = t('hud.stageMeta', { size: state.gridSize, lv: state.burstLv });

    const best = game.records[game.mode];
    const hudBest = doc.getElementById('hudBest');
    if (best && best.stage > 0) {
      hudBest.hidden = false;
      hudBest.textContent = t('hud.bestChip', { best: formatBestStage(game.mode, best.stage) });
      hudBest.title = t('hud.bestTitle', {
        mode: game.mode.toUpperCase(),
        stage: best.stage,
        score: formatScore(best.score),
        chain: best.chain
      });
    } else {
      hudBest.hidden = true;
    }

    const runBadge = doc.getElementById('runModeBadge');
    if (state.isCustomRun && state.isDebugUsed) {
      runBadge.hidden = false;
      runBadge.className = 'tag-chip dev-badge';
      runBadge.textContent = t('hud.customDevBadge');
    } else if (state.isDebugUsed) {
      runBadge.hidden = false;
      runBadge.className = 'tag-chip dev-badge';
      runBadge.textContent = t('hud.devBadge');
    } else if (state.isCustomRun) {
      runBadge.hidden = false;
      runBadge.className = 'tag-chip custom-badge';
      runBadge.textContent = t('hud.customBadge');
    } else if (state.isSeededRun) {
      runBadge.hidden = false;
      runBadge.className = 'tag-chip seeded-badge';
      runBadge.textContent = t('hud.seededBadge');
    } else {
      runBadge.hidden = true;
      runBadge.textContent = '';
    }

    const badgeWrap = doc.getElementById('stageBadgeWrap');
    if (isTac) {
      const chips = [];
      if (isTacticalFreezeBoss(game)) {
        const nextFreeze = state.freezeTurnCount % 2 === 1;
        chips.push(`<span class="tag-chip ${nextFreeze ? 'freeze-warn' : 'freeze-safe'}">${t(nextFreeze ? 'hud.freezeNext' : 'hud.freezeIn2')}</span>`);
      }
      const unlocks = [];
      if (state.stage >= 3) unlocks.push(t('hud.unlockDiag'));
      if (state.stage >= 5) unlocks.push(t('hud.unlockBumper'));
      if (state.stage >= 7) unlocks.push(t('hud.unlockFreeze'));
      if (state.stage >= 9) unlocks.push(t('hud.unlockArmor'));
      if (state.stage >= 11) unlocks.push(t('hud.unlockW2'));
      if (state.stage >= 13) unlocks.push(t('hud.unlockLv5'));
      if (unlocks.length) chips.push(`<span class="tag-chip">${unlocks.join('·')}</span>`);
      badgeWrap.innerHTML = chips.join('');
    } else {
      const chips = [];
      if (state.bossMod) {
        chips.push(`<span class="tag-chip boss">${t('hud.bossTag', { name: t(`boss.${state.bossMod.id}.name`) })}</span>`);
      }
      if (state.stageTrait && state.stageTrait !== 'standard' && OVERDRIVE_STAGE_TRAIT_MAP[state.stageTrait]) {
        const tr = OVERDRIVE_STAGE_TRAIT_MAP[state.stageTrait];
        const trName = t(`odTrait.${tr.id}.name`);
        const trRule = t(`odTrait.${tr.id}.rule`);
        chips.push(`<span class="tag-chip trait-chip" title="${trRule}">${renderIcon(tr.icon, { size: 11 })} ${trName}</span>`);
      }
      badgeWrap.innerHTML = chips.join('');
      renderOvdTapStatus();
    }

    updateLiveHUD();
    renderMutationStatus();
    if (isWideCockpit()) renderLoadout();
    if (doc.activeElement === canvas) describeKeyboardCell();

    const strip = doc.getElementById('statusStrip');
    const bLeft = doc.getElementById('bannerLeft');
    const bRight = doc.getElementById('bannerRight');
    const chassis = doc.getElementById('boardChassis');
    chassis.classList.remove('aim-swap', 'aim-boom', 'mirror-on');
    strip.className = 'status-strip';
    if (state.mirrorShieldActive) chassis.classList.add('mirror-on');

    const legendHtml = `<span class="excite-legend" title="${t('hud.legendTitle')}">
      <span class="leg-cloud" style="width:10px;height:10px;color:#00d8ff;"></span>
      <span class="leg-cloud" style="width:13px;height:13px;color:#00e58b;"></span>
      <span class="leg-cloud" style="width:16px;height:16px;color:#ff7a2b;"></span>
      <span class="leg-cloud" style="width:19px;height:19px;color:#ff2e7e;"></span>
    </span>`;

    if (state.activeTool) {
      strip.classList.add('aim-mode');
      if (state.activeTool === 'blast') {
        strip.classList.add('aim-boom');
        chassis.classList.add('aim-boom');
        bLeft.textContent = t('hud.bannerBlast');
      } else if (state.activeTool === 'swap') {
        chassis.classList.add('aim-swap');
        bLeft.textContent = state.swapFirst ? t('hud.bannerSwap2') : t('hud.bannerSwap1');
      } else if (state.activeTool === 'phase_shift') {
        chassis.classList.add('aim-swap');
        bLeft.textContent = t('hud.bannerPhaseShift');
      } else if (state.activeTool === 'push_one') {
        chassis.classList.add('aim-swap');
        bLeft.textContent = state.swapFirst ? t('hud.bannerPush2') : t('hud.bannerPush1');
      } else if (state.activeTool === 'bumper_flip') {
        chassis.classList.add('aim-swap');
        bLeft.textContent = t('hud.bannerBumperFlip');
      } else if (state.activeTool === 'relay_node') {
        chassis.classList.add('aim-swap');
        bLeft.textContent = t('hud.bannerRelayNode');
      }
      bRight.textContent = t('hud.cancel');
    } else if (isTac) {
      bLeft.textContent = state.wave2Preview ? t('hud.bannerWave2') : t('hud.bannerDefault');
      bRight.innerHTML = legendHtml;
    } else {
      bLeft.textContent = (state.bossMod && state.bossMod.id === 'wind')
        ? t('hud.bannerWind')
        : t('hud.bannerOvd');
      bRight.innerHTML = state.chainCount > 0
        ? `<span style="color:#ffb020;font-weight:900;">${t('hud.chainBadge', { count: state.chainCount })}</span>`
        : legendHtml;
    }

    const tBar = doc.getElementById('toolBar');
    tBar.innerHTML = '';
    curInv(game).tools.forEach((tid, idx) => {
      const tool = TOOLS.find(x => x.id === tid);
      if (!tool) return;
      const btn = doc.createElement('button');
      const armedCls = state.activeTool === tid ? (tid === 'blast' ? ' armed-boom' : ' armed-swap') : '';
      btn.className = 'tool-btn' + armedCls;
      btn.innerHTML = `${renderIcon(tool.icon, { size: 13 })} <span>${t(`tool.${tool.id}.name`)}</span>`;
      btn.onclick = e => {
        if (state.busy) return;
        if (tid === 'mirror') {
          state.mirrorShieldActive = true;
          curInv(game).tools.splice(idx, 1);
          audio.reflect(true);
          showCutin(t('cutin.mirrorShield'), '#00e5ff', 850);
          updateUI();
          if (!state.tappedThisStage && shouldAutosaveStage(game)) saveRunState(game, 'stage');
        } else {
          state.activeTool = state.activeTool === tid ? null : tid;
          state.swapFirst = null;
          audio.mechClick('equip');
          updateUI();
        }
        if (e.detail === 0) canvas.focus();
      };
      tBar.appendChild(btn);
    });

    if (isTac && hasRelic(game, 'phase_shift')) {
      const btn = doc.createElement('button');
      btn.className = 'tool-btn skill-btn' + (state.activeTool === 'phase_shift' ? ' armed-swap' : '');
      btn.textContent = t('hud.skillPhaseShift') + (state.phaseShiftUsed ? t('hud.skillUsed') : '');
      btn.disabled = state.phaseShiftUsed;
      btn.onclick = e => {
        if (state.busy || state.phaseShiftUsed) return;
        state.activeTool = state.activeTool === 'phase_shift' ? null : 'phase_shift';
        state.swapFirst = null;
        audio.mechClick('equip');
        updateUI();
        if (e.detail === 0) canvas.focus();
      };
      tBar.appendChild(btn);
    }
    if (isTac && hasRelic(game, 'push_one')) {
      const btn = doc.createElement('button');
      btn.className = 'tool-btn skill-btn' + (state.activeTool === 'push_one' ? ' armed-swap' : '');
      btn.textContent = t('hud.skillPushOne') + (state.pushUsed ? t('hud.skillUsed') : '');
      btn.disabled = state.pushUsed;
      btn.onclick = e => {
        if (state.busy || state.pushUsed) return;
        state.activeTool = state.activeTool === 'push_one' ? null : 'push_one';
        state.swapFirst = null;
        audio.mechClick('equip');
        updateUI();
        if (e.detail === 0) canvas.focus();
      };
      tBar.appendChild(btn);
    }
    if (isTac && hasRelic(game, 'bumper_flip')) {
      const btn = doc.createElement('button');
      btn.className = 'tool-btn skill-btn' + (state.activeTool === 'bumper_flip' ? ' armed-swap' : '');
      btn.textContent = t('hud.skillBumperFlip') + (state.bumperFlipUsed ? t('hud.skillUsed') : '');
      btn.disabled = state.bumperFlipUsed;
      btn.onclick = e => {
        if (state.busy || state.bumperFlipUsed) return;
        state.activeTool = state.activeTool === 'bumper_flip' ? null : 'bumper_flip';
        state.swapFirst = null;
        audio.mechClick('equip');
        updateUI();
        if (e.detail === 0) canvas.focus();
      };
      tBar.appendChild(btn);
    }
    if (isTac && hasRelic(game, 'relay_node')) {
      const btn = doc.createElement('button');
      btn.className = 'tool-btn skill-btn' + (state.activeTool === 'relay_node' ? ' armed-swap' : '');
      btn.textContent = t('hud.skillRelayNode') + (state.relayNodeUsed ? t('hud.skillUsed') : '');
      btn.disabled = state.relayNodeUsed;
      btn.onclick = e => {
        if (state.busy || state.relayNodeUsed) return;
        state.activeTool = state.activeTool === 'relay_node' ? null : 'relay_node';
        state.swapFirst = null;
        audio.mechClick('equip');
        updateUI();
        if (e.detail === 0) canvas.focus();
      };
      tBar.appendChild(btn);
    }
    const rngChip = doc.getElementById('hudRangeChip');
    if (rngChip) {
      const cells = beamRangeCells(game, { forPreview: true });
      rngChip.textContent = t('hud.rangeChip', { val: Number.isFinite(cells) ? String(cells) : '∞' });
    }
    renderRelicProcLog();
    renderDesktopCockpit();
    syncOnboardingBanner();
    if (tBar.children.length === 0) {
      tBar.innerHTML = `<div class="tool-empty-note">${t('hud.toolEmpty')}</div>`;
    }

    const inv = curInv(game);
    const cat = relicCatalog(game);
    const maxS = maxSlots(game);
    const benchCount = inv.owned.filter(id => !inv.equipped.includes(id)).length;
    const canSwap = !state.tappedThisStage && !state.busy && !state.stageCleared;
    const deck = doc.getElementById('relicDeck');
    deck.classList.toggle('unlocked', canSwap);
    doc.getElementById('lockLabel').textContent = canSwap
      ? (isTac ? t('hud.lockUnlockedTac') : t('hud.lockUnlockedOvd'))
      : (isTac ? t('hud.lockLockedTac') : t('hud.lockLockedOvd'));
    doc.getElementById('slotSummary').textContent = t('hud.slotSummary', { eq: inv.equipped.length, max: maxS, bench: benchCount });

    const slotsEl = doc.getElementById('relicSlots');
    slotsEl.classList.toggle('compact', maxS >= 7);
    let sHtml = '';
    inv.equipped.forEach(id => {
      const r = cat.find(x => x.id === id);
      const label = r ? (maxS >= 7 ? t(`relic.${r.id}.short`) : t(`relic.${r.id}.name`)) : id;
      sHtml += `<div class="relic-slot" data-relic-id="${id}">${relicIcon(id)}<span>${label}</span></div>`;
    });
    const emptyCount = Math.max(0, Math.min(maxS - inv.equipped.length, maxS >= 7 ? 3 : maxS));
    for (let i = 0; i < emptyCount; i++) {
      sHtml += `<div class="relic-slot empty-slot">＋</div>`;
    }
    slotsEl.innerHTML = sHtml;
  }

  function renderTacticalRoute() {
    const { area, open, deck, phase, choices, blessings } = game.tacticalRoute;
    const header = doc.getElementById('routeMeta');
    const zone = area <= 3 ? t('route.area', { area }) : t('route.depth', { depth: area - 3 });
    header.textContent = t('route.meta', {
      zone,
      cards: open.length + deck.length,
      boss: t(`tacBoss.${tacticalBoss(game).id}.name`)
    });
    const earned = Object.entries(blessings).map(([id, rank]) => t(`blessing.${id}.name`) + (rank > 1 ? ` ×${rank}` : ''));
    doc.getElementById('routeBlessings').textContent = earned.length ? t('route.blessingsPrefix', { list: earned.join(' / ') }) : '';
    doc.getElementById('routeBlessings').hidden = !earned.length;
    const list = doc.getElementById('routeActions');
    list.innerHTML = '';
    function action(icon, name, rule, reward, run, disabled = false) {
      const button = doc.createElement('button');
      button.type = 'button';
      button.className = 'route-card';
      button.disabled = disabled;
      button.innerHTML = `<span aria-hidden="true" class="route-icon">${renderIcon(icon, { size: 18 })}</span>
        <span class="route-copy"><strong>${name}</strong><span>${rule}</span></span>
        <span class="route-reward">${reward}</span>`;
      button.onclick = run;
      list.appendChild(button);
    }
    if (phase === 'cards') {
      for (const id of open.length ? open : ['boss']) {
        const { icon, name, rule, reward } = tacticalCard(game, id);
        action(icon, name, rule, reward, () => selectTacticalCard(game, id));
      }
    } else if (phase === 'supply') {
      action('route_supply', t('route.supplyHealName'), t('route.supplyHealRule'), t('route.supplyHealReward'), () => resolveTacticalEvent(game, 'heal'));
      action('route_supply_cap', t('route.supplyCapName'), t('route.supplyCapRule'), t('route.supplyCapReward'),
        () => resolveTacticalEvent(game, 'capacity'), game.state.maxTaps >= MAX_TACTICAL_TAPS);
    } else if (phase === 'lab') {
      const rare = labRareAvailable(game).length;
      const bench = labBenchRelic(game);
      action('route_lab', t('route.labRareName'), rare ? t('route.labRareRule') : t('route.labRareEmpty'),
        t('route.labRareReward'), () => resolveTacticalEvent(game, 'rare'), !rare || game.state.taps < 3);
      action('coin', t('route.labSellName'), bench ? t('route.labSellRule', { name: t(`relic.${bench.id}.name`) }) : t('route.labSellEmpty'),
        t('route.labSellReward'), () => resolveTacticalEvent(game, 'sell'), !bench);
      action('back', t('route.labLeaveName'), t('route.labLeaveRule'), '', () => resolveTacticalEvent(game, 'leave'));
    } else if (phase === 'blessing') {
      for (const id of choices) {
        action('blessing', t(`blessing.${id}.name`), t(`blessing.${id}.rule`), t('route.blessingReward'), () => chooseTacticalBlessing(game, id));
      }
    }
  }

  function syncTacticalScreen() {
    const route = game.mode === 'tactical' ? game.tacticalRoute : null;
    const onRoute = !!route && route.phase !== 'stage';
    doc.getElementById('boardChassis').classList.toggle('mirror-boundary', tacticalTraits(game).includes('mirror'));
    flashAnomaly('');
    const panel = doc.getElementById('routePanel');
    panel.hidden = !onRoute;
    panel.inert = route?.phase === 'shop';
    for (const id of ['statusStrip', 'boardWrap', 'thumbDeck', 'tacBoardHeader']) {
      doc.getElementById(id).hidden = onRoute || (id === 'tacBoardHeader' && !route);
    }
    const sheet = doc.getElementById('loadoutSheet');
    const wide = isWideCockpit();
    doc.getElementById(!wide && onRoute ? 'routeTray' : 'loadoutHome').appendChild(sheet);
    sheet.classList.toggle('open', wide || onRoute);
    sheet.inert = !(wide || onRoute);
    doc.getElementById('btnCloseLoadout').hidden = wide || onRoute;
    doc.getElementById('relicDeck').setAttribute('aria-expanded', String(wide || onRoute));
    if (onRoute) {
      renderTacticalRoute();
      renderLoadout();
    } else {
      const card = route ? tacticalCard(game, route.active) : null;
      const isFreezeBoss = isTacticalFreezeBoss(game);
      const rules = tacticalTraits(game).map(id => t(isFreezeBoss && id === 'freeze' ? 'anomaly.freezeBossRule' : `anomaly.${id}.rule`));
      if (card) doc.getElementById('tacBoardMeta').innerHTML =
        `${renderIcon(card.icon, { size: 13 })} <span>${card.name} · ${rules.length ? rules.join(' / ') : card.rule}</span>`;
      resizeCanvas();
    }
  }

  return {
    showToast,
    pulseChassis,
    pulseCoin,
    bumpMultCore,
    showCutin,
    triggerRelicProc,
    flashAnomaly,
    renderMutationStatus,
    renderOvdTapStatus,
    updateLiveHUD,
    updateUI,
    renderTacticalRoute,
    syncTacticalScreen,
    getOnboardingStep,
    advanceOnboardingFromShop,
    syncOnboardingBanner,
    dismissOnboardingBanner
  };
}
