import { createPlatformBridge } from './platform/bridge.js';
import {
  MAX_OVERDRIVE_REFILLS,
  TUNING_SCHEMA,
  overdriveAssistRate,
  overdriveHazards,
  overdriveRefillInc
} from './data/config.js';
import { OVERDRIVE_RELICS } from './data/relics.js';
import { calcUpgradeCost, calcUpgradeStats } from './data/upgrades.js';
import { createI18n, detectInitialLang } from './i18n/index.js';
import {
  clearRunSave,
  createGameContext,
  loadPreferences,
  loadRecords,
  prob,
  restoreRunState,
  savePreferences,
  saveRunState,
  shouldAutosaveStage
} from './core/state.js';
import {
  chooseTacticalBlessing,
  resolveTacticalEvent,
  restoreTacticalRoute,
  selectTacticalCard
} from './core/tactical.js';
import {
  buyOverdriveUpgrade,
  generateShopOffers,
  initializeOverdrivePool,
  rollOverdriveRelics,
  rollRelicDraftChoices,
  shopPrice,
  upgradePrice
} from './core/economy.js';
import {
  applyTacticalAnomalies,
  createEmptyBoard,
  makeDrop,
  populateGrid
} from './core/board.js';
import {
  activateCell,
  burstCell,
  finishTurn,
  hitCell,
  onBeamReflection,
  onStageClear,
  spawnDroplet,
  splitOnHit,
  startStage,
  stepChain,
  tickVisuals,
  triggerEscalationRefill
} from './core/simulation.js';
import { hasCoreSelectionUnlocked, loadMeta } from './core/meta.js';
import { createSeededRng, getDailyConfig } from './core/daily.js';
import { createAudioSys } from './audio/synth.js';
import { createAdaptiveBgm } from './audio/bgm.js';
import { bakeCloudSprites } from './render/sprites.js';
import { createTitleBg } from './render/titleBg.js';
import { drawBoard } from './render/renderer.js';
import { createHud } from './ui/hud.js';
import { createLoadout } from './ui/loadout.js';
import { createShop } from './ui/shop.js';
import { createModals } from './ui/modals.js';
import { createInput } from './ui/input.js';
import { createGamepad } from './ui/gamepad.js';
import { parseChallengeParams, sanitizeSeed } from './ui/share.js';
import { startOfficialRun } from './net/ranking.js';

export function bootApp(win = globalThis.window, opts = {}) {
  const doc = win.document;
  const canvas = doc.getElementById('board');
  const ctx = canvas.getContext('2d');
  const SearchParams = win.URLSearchParams || globalThis.URLSearchParams;
  const debugEnabled = new SearchParams(win.location.search).get('debug') === '1';
  const motionQuery = win.matchMedia('(prefers-reduced-motion: reduce)');
  const rng = opts.rng || (() => (win.Math || Math).random());

  const initialLang = detectInitialLang(opts.lang ?? win.navigator?.language);
  const i18n = createI18n(initialLang);
  const t = (key, params) => i18n.t(key, params);

  const platform = createPlatformBridge({ win, doc });
  platform.applyPlatformAttributes();

  const game = createGameContext({
    pathname: win.location.pathname,
    storage: win.localStorage,
    rng,
    initialLang
  });
  game.storage = platform.wrapStorage(win.localStorage, {
    storageKey: game.storageKey,
    recordsKey: game.recordsKey,
    metaKey: game.metaKey,
    runSaveKey: game.runSaveKey
  });

  const reducedMotion = () => game.preferences.reduceMotion || motionQuery.matches;
  const sprites = bakeCloudSprites(doc);
  const titleBg = createTitleBg({ win, doc, canvas: doc.getElementById('titleBgCanvas'), overlay: doc.getElementById('titleOverlay'), sprites, reducedMotion, rng: () => game.rng() });

  let shopTimer = null;
  let lastTs = 0;

  let hud;
  let loadout;
  let shop;
  let modals;
  let input;
  let gamepad;

  const audio = createAudioSys({
    win,
    onPulseChassis: () => hud.pulseChassis(),
    onDuckBgm: (depth, dur) => bgm?.duckBriefly?.(depth, dur),
    rng
  });
  const bgm = createAdaptiveBgm({ audio, win, doc });

  const isWideCockpit = () => (win.innerWidth || 0) >= 960 && (win.innerHeight || 0) >= 580;

  function resizeCanvas() {
    loadout?.syncDesktopDock();
    const wrap = doc.getElementById('boardWrap');
    if (wrap?.hidden) return;
    const wide = isWideCockpit();
    const onboardBanner = doc.getElementById('onboardingBanner');
    const bannerOffset = (onboardBanner && !onboardBanner.hidden) ? 42 : 0;
    const w = wrap ? wrap.clientWidth - 20 : win.innerWidth - 30;
    const h = (wrap ? wrap.clientHeight - 30 : win.innerHeight - 290) - bannerOffset;
    const maxBoard = wide ? 680 : 430;
    let size = Math.floor(Math.min(w, h, maxBoard));
    if (!Number.isFinite(size) || size < 210) {
      size = Math.min(wide ? 520 : 336, Math.max(140, win.innerWidth - 30), Math.max(140, w));
    }
    game.boardPx = size;
    const dpr = Math.min(win.devicePixelRatio || 1, 2);
    canvas.style.width = size + 'px';
    canvas.style.height = size + 'px';
    canvas.width = Math.floor(size * dpr);
    canvas.height = Math.floor(size * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function syncBgmState() {
    const inTitle = doc.getElementById('titleOverlay')?.classList.contains('open');
    const inShop = doc.getElementById('shopOverlay')?.classList.contains('open');
    const onRoute = game.mode === 'tactical' && game.tacticalRoute && game.tacticalRoute.phase !== 'stage';
    const isBoss = (game.mode === 'overdrive' && !!game.state.bossMod) ||
      (game.mode === 'tactical' && (game.tacticalRoute?.active === 'boss' || game.tacticalRoute?.currentCard?.kind === 'boss'));
    const isAnomaly = game.mode === 'tactical' && (
      game.tacticalRoute?.currentCard?.kind === 'anomaly' ||
      (typeof game.tacticalRoute?.active === 'string' && !game.tacticalRoute.active.startsWith('normal-') && !['boss', 'shop', 'supply', 'lab', 'legacy'].includes(game.tacticalRoute.active))
    );
    bgm.setIntensity({
      inMenu: Boolean(inTitle || inShop || onRoute || game.state.runOver),
      inCombat: Boolean(!inTitle && !inShop && !onRoute && !game.state.runOver),
      mode: game.mode,
      wave: game.state.wave || 1,
      stage: game.state.stage || 1,
      chain: game.state.chainCount || 0,
      isBoss,
      isAnomaly
    });
  }

  function applyStaticTranslations() {
    if (doc.documentElement) doc.documentElement.lang = i18n.getLang();
    if ('title' in doc) doc.title = t('app.title');
    if (typeof doc.querySelectorAll === 'function') {
      for (const el of doc.querySelectorAll('[data-i18n]')) {
        el.textContent = t(el.getAttribute('data-i18n'));
      }
      for (const el of doc.querySelectorAll('[data-i18n-html]')) {
        el.innerHTML = t(el.getAttribute('data-i18n-html'));
      }
      for (const el of doc.querySelectorAll('[data-i18n-title]')) {
        el.setAttribute('title', t(el.getAttribute('data-i18n-title')));
      }
      for (const el of doc.querySelectorAll('[data-i18n-aria]')) {
        el.setAttribute('aria-label', t(el.getAttribute('data-i18n-aria')));
      }
      for (const el of doc.querySelectorAll('[data-i18n-placeholder]')) {
        el.setAttribute('placeholder', t(el.getAttribute('data-i18n-placeholder')));
      }
    }
    for (const [, , , , id, labelKey] of Object.values(TUNING_SCHEMA)) {
      const inputEl = doc.getElementById(id);
      inputEl?.setAttribute('aria-label', t(labelKey));
    }
  }

  function onLanguageChanged() {
    applyStaticTranslations();
    modals.syncPreferencesUI();
    modals.syncTuningUI();
    hud.updateUI();
    if (game.mode === 'tactical' && game.tacticalRoute) {
      if (game.tacticalRoute.phase !== 'stage') hud.renderTacticalRoute();
      else hud.syncTacticalScreen();
    }
    if (doc.getElementById('loadoutSheet').classList.contains('open')) loadout.renderLoadout();
    if (doc.getElementById('helpOverlay')?.classList.contains('open')) modals.renderHelpActiveCore();
    if (doc.getElementById('shopOverlay').classList.contains('open')) {
      shop.updateShopHeading();
      shop.renderShop();
    }
    if (doc.getElementById('resultOverlay').classList.contains('open')) {
      modals.renderResultModal();
    }
    if (doc.getElementById('relicDraftOverlay')?.classList.contains('open')) {
      modals.renderRelicDraftChoices();
    }
    modals.renderTitleScreen();
    if (doc.getElementById('codexOverlay')?.classList.contains('open')) modals.renderCodex();
    if (doc.getElementById('rankingOverlay')?.classList.contains('open')) modals.renderRankingFromCache();
    gamepad?.updateHintBar();
    if (doc.activeElement === canvas) input.describeKeyboardCell();
  }

  hud = createHud({
    game,
    doc,
    win,
    canvas,
    audio,
    t,
    reducedMotion,
    resizeCanvas,
    renderLoadout: () => loadout.renderLoadout(),
    describeKeyboardCell: () => input.describeKeyboardCell(),
    isWideCockpit
  });

  loadout = createLoadout({
    game,
    doc,
    audio,
    t,
    renderMutationStatus: () => hud.renderMutationStatus(),
    renderTacticalRoute: () => hud.renderTacticalRoute(),
    updateUI: () => hud.updateUI(),
    isWideCockpit
  });

  shop = createShop({
    game,
    doc,
    audio,
    t,
    showToast: (m, c) => hud.showToast(m, c),
    pulseCoin: () => hud.pulseCoin(),
    renderMutationStatus: () => hud.renderMutationStatus(),
    updateUI: () => hud.updateUI(),
    closeModal: id => modals.closeModal(id),
    syncOnboardingBanner: () => hud.syncOnboardingBanner(),
    advanceOnboardingFromShop: () => hud.advanceOnboardingFromShop()
  });

  modals = createModals({
    game,
    platform,
    doc,
    win,
    audio,
    bgm,
    i18n,
    debugEnabled,
    reducedMotion,
    showToast: (m, c) => hud.showToast(m, c),
    pulseCoin: () => hud.pulseCoin(),
    updateUI: () => hud.updateUI(),
    renderShop: () => shop.renderShop(),
    closeLoadoutSheet: () => loadout.closeLoadoutSheet(),
    onLanguageChanged,
    syncTitleBg: () => titleBg.sync()
  });

  input = createInput({
    game,
    doc,
    win,
    canvas,
    audio,
    t,
    updateUI: () => hud.updateUI(),
    closeModal: id => modals.closeModal(id),
    closeLoadoutSheet: () => loadout.closeLoadoutSheet()
  });

  gamepad = createGamepad({
    game,
    doc,
    win,
    input,
    modals,
    loadout,
    shop,
    audio,
    t,
    onUserInteraction: () => bgm.start()
  });

  Object.assign(game.hooks, {
    t,
    isReducedMotion: reducedMotion,
    audio: (method, ...args) => audio[method]?.(...args),
    toast: (msg, color) => hud.showToast(msg, color),
    cutin: (text, color, ms) => hud.showCutin(text, color, ms),
    relicProc: id => hud.triggerRelicProc(id),
    pulseCoin: () => hud.pulseCoin(),
    bumpMultCore: () => hud.bumpMultCore(),
    flashAnomaly: msg => hud.flashAnomaly(msg),
    updateLiveHUD: () => hud.updateLiveHUD(),
    updateUI: () => hud.updateUI(),
    renderShop: () => shop.renderShop(),
    updateShopHeading: () => shop.updateShopHeading(),
    openShopModal: () => doc.getElementById('shopOverlay').classList.add('open'),
    openShop: (base, tap, interest) => shop.openShop(base, tap, interest),
    openBreakthrough: cb => modals.openBreakthrough(cb),
    openRelicDraft: (choices, cb) => modals.openRelicDraft(choices, cb),
    syncTacticalScreen: () => hud.syncTacticalScreen(),
    enterTacticalRoute: focus => { if (focus) doc.getElementById('routeMeta').focus(); },
    closeLoadoutSheet: () => loadout.closeLoadoutSheet(),
    clampKeyboardCell: () => input.clampKeyboardCell(),
    focusCanvas: () => canvas.focus(),
    focusShopExit: () => doc.getElementById('shopExit').focus(),
    onModeRestored: m => {
      doc.body.setAttribute('data-mode', m);
      doc.getElementById('btnTac').className = 'mode-btn ' + (m === 'tactical' ? 'active-tac' : '');
      doc.getElementById('btnOvd').className = 'mode-btn ' + (m === 'overdrive' ? 'active-ovd' : '');
    },
    onGameOver: () => modals.onGameOver(),
    onVictory: info => modals.openVictoryModal(info),
    startStage: (newRun, startOpts) => startStage(game, newRun, startOpts),
    scheduleShop: (fn, ms) => { shopTimer = win.setTimeout(fn, ms); },
    clearShopTimer: () => { win.clearTimeout(shopTimer); },
    clearPointers: () => input.clearPointers(),
    getMuted: () => audio.muted,
    setMuted: v => { audio.muted = v; },
    onLangRestored: lang => { i18n.setLang(lang); }
  });

  function renderFrame(ts) {
    drawBoard({
      game,
      ctx,
      canvas,
      doc,
      sprites,
      ts,
      keyboardCell: input.keyboardCell,
      previewCell: input.getPreviewCell(),
      clampKeyboardCell: input.clampKeyboardCell,
      reducedMotion
    });
  }

  function loop(ts) {
    gamepad.poll(ts);
    syncBgmState();
    const dt = Math.min(0.04, (ts - lastTs) / 1000 || 0.016) * input.playbackTempo();
    lastTs = ts;
    if (game.mode === 'tactical' && game.tacticalRoute.phase !== 'stage') {
      win.requestAnimationFrame(loop);
      return;
    }

    if (reducedMotion()) game.state.hitstop = 0;
    if (game.state.hitstopCd > 0) game.state.hitstopCd = Math.max(0, game.state.hitstopCd - dt);
    if (game.state.hitstop > 0) {
      game.state.hitstop = Math.max(0, game.state.hitstop - dt);
      renderFrame(ts);
      win.requestAnimationFrame(loop);
      return;
    }

    const chainSpeed = game.state.chainCount >= 60 ? 2.0 : game.state.chainCount >= 30 ? 1.5 : game.state.chainCount >= 15 ? 1.25 : 1.0;
    const simDt = dt * chainSpeed;
    const cellSize = game.boardPx / game.state.gridSize;
    const maxSpeed = game.droplets.reduce(
      (speed, d) => Math.max(speed, Math.hypot(d.vx, d.vy)),
      game.mode === 'overdrive' ? game.boardPx * 0.92 * game.tuning.speedMult : 0
    );
    const rawSteps = Math.max(1, Math.ceil(simDt * maxSpeed / (cellSize * 0.4)));
    const steps = game.mode === 'tactical' ? Math.min(8, rawSteps) : Math.min(32, rawSteps);
    for (let i = 0; i < steps; i++) {
      stepChain(game, dt / steps, simDt / steps);
      if (!game.state.busy && !game.droplets.length && !game.state.pendingRefill) break;
    }

    tickVisuals(game, dt);
    const titleVisible = doc.getElementById('titleOverlay')?.classList?.contains('open');
    if (doc.visibilityState !== 'hidden' && !titleVisible) {
      renderFrame(ts);
    }
    win.requestAnimationFrame(loop);
  }

  function openTitleScreen() {
    if (!game.state.runOver) {
      if (game.mode === 'tactical' && game.tacticalRoute && game.tacticalRoute.phase !== 'stage') {
        saveRunState(game, 'route');
      } else if (doc.getElementById('shopOverlay').classList.contains('open')) {
        saveRunState(game, 'shop');
      } else if (shouldAutosaveStage(game)) {
        saveRunState(game, 'stage');
      }
      game.hasActiveRun = true;
    }
    audio.mechClick('equip');
    modals.renderTitleScreen();
    modals.setTitleStep('main');
    doc.getElementById('titleOverlay')?.classList.add('open');
    titleBg.sync();
    hud.syncOnboardingBanner();
  }

  function continueFromTitle() {
    bgm.start();
    game.hasActiveRun = true;
    modals.closeModal('titleOverlay');
    titleBg.sync();
    audio.mechClick('equip');
    hud.syncOnboardingBanner();
    resizeCanvas();
  }

  function startDailyRun(dateKey, opts = {}) {
    const shouldPrompt = game.hasActiveRun && !game.state.runOver && !opts.skipConfirm &&
      (opts.useConfirmModal === true || (opts.useConfirmModal !== false && typeof win.getComputedStyle === 'function'));
    if (shouldPrompt) {
      modals.openConfirmModal({
        title: t('confirm.overwriteTitle'),
        message: t('title.confirmOverwrite'),
        onConfirm: () => startDailyRun(dateKey, { ...opts, skipConfirm: true })
      });
      return;
    }
    const effectiveDate = dateKey || game.challengeDailyDate || undefined;
    const cfg = getDailyConfig(effectiveDate);
    game.challengeDailyDate = null;
    doc.getElementById('btnTitleDaily')?.classList.remove('is-challenge-target');
    bgm.start();
    clearRunSave(game);
    game.rng = createSeededRng(cfg.seed);
    game.mode = cfg.mode;
    doc.body.setAttribute('data-mode', cfg.mode);
    doc.getElementById('btnTac').className = 'mode-btn ' + (cfg.mode === 'tactical' ? 'active-tac' : '');
    doc.getElementById('btnOvd').className = 'mode-btn ' + (cfg.mode === 'overdrive' ? 'active-ovd' : '');
    modals.closeModal('resultOverlay');
    modals.closeModal('shopOverlay');
    modals.closeModal('customOverlay');
    modals.closeModal('victoryOverlay');
    modals.closeModal('breakthroughOverlay');
    modals.closeModal('relicDraftOverlay');
    modals.closeModal('titleOverlay');
    titleBg.sync();
    loadout.closeLoadoutSheet();
    audio.mechClick('equip');
    game.hasActiveRun = true;
    startStage(game, true, { custom: false, coreId: cfg.coreId, ascension: 0, dailyDate: cfg.dateKey });
    startOfficialRun(cfg.mode, { fetch: win.fetch }).then(res => {
      if (res?.runToken && !game.state.runOver && game.mode === cfg.mode) {
        game.state.runToken = res.runToken;
      }
    }).catch(() => {});
    resizeCanvas();
  }

  function finishVictoryRun() {
    modals.closeModal('victoryOverlay');
    modals.closeModal('shopOverlay');
    modals.closeModal('breakthroughOverlay');
    modals.closeModal('relicDraftOverlay');
    modals.onGameOver();
  }

  function continueEndlessRun() {
    modals.closeModal('victoryOverlay');
    audio.mechClick('equip');
  }

  let confirmPulseActive = false;

  function runConfirmPulse(triggerEl, callback) {
    if (confirmPulseActive) return;
    audio.mechClick('equip');
    if (!triggerEl || reducedMotion()) {
      callback();
      return;
    }
    confirmPulseActive = true;
    triggerEl.classList?.remove('is-confirm-pulse');
    triggerEl.classList?.add('is-confirm-pulse');
    win.setTimeout(() => {
      triggerEl.classList?.remove('is-confirm-pulse');
      confirmPulseActive = false;
      callback();
    }, 420);
  }

  function selectModeFromTitle(m, triggerEl = null, opts = {}) {
    const mode = m === 'tactical' ? 'tactical' : 'overdrive';
    game.setupMode = mode;
    const proceed = () => {
      if (hasCoreSelectionUnlocked(game)) {
        modals.openTitleSetup(mode);
      } else {
        game.selectedCoreId = 'standard';
        if (game.selectedAscension) {
          game.selectedAscension.tactical = 0;
          game.selectedAscension.overdrive = 0;
        }
        startModeFromTitle(mode);
      }
    };
    if (opts.immediate) {
      audio.mechClick('equip');
      proceed();
      return;
    }
    runConfirmPulse(triggerEl, proceed);
  }

  function launchFromRunSetup(triggerEl = null, opts = {}) {
    const mode = game.setupMode === 'tactical' ? 'tactical' : 'overdrive';
    const proceed = () => startModeFromTitle(mode);
    if (opts.immediate) {
      audio.mechClick('equip');
      proceed();
      return;
    }
    runConfirmPulse(triggerEl, proceed);
  }

  function startModeFromTitle(m, opts = {}) {
    bgm.start();
    const shouldPrompt = game.hasActiveRun && !game.state.runOver && !opts.skipConfirm &&
      (opts.useConfirmModal === true || (opts.useConfirmModal !== false && typeof win.getComputedStyle === 'function'));
    if (shouldPrompt) {
      modals.openConfirmModal({
        title: t('confirm.overwriteTitle'),
        message: t('title.confirmOverwrite'),
        onConfirm: () => startModeFromTitle(m, { ...opts, skipConfirm: true })
      });
      return;
    }
    clearRunSave(game);
    game.mode = m;
    game.setupMode = m;
    doc.body.setAttribute('data-mode', m);
    doc.getElementById('btnTac').className = 'mode-btn ' + (m === 'tactical' ? 'active-tac' : '');
    doc.getElementById('btnOvd').className = 'mode-btn ' + (m === 'overdrive' ? 'active-ovd' : '');
    modals.closeModal('resultOverlay');
    modals.closeModal('shopOverlay');
    modals.closeModal('customOverlay');
    modals.closeModal('breakthroughOverlay');
    modals.closeModal('relicDraftOverlay');
    modals.closeModal('titleOverlay');
    titleBg.sync();
    loadout.closeLoadoutSheet();
    audio.mechClick('equip');
    game.hasActiveRun = true;
    const rawSeed = doc.getElementById('inputSeedRun')?.value || '';
    const cleanSeed = sanitizeSeed(rawSeed);
    game.challengeDailyDate = null;
    if (cleanSeed) {
      game.rng = createSeededRng(`lectron-seed:${m}:${cleanSeed}`);
    } else {
      game.rng = game.baseRng;
    }
    const coreSelectionOpen = hasCoreSelectionUnlocked(game);
    const asc = coreSelectionOpen ? (game.selectedAscension?.[m] || 0) : 0;
    if (!coreSelectionOpen) game.selectedCoreId = 'standard';
    startStage(game, true, {
      custom: false,
      coreId: coreSelectionOpen ? game.selectedCoreId : 'standard',
      ascension: asc,
      seed: cleanSeed || undefined
    });
    game.state.submittedRank = null;
    game.state.submittedRankSource = null;
    game.state.runToken = null;
    if (!cleanSeed) {
      startOfficialRun(m, { fetch: win.fetch }).then(res => {
        if (res?.runToken && !game.state.runOver && game.mode === m) {
          game.state.runToken = res.runToken;
        }
      }).catch(() => {});
    }
    resizeCanvas();
  }

  function returnToTitleFromResult() {
    modals.closeModal('resultOverlay');
    game.hasActiveRun = false;
    modals.renderTitleScreen();
    doc.getElementById('titleOverlay')?.classList.add('open');
    titleBg.sync();
  }

  function restartRun(opts = {}) {
    const isInteractive = typeof win.getComputedStyle === 'function';
    const shouldPrompt = game.hasActiveRun && !game.state.runOver && !opts.skipConfirm &&
      (opts.useConfirmModal === true || (opts.useConfirmModal !== false && isInteractive && (game.state.stage > 1 || game.state.tappedThisStage)));
    if (shouldPrompt) {
      modals.openConfirmModal({
        title: t('confirm.overwriteTitle'),
        message: t('title.confirmOverwrite'),
        onConfirm: () => restartRun({ ...opts, skipConfirm: true })
      });
      return;
    }
    const prevCoreId = game.state.coreId;
    const prevAscension = game.state.ascension || 0;
    clearRunSave(game);
    modals.closeModal('resultOverlay');
    modals.closeModal('shopOverlay');
    modals.closeModal('customOverlay');
    modals.closeModal('victoryOverlay');
    modals.closeModal('breakthroughOverlay');
    modals.closeModal('relicDraftOverlay');
    loadout.closeLoadoutSheet();
    audio.mechClick('equip');
    game.rng = game.baseRng;
    game.hasActiveRun = true;
    startStage(game, true, { custom: false, coreId: prevCoreId, ascension: prevAscension });
    game.state.submittedRank = null;
    game.state.submittedRankSource = null;
    game.state.runToken = null;
    const activeMode = game.mode;
    startOfficialRun(activeMode, { fetch: win.fetch }).then(res => {
      if (res?.runToken && !game.state.runOver && game.mode === activeMode) game.state.runToken = res.runToken;
    }).catch(() => {});
  }

  function switchMode(m, opts = {}) {
    if (game.mode === m) return;
    const isInteractive = typeof win.getComputedStyle === 'function';
    const shouldPrompt = game.hasActiveRun && !game.state.runOver && !opts.skipConfirm &&
      (opts.useConfirmModal === true || (opts.useConfirmModal !== false && isInteractive && (game.state.stage > 1 || game.state.tappedThisStage)));
    if (shouldPrompt) {
      modals.openConfirmModal({
        title: t('confirm.overwriteTitle'),
        message: t('title.confirmOverwrite'),
        onConfirm: () => switchMode(m, { ...opts, skipConfirm: true })
      });
      return;
    }
    clearRunSave(game);
    game.mode = m;
    game.rng = game.baseRng;
    doc.body.setAttribute('data-mode', m);
    doc.getElementById('btnTac').className = 'mode-btn ' + (m === 'tactical' ? 'active-tac' : '');
    doc.getElementById('btnOvd').className = 'mode-btn ' + (m === 'overdrive' ? 'active-ovd' : '');
    modals.closeModal('resultOverlay');
    modals.closeModal('shopOverlay');
    modals.closeModal('customOverlay');
    modals.closeModal('victoryOverlay');
    modals.closeModal('breakthroughOverlay');
    modals.closeModal('relicDraftOverlay');
    loadout.closeLoadoutSheet();
    audio.mechClick('equip');
    startStage(game, true, { custom: false });
    startOfficialRun(m, { fetch: win.fetch }).then(res => {
      if (res?.runToken && !game.state.runOver && game.mode === m) game.state.runToken = res.runToken;
    }).catch(() => {});
    resizeCanvas();
  }

  function setWindowMode(mode) {
    game.preferences.windowMode = ['windowed', 'borderless', 'fullscreen'].includes(mode) ? mode : 'windowed';
    platform.setWindowMode(game.preferences.windowMode);
    modals.syncPreferencesUI();
    savePreferences(game);
  }

  function setUiScale(scale) {
    game.preferences.uiScale = platform.applyUiScale(scale);
    modals.syncPreferencesUI();
    savePreferences(game);
    resizeCanvas();
  }

  function quitDesktopApp() {
    return platform.quitApp();
  }

  function openDemoWishlist() {
    return platform.openStorePage();
  }

  Object.assign(win, {
    switchMode,
    setWindowMode,
    setUiScale,
    quitDesktopApp,
    openDemoWishlist,
    restartRun,
    openTitleScreen,
    openTitleSetup: modals.openTitleSetup,
    closeTitleSetup: modals.closeTitleSetup,
    continueFromTitle,
    selectModeFromTitle,
    selectSetupMode: modals.selectSetupMode,
    launchFromRunSetup,
    startModeFromTitle,
    returnToTitleFromResult,
    openRanking: modals.openRanking,
    setRankingTab: modals.setRankingTab,
    toggleRankingCoreFilter: modals.toggleRankingCoreFilter,
    setRankingCoreFilter: modals.setRankingCoreFilter,
    submitOfficialScore: modals.submitOfficialScore,
    toggleMute: modals.toggleMute,
    setLanguage: modals.setLanguage,
    openHelp: modals.openHelp,
    openCodex: modals.openCodex,
    setCodexTab: modals.setCodexTab,
    selectTitleCore: modals.selectTitleCore,
    stepAscension: modals.stepAscension,
    startDailyRun,
    finishVictoryRun,
    continueEndlessRun,
    closeModal: modals.closeModal,
    confirmModalCancel: modals.confirmModalCancel,
    confirmModalAccept: modals.confirmModalAccept,
    openTuning: modals.openTuning,
    openCustomRules: modals.openCustomRules,
    toggleTunePeek: modals.toggleTunePeek,
    applyTune: modals.applyTune,
    resetCustomTuning: modals.resetCustomTuning,
    applyCustomToCurrentRun: modals.applyCustomToCurrentRun,
    startCustomRun: modals.startCustomRun,
    exportTuneJson: modals.exportTuneJson,
    importTuneJson: modals.importTuneJson,
    resetPreferences: modals.resetPreferences,
    copyRunShare: modals.copyRunShare,
    shareRunToX: modals.shareRunToX,
    shareResultCard: modals.shareResultCard,
    exportBuildCard: modals.exportBuildCard,
    setGameSpeed: modals.setGameSpeed,
    chooseBreakthrough: modals.chooseBreakthrough,
    chooseRelicDraft: modals.chooseRelicDraft,
    openTutorial: modals.openTutorial,
    closeTutorial: modals.closeTutorial,
    stepTutorial: modals.stepTutorial,
    dismissOnboardingBanner: hud.dismissOnboardingBanner,
    toggleLoadoutSheet: loadout.toggleLoadoutSheet,
    closeLoadoutSheet: loadout.closeLoadoutSheet,
    rerollShop: shop.rerollShop,
    nextStageFromShop: shop.nextStageFromShop,
    cancelArmedTool: input.cancelArmedTool,
    debugUnlockAll: modals.debugUnlockAll,
    debugAddCoins: modals.debugAddCoins,
    debugSkipStage: modals.debugSkipStage,
    regenCurrentStage: modals.regenCurrentStage
  });

  // Boot sequence
  loadPreferences(game);
  loadRecords(game);
  loadMeta(game);
  platform.applyUiScale(game.preferences.uiScale);
  if (platform.isDesktop) {
    platform.setWindowMode(game.preferences.windowMode);
    platform.hydrateFromDesktop(win.localStorage, {
      storageKey: game.storageKey,
      recordsKey: game.recordsKey,
      metaKey: game.metaKey,
      runSaveKey: game.runSaveKey
    }, () => {
      loadPreferences(game);
      loadRecords(game);
      loadMeta(game);
      platform.applyUiScale(game.preferences.uiScale);
      modals.syncPreferencesUI();
      modals.renderTitleScreen();
    });
  }
  for (const [, min, max, step, id, labelKey] of Object.values(TUNING_SCHEMA)) {
    const inputEl = doc.getElementById(id);
    inputEl.min = min;
    inputEl.max = max;
    inputEl.step = step;
    inputEl.setAttribute('aria-label', t(labelKey));
  }
  doc.getElementById('debugBench').hidden = !debugEnabled;
  for (const [id, key] of [['prefNumbers', 'numbers'], ['prefMotion', 'reduceMotion']]) {
    doc.getElementById(id).addEventListener('change', e => {
      game.preferences[key] = e.target.checked;
      modals.syncPreferencesUI();
      modals.saveOrWarn();
    });
  }
  const prefMute = doc.getElementById('prefMute');
  prefMute?.addEventListener('change', e => {
    audio.muted = e.target.checked;
    bgm.sync();
    modals.syncPreferencesUI();
    if (!audio.muted) audio.mechClick('equip');
    modals.saveOrWarn();
  });
  const prefBgmVol = doc.getElementById('prefBgmVol');
  prefBgmVol?.addEventListener('input', e => {
    game.preferences.bgmVolume = Math.max(0, Math.min(100, Math.round(Number(e.target.value) || 0)));
    bgm.start();
    modals.syncPreferencesUI();
    modals.saveOrWarn();
  });
  const prefSfxVol = doc.getElementById('prefSfxVol');
  prefSfxVol?.addEventListener('input', e => {
    game.preferences.sfxVolume = Math.max(0, Math.min(100, Math.round(Number(e.target.value) || 0)));
    modals.syncPreferencesUI();
    modals.saveOrWarn();
  });
  motionQuery.addEventListener?.('change', modals.syncPreferencesUI);
  input.bindEvents();
  applyStaticTranslations();
  modals.syncPreferencesUI();
  modals.syncTuningUI();
  resizeCanvas();

  const restoreDeps = {
    restoreTacticalRoute,
    createEmptyBoard,
    makeDrop,
    populateGrid,
    initializeOverdrivePool,
    generateShopOffers
  };
  const restored = restoreRunState(game, restoreDeps);
  game.hasActiveRun = !!restored;
  if (!restored) startStage(game, true, { custom: false });
  modals.renderTitleScreen();
  modals.setTitleStep('main');
  doc.getElementById('titleOverlay')?.classList.add('open');
  titleBg.sync();
  const bootChallenge = parseChallengeParams(win.location?.search || '');
  if (bootChallenge.hasChallenge) {
    modals.applyChallengeFromUrl(bootChallenge);
  }
  hud.syncOnboardingBanner();
  loadout.syncDesktopDock();
  modals.renderHelpActiveCore();

  win.addEventListener('resize', resizeCanvas);
  win.addEventListener('load', resizeCanvas);
  win.requestAnimationFrame(loop);

  return {
    game,
    i18n,
    state: game.state,
    tuning: game.tuning,
    customTuning: game.customTuning,
    preferences: game.preferences,
    records: game.records,
    meta: () => game.meta,
    openCodex: modals.openCodex,
    setCodexTab: modals.setCodexTab,
    selectTitleCore: modals.selectTitleCore,
    AudioSys: audio,
    bgm,
    gamepad,
    platform,
    getGrid: () => game.grid,
    getArcs: () => game.arcs,
    drawBoard: renderFrame,
    loop,
    hitCell: (...args) => hitCell(game, ...args),
    burstCell: (...args) => burstCell(game, ...args),
    onGameOver: modals.onGameOver,
    openShop: shop.openShop,
    buyOverdriveUpgrade: id => buyOverdriveUpgrade(game, id),
    calcUpgradeCost,
    calcUpgradeStats,
    spawnDroplet: (...args) => spawnDroplet(game, ...args),
    getDroplets: () => game.droplets,
    triggerEscalationRefill: () => triggerEscalationRefill(game),
    generateShopOffers: opts => generateShopOffers(game, opts),
    rollRelicDraftChoices: (count, customRng) => rollRelicDraftChoices(game, count, customRng),
    openRelicDraft: modals.openRelicDraft,
    chooseRelicDraft: modals.chooseRelicDraft,
    inspectTitleCore: modals.inspectTitleCore,
    getOnboardingStep: hud.getOnboardingStep,
    titleBg,
    getOffers: () => game.shopOffers,
    getMode: () => game.mode,
    getRoute: () => game.tacticalRoute,
    selectTacticalCard: id => selectTacticalCard(game, id),
    resolveTacticalEvent: choice => resolveTacticalEvent(game, choice),
    chooseTacticalBlessing: id => chooseTacticalBlessing(game, id),
    onStageClear: () => onStageClear(game),
    finishTurn: () => finishTurn(game),
    makeDrop: (...args) => makeDrop(game, ...args),
    createEmptyBoard: size => createEmptyBoard(game, size),
    getBumpers: () => game.bumpers,
    activateCell: (r, c) => activateCell(game, r, c),
    applyTacticalAnomalies: () => applyTacticalAnomalies(game),
    saveRunState: phase => saveRunState(game, phase),
    startStage: (newRun, startOpts) => startStage(game, newRun, startOpts),
    stepChain: (dt, simDt) => stepChain(game, dt, simDt),
    playbackTempo: input.playbackTempo,
    rollOverdriveRelics: (catalog, customRng) => rollOverdriveRelics(game, catalog, customRng),
    shopPrice: offer => shopPrice(game, offer),
    OVERDRIVE_RELICS,
    overdriveAssistRate: (stage, level, wave, base = game.tuning.assistRate) => overdriveAssistRate(stage, level, wave, base),
    overdriveRefillInc: (stage, level, wave, base = game.tuning.refillLvInc) => overdriveRefillInc(stage, level, wave, base),
    overdriveHazards,
    MAX_OVERDRIVE_REFILLS,
    upgradePrice: id => upgradePrice(game, id),
    prob: base => prob(game, base),
    onBeamReflection: () => onBeamReflection(game),
    splitOnHit: (r, c, beam) => splitOnHit(game, r, c, beam),
    openTitleScreen,
    openTitleSetup: modals.openTitleSetup,
    closeTitleSetup: modals.closeTitleSetup,
    continueFromTitle,
    selectModeFromTitle,
    selectSetupMode: modals.selectSetupMode,
    launchFromRunSetup,
    startModeFromTitle,
    returnToTitleFromResult,
    openRanking: modals.openRanking,
    setRankingTab: modals.setRankingTab,
    toggleRankingCoreFilter: modals.toggleRankingCoreFilter,
    setRankingCoreFilter: modals.setRankingCoreFilter,
    loadAndRenderRanking: modals.loadAndRenderRanking,
    submitOfficialScore: modals.submitOfficialScore,
    shareRunToX: modals.shareRunToX,
    shareResultCard: modals.shareResultCard,
    isWideCockpit,
    resizeCanvas
  };
}

if (typeof window !== 'undefined' && typeof document !== 'undefined' && !globalThis.__LECTRON_NO_AUTOBOOT__) {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => bootApp(window));
  } else {
    bootApp(window);
  }
}
