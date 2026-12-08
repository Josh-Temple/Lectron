import { OVERDRIVE_RELICS } from '../data/relics.js';
import {
  MAX_BUMPER_BOUNCES,
  MAX_DROPLETS,
  MAX_OVERDRIVE_LEVEL,
  MAX_OVERDRIVE_REFILLS,
  MAX_REACTOR_PROCS_PER_TURN,
  calcOverdriveTarget,
  defaultTuning,
  isTuningCustom,
  overdriveHazards,
  overdriveRefillInc,
  waveColor,
  waveTempo
} from '../data/config.js';
import { BOSS_MODS, OVERDRIVE_PROTOCOL_MAP, OVERDRIVE_STAGE_TRAITS } from '../data/anomalies.js';
import { calcUpgradeStats, defaultUpgrades } from '../data/upgrades.js';
import {
  addFloater,
  commitBestRecords,
  countBenchRelics,
  countRemainingDrops,
  curInv,
  hasRelic,
  maxSlots,
  newOverdriveEconomy,
  overdriveOpeningLevel,
  overdriveStartingTaps,
  prob,
  saveRunState,
  shouldAutosaveStage,
  spawnParticles,
  spawnRing,
  triggerHitstop
} from './state.js';
import { CORE_PASSIVES, normalizeCoreId } from '../data/cores.js';
import { ascensionEffects, clampAscension } from '../data/ascension.js';
import {
  recordBossDefeated,
  recordDailyResult,
  recordOfficialVictory,
  recordGoldSnapshot,
  recordIonization,
  recordReflection,
  recordRelicDiscovery,
  recordThreatSeen
} from './meta.js';
import {
  blessingRank,
  completeTacticalCard,
  enterTacticalRoute,
  newTacticalArea,
  offerTacticalBlessings,
  tacticalBoss,
  tacticalTraits
} from './tactical.js';
import { awardGold, rollRelicDraftChoices, syncOpeningEconomy } from './economy.js';
import {
  createEmptyBoard,
  makeDrop,
  populateGrid,
  settleTacticalAnomalies,
  thawOpeningCells
} from './board.js';

export function startStage(game, newRun = false, opts = {}) {
  const { state } = game;
  game.hooks.clearShopTimer();
  if (newRun) {
    if (opts.custom === true) {
      Object.assign(game.tuning, defaultTuning(), game.customTuning);
      state.isCustomRun = isTuningCustom(game.tuning);
    } else {
      Object.assign(game.tuning, defaultTuning());
      state.isCustomRun = false;
    }
    state.isDebugUsed = false;
    state.stage = 1;
    state.maxTaps = 15;
    game.tacticalRoute = game.mode === 'tactical' ? newTacticalArea(game) : null;
    state.coins = 4;
    state.runScore = 0;
    state.maxChainRun = 0;
    state.snowballBonus = 0;
    state.miningProgress = 0;
    state.reactorMult = 1;
    state.odEconomy = newOverdriveEconomy();
    state.runOver = false;
    const cid = normalizeCoreId(opts?.coreId ?? game.selectedCoreId ?? state.coreId);
    const ascLv = clampAscension(opts?.ascension ?? 0);
    const asc = ascensionEffects(ascLv);
    state.coreId = cid;
    state.ascension = ascLv;
    state.victoryAchieved = false;
    state.breakthroughs = [];
    state.activeProtocol = null;
    state.offeredProtocol = null;
    state.freeRerolls = 0;
    state.rerollWaveBonus = 0;
    state.rerollCharges = 0;
    state.runToken = null;
    state.submittedRank = null;
    state.submittedRankSource = null;
    state.isDailyRun = Boolean(opts?.dailyDate);
    state.dailyDate = typeof opts?.dailyDate === 'string' ? opts.dailyDate : null;
    const rawSeed = typeof opts?.seed === 'string' ? opts.seed.trim() : '';
    state.isSeededRun = Boolean(rawSeed) && !state.isDailyRun;
    state.customSeed = state.isSeededRun ? rawSeed : '';
    const tacBaseTaps = (cid === 'glass' ? 6 : cid === 'ionizer' ? 9 : 10) - asc.tapPenalty;
    state.taps = game.mode === 'tactical' ? Math.max(4, tacBaseTaps) : 5;
    state.maxTaps = cid === 'glass' ? 10 : 15;
    const baseCoins = cid === 'broker' ? 10 : cid === 'mirror' ? 3 : 4;
    state.coins = Math.max(1, baseCoins - asc.coinPenalty);
    state.startBest = { ...game.records[game.mode] };
    const inv = curInv(game);
    inv.owned = [];
    inv.equipped = [];
    inv.tools = game.mode === 'tactical' ? ['swap'] : ['blast'];
    inv.mutations = { cross: 0, golden: 0, prism: 0 };
    inv.upgrades = defaultUpgrades();
    if (cid === 'mirror') {
      const rid = game.mode === 'tactical' ? 'edge_reflect_2' : 'wall_reflect';
      inv.owned.push(rid);
      inv.equipped.push(rid);
      inv.tools.push('mirror');
      recordRelicDiscovery(game, rid);
    } else if (cid === 'cryo') {
      if (!inv.tools.includes('blast') || inv.tools.length < 3) inv.tools.push('blast');
    } else if (cid === 'ionizer' && game.mode === 'overdrive') {
      inv.upgrades.pre_charge = 1;
    } else if (cid === 'chaos') {
      const pool = game.mode === 'tactical'
        ? ['overcharge_det', 'thaw_wave', 'armor_breaker']
        : OVERDRIVE_RELICS.filter(r => r.rarity === 'rare').map(r => r.id);
      if (pool.length) {
        const rid = pool[Math.floor(game.rng() * pool.length)];
        inv.owned.push(rid);
        inv.equipped.push(rid);
        recordRelicDiscovery(game, rid);
      }
      const toolIds = ['swap', 'blast', 'mirror'];
      for (let i = 0; i < 2 && inv.tools.length < 3; i++) {
        inv.tools.push(toolIds[Math.floor(game.rng() * toolIds.length)]);
      }
    }
  }
  const { tuning } = game;
  state.score = 0;
  state.firstPulsePending = true;
  state.stageFirstBurstDone = false;
  state.cascadeCharge = false;
  state.brokerDiscount = 0;
  state.inertiaBoost = 0;
  game.hooks.clearPointers();
  state.wave = 1;
  state.gridSize = 6;
  state.burstLv = game.mode === 'overdrive' ? overdriveOpeningLevel(game) : tuning.initBurstLv;
  state.waveMult = 1.0;
  state.tappedThisStage = false;
  state.busy = false;
  state.chainCount = 0;
  state.maxChainStage = 0;
  state.refillsThisTap = 0;
  state.crossBurstCount = 0;
  state.perimeterRailCount = 0;
  state.edgeHomingCount = 0;
  state.critContagionCount = 0;
  state.hazardBountyGold = 0;
  state.clutchSparkUsed = false;
  state.refillGambleUsed = false;
  state.finalSparkFired = false;
  state.echoFinisherUsed = false;
  state.novaSites = [];
  state.resonanceArcCount = 0;
  state.inResonanceArc = false;
  state.recycleProgress = 0;
  state.recycleEarnedStage = 0;
  state.mirrorShieldActive = false;
  state.phaseShiftUsed = false;
  state.pushUsed = false;
  state.bumperFlipUsed = false;
  state.relayNodeUsed = false;
  state.tapsUsedStage = 0;
  state.activeTool = null;
  state.swapFirst = null;
  state.pendingRefill = false;
  state.stageCleared = false;
  state.shopBossGuarantee = false;
  state.pendingRelicDraft = [];
  state.freezeTurnCount = 0;
  state.coolingTurnCount = 0;
  state.hitstop = 0;
  state.hitstopCd = 0;
  game.droplets = [];
  game.particles = [];
  game.rings = [];
  game.arcs = [];
  game.floaters = [];

  if (game.mode === 'overdrive') {
    state.bossMod = (state.stage % 3 === 0) ? BOSS_MODS[(Math.floor(state.stage / 3) - 1) % BOSS_MODS.length] : null;
    state.stageTrait = OVERDRIVE_STAGE_TRAITS[Math.floor(game.rng() * OVERDRIVE_STAGE_TRAITS.length)].id;
    const rawTarget = calcOverdriveTarget(state.stage, tuning.odCurve);
    const ascBossMult = state.bossMod ? ascensionEffects(state.ascension).bossMult : 1;
    const protoMult = state.activeProtocol && OVERDRIVE_PROTOCOL_MAP[state.activeProtocol] ? OVERDRIVE_PROTOCOL_MAP[state.activeProtocol].targetMult : 1;
    const totalMult = ascBossMult * protoMult;
    state.targetScore = totalMult > 1 ? Math.round((rawTarget * totalMult) / 10) * 10 : rawTarget;
    state.taps = overdriveStartingTaps(game);
    state.toolOverclockBonus = 0;
    state.goldenFeverMult = 0;
    syncOpeningEconomy(game);
    if (state.bossMod?.id === 'onetap') state.waveMult = 2.0;
    if (state.rerollWaveBonus > 0) {
      state.waveMult += state.rerollWaveBonus;
      state.rerollWaveBonus = 0;
    }
  } else {
    state.bossMod = null;
    state.stageTrait = null;
    if (newRun) state.taps = Math.max(4, (state.coreId === 'glass' ? 6 : state.coreId === 'ionizer' ? 9 : 10) - ascensionEffects(state.ascension).tapPenalty);
  }

  if (newRun && game.mode === 'tactical') {
    createEmptyBoard(game, 6);
    enterTacticalRoute(game, false);
    return;
  }
  populateGrid(game, false);
  if (game.mode === 'overdrive') {
    const critBonus = (hasRelic(game, 'pulse_compress') ? 5 : 0) + (hasRelic(game, 'reroll_charge') ? (state.rerollCharges || 0) : 0);
    if (critBonus > 0) {
      const cands = [];
      for (let r = 0; r < state.gridSize; r++) {
        for (let c = 0; c < state.gridSize; c++) {
          const d = game.grid[r]?.[c];
          if (d && d.lv < d.burstLv - 1) cands.push(d);
        }
      }
      for (let i = 0; i < critBonus && cands.length; i++) {
        const d = cands.splice(Math.floor(game.rng() * cands.length), 1)[0];
        d.lv = d.burstLv - 1;
      }
      if (hasRelic(game, 'pulse_compress')) game.hooks.relicProc('pulse_compress');
      if (hasRelic(game, 'reroll_charge') && state.rerollCharges > 0) game.hooks.relicProc('reroll_charge');
    }
    state.rerollCharges = 0;
  }
  if (game.mode === 'tactical' && state.coreId === 'ionizer') {
    const cands = [];
    for (let r = 0; r < state.gridSize; r++) {
      for (let c = 0; c < state.gridSize; c++) {
        const d = game.grid[r]?.[c];
        if (d && d.lv < d.burstLv - 1) cands.push(d);
      }
    }
    for (let i = 0; i < 2 && cands.length; i++) {
      const idx = Math.floor(game.rng() * cands.length);
      cands.splice(idx, 1)[0].lv++;
    }
  }
  if (game.mode === 'overdrive' && state.bossMod) recordThreatSeen(game, 'boss', state.bossMod.id);
  if (game.mode === 'tactical') {
    for (const tr of tacticalTraits(game)) recordThreatSeen(game, 'anomaly', tr);
    const tacBoss = game.tacticalRoute?.active === 'boss' ? tacticalBoss(game) : null;
    if (tacBoss?.id) {
      recordThreatSeen(game, 'boss', `tac_${tacBoss.id}`);
    }
  }
  game.hooks.syncTacticalScreen();
  if (tacticalTraits(game).length) game.hooks.flashAnomaly(game.hooks.t('anomaly.applied'));
  game.hooks.clampKeyboardCell();
  game.hooks.updateUI();
  if (!newRun && (game.mode === 'tactical' || shouldAutosaveStage(game))) saveRunState(game, 'stage');
}

export function countRemainingAtoms(game) {
  let count = 0;
  const n = game.state.gridSize;
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (game.grid[r]?.[c]) count++;
    }
  }
  return count;
}

export function beamRangeCells(game, { forPreview = false, firstStageBurst = false } = {}) {
  if (game.mode === 'tactical') {
    if (hasRelic(game, 'last_pulse') && countRemainingAtoms(game) <= 3) {
      if (!forPreview) game.hooks.relicProc('last_pulse');
      return Infinity;
    }
    const rawTac = Number(game.tuning?.tacRange);
    let cells = (Number.isFinite(rawTac) && rawTac <= 0) ? Infinity : Math.max(2, Number.isFinite(rawTac) ? rawTac : 4);
    if (tacticalTraits(game).includes('damping')) cells = Math.min(cells, 2);
    if (Number.isFinite(cells) && hasRelic(game, 'focus_lens')) cells += 1;
    if (Number.isFinite(cells) && hasRelic(game, 'short_burst')) cells = Math.max(1, cells - 1);
    if (Number.isFinite(cells)
        && (firstStageBurst || (forPreview && !game.state.stageFirstBurstDone))
        && game.state.coreId === 'modular'
        && countBenchRelics(game) >= CORE_PASSIVES.modular.tacticalBenchMinRelics) {
      cells += CORE_PASSIVES.modular.tacticalFirstBeamRangeBonus;
    }
    return cells;
  }
  if (hasRelic(game, 'last_stand') && game.state.taps <= 1) return Infinity;
  const upgLv = game.state.inv?.overdrive?.upgrades?.beam_range || 0;
  let baseCells = calcUpgradeStats('beam_range', upgLv).cells;
  if (Array.isArray(game.state.breakthroughs) && game.state.breakthroughs.includes('range_overclock')) {
    baseCells += 3;
  }
  if (game.state.bossMod?.id === 'decay' || hasRelic(game, 'point_blank')) {
    baseCells = Math.max(2, Math.floor(baseCells * 0.5));
  }
  if (!forPreview) {
    const { short } = overdriveHazards(game.state.burstLv, game.state.wave);
    if (short && game.rng() < short) return Math.max(2, Math.floor(baseCells * 0.5));
  }
  return baseCells;
}

export function beamRange(game, opts = {}) {
  const cells = beamRangeCells(game, opts);
  return Number.isFinite(cells) ? cells * (game.boardPx / game.state.gridSize) : Infinity;
}

export function traceTacticalRangePreview(game, r, c) {
  if (!game || game.mode !== 'tactical') return [];
  const { state, grid, bumpers } = game;
  const size = state.gridSize;
  const drop = grid[r]?.[c];
  if (!drop) return [];

  const isCrit = drop.lv >= drop.burstLv - 1;
  let dirs;
  if (isCrit && hasRelic(game, 'overcharge_det')) {
    dirs = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];
  } else if (drop.type === 'cross') {
    dirs = [[1, 1], [-1, 1], [1, -1], [-1, -1]];
  } else {
    dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  }

  const baseCells = beamRangeCells(game, { forPreview: true });
  const maxStepCells = Number.isFinite(baseCells) ? baseCells : size * 3;
  const pierce = !state.tappedThisStage && hasRelic(game, 'first_pierce');
  const wallsRank = blessingRank(game, 'walls');
  let baseBounces = (state.mirrorShieldActive || tacticalTraits(game).includes('mirror')) ? 2 : 0;
  baseBounces += wallsRank;
  const hasBumperRelay = hasRelic(game, 'bumper_relay');

  const traces = [];
  for (const [initDx, initDy] of dirs) {
    const mag = Math.hypot(initDx, initDy) || 1;
    let ux = initDx / mag, uy = initDy / mag;
    let x = c + 0.5, y = r + 0.5;
    let rem = maxStepCells;
    let bouncesLeft = baseBounces;
    let bumperBounces = 0;
    let bumperRelayUsed = false;
    const visitedBumpers = new Set();
    let lastCell = `${r},${c}`;
    const points = [[x, y]];
    let endedByRange = false;
    const step = 0.25;
    let guard = 0;

    while (rem > 1e-6 && guard < 240) {
      guard++;
      const move = Math.min(step, rem);
      x += ux * move;
      y += uy * move;
      rem -= move;

      let hitWall = false;
      if (x < 0.08 || x > size - 0.08) {
        if (bouncesLeft > 0) {
          bouncesLeft--;
          ux = -ux;
          x = Math.max(0.08, Math.min(size - 0.08, x));
          if (wallsRank > 0 && Number.isFinite(baseCells)) rem += 1;
          lastCell = '';
          hitWall = true;
          points.push([x, y]);
        } else {
          x = Math.max(0.08, Math.min(size - 0.08, x));
          points.push([x, y]);
          break;
        }
      }
      if (y < 0.08 || y > size - 0.08) {
        if (bouncesLeft > 0) {
          bouncesLeft--;
          uy = -uy;
          y = Math.max(0.08, Math.min(size - 0.08, y));
          if (wallsRank > 0 && Number.isFinite(baseCells)) rem += 1;
          lastCell = '';
          hitWall = true;
          points.push([x, y]);
        } else {
          y = Math.max(0.08, Math.min(size - 0.08, y));
          points.push([x, y]);
          break;
        }
      }
      if (hitWall) continue;

      const cc = Math.max(0, Math.min(size - 1, Math.floor(x)));
      const cr = Math.max(0, Math.min(size - 1, Math.floor(y)));
      const key = `${cr},${cc}`;
      if (key === lastCell) {
        if (rem <= 1e-6) { endedByRange = Number.isFinite(baseCells); points.push([x, y]); }
        continue;
      }

      if (bumpers[cr]?.[cc]) {
        lastCell = key;
        const b = bumpers[cr][cc];
        const oux = ux, ouy = uy;
        const loopKey = `${cr},${cc},${Math.sign(oux)},${Math.sign(ouy)}`;
        bumperBounces++;
        x = cc + 0.5; y = cr + 0.5;
        points.push([x, y]);
        if (visitedBumpers.has(loopKey) || bumperBounces > MAX_BUMPER_BOUNCES) break;
        visitedBumpers.add(loopKey);
        if (b === '/') { ux = -ouy; uy = -oux; }
        else { ux = ouy; uy = oux; }
        if (hasBumperRelay && !bumperRelayUsed && Number.isFinite(baseCells)) {
          rem = baseCells;
          bumperRelayUsed = true;
        }
        continue;
      }

      if (grid[cr]?.[cc]) {
        lastCell = key;
        if (!pierce) {
          points.push([cc + 0.5, cr + 0.5]);
          break;
        }
      }

      if (rem <= 1e-6) {
        endedByRange = Number.isFinite(baseCells);
        points.push([x, y]);
      }
    }
    traces.push({ points, endedByRange });
  }
  return traces;
}

export function spawnDroplet(game, r, c, dx, dy, opts = {}) {
  if (game.droplets.length >= MAX_DROPLETS) return;
  const cellSz = game.boardPx / game.state.gridSize;
  const speedBase = (game.boardPx * 0.92) * (game.preferences?.gameSpeed || 1) * game.tuning.speedMult;
  const mag = Math.hypot(dx, dy) || 1;
  game.droplets.push({
    x: (c + 0.5) * cellSz,
    y: (r + 0.5) * cellSz,
    vx: (dx / mag) * speedBase,
    vy: (dy / mag) * speedBase,
    pierce: !!opts.pierce,
    rangeLeft: beamRange(game, { firstStageBurst: !!opts.firstStageBurst }),
    reflections: 0,
    bridge: 0,
    directBonus: opts.directBonus || 0,
    traveledPx: 0,
    isDiagonal: Math.abs(dx) > 0 && Math.abs(dy) > 0,
    bumperRelayUsed: false,
    edgeAnchorUsed: false,
    pierceLeft: (game.mode === 'overdrive' && hasRelic(game, 'pierce_lens') ? 3 : 0) + (game.mode === 'overdrive' && hasRelic(game, 'glass_accelerator') ? 1 : 0),
    ampBonus: 0,
    magnetUsed: false,
    bouncesLeft: (opts.bouncesLeft || 0) +
      (game.mode === 'overdrive' && hasRelic(game, 'wall_prism') ? 1 : 0) +
      (game.mode === 'overdrive' && game.state.coins === 0 && hasRelic(game, 'bankruptcy') ? 1 : 0),
    bounced: false,
    lastCell: r + ',' + c,
    color: opts.color || '#00e5ff'
  });
}

export function fireResonanceArc(game, srcR, srcC, bolts) {
  const { state, grid } = game;
  if (game.mode !== 'overdrive' || bolts <= 0 || state.inResonanceArc) return;
  state.inResonanceArc = true;
  state.resonanceArcCount++;
  try {
    const cellSz = game.boardPx / state.gridSize;
    const sx = (srcC + 0.5) * cellSz;
    const sy = (srcR + 0.5) * cellSz;
    let fired = false;
    for (let b = 0; b < bolts; b++) {
      let minRem = Infinity;
      const all = [];
      for (let rr = 0; rr < state.gridSize; rr++) {
        for (let cc = 0; cc < state.gridSize; cc++) {
          const d = grid[rr][cc];
          if (!d) continue;
          const rem = Math.max(1, d.burstLv - d.lv);
          all.push({ r: rr, c: cc, rem });
          if (rem < minRem) minRem = rem;
        }
      }
      if (all.length === 0) break;
      const best = all.filter(x => x.rem === minRem);
      const target = best[Math.floor(game.rng() * best.length)];
      const tx = (target.c + 0.5) * cellSz;
      const ty = (target.r + 0.5) * cellSz;
      if (!fired) {
        game.hooks.audio('arc');
        fired = true;
      }
      if (!game.hooks.isReducedMotion()) {
        game.arcs.push({ x1: sx, y1: sy, x2: tx, y2: ty, life: 1.0 });
        spawnParticles(game, tx, ty, '#7df3ff', 5);
      }
      hitCell(game, target.r, target.c, 0, 0, false, false);
    }
  } finally {
    state.inResonanceArc = false;
  }
}

export function fireRefillSurge(game, pulses) {
  const { state, grid } = game;
  if (game.mode !== 'overdrive' || pulses <= 0) return;
  const cellSz = game.boardPx / state.gridSize;
  for (let i = 0; i < pulses; i++) {
    const cands = [];
    for (let r = 0; r < state.gridSize; r++) {
      for (let c = 0; c < state.gridSize; c++) {
        if (grid[r][c]) cands.push({ r, c });
      }
    }
    if (cands.length === 0) break;
    const target = cands[Math.floor(game.rng() * cands.length)];
    const tx = (target.c + 0.5) * cellSz;
    const ty = (target.r + 0.5) * cellSz;
    if (!game.hooks.isReducedMotion()) {
      spawnRing(game, tx, ty, '#fb923c', cellSz * 0.9);
      spawnParticles(game, tx, ty, '#ffb020', 6);
    }
    hitCell(game, target.r, target.c, 0, 0, false, false);
  }
}

export function burstCell(game, r, c, directTap = false, reflections = 0) {
  const { state, grid, bumpers } = game;
  const drop = grid[r][c];
  if (!drop) return;
  const cellSz = game.boardPx / state.gridSize;
  const cx = (c + 0.5) * cellSz;
  const cy = (r + 0.5) * cellSz;
  const prevScore = state.score;
  grid[r][c] = null;

  state.chainCount++;
  recordIonization(game, state.chainCount);
  if (state.chainCount > state.maxChainStage) state.maxChainStage = state.chainCount;
  if (state.chainCount > state.maxChainRun) state.maxChainRun = state.chainCount;
  const chainBoost = state.chainCount >= 60 ? 3.5 : state.chainCount >= 30 ? 2.4 : state.chainCount >= 15 ? 1.5 : 0;
  state.shake = Math.min(10, state.shake + (directTap ? 4 : 2.2) + chainBoost);
  if (state.chainCount === 20 || state.chainCount === 40 || state.chainCount === 60) { state.edgePulse = 1; state.edgePulseColor = '#ff2e7e'; }

  const pColor = drop.type === 'golden' ? '#ffb020' : drop.type === 'prism' ? '#c084fc' : drop.type === 'cross' ? '#ff4d94' : (game.mode === 'overdrive' ? '#ff9e2c' : '#ff4d94');
  spawnRing(game, cx, cy, pColor, cellSz * (directTap ? 1.35 : 1.05));
  spawnRing(game, cx, cy, '#ffffff', cellSz * 0.6);
  spawnParticles(game, cx, cy, pColor, 15);
  spawnParticles(game, cx, cy, '#ffffff', 5);

  let crit = false;
  if (game.mode === 'tactical') {
    const step = hasRelic(game, 'chain_tax') ? 2 : 3;
    if (state.chainCount % step === 0) {
      if (hasRelic(game, 'chain_tax')) game.hooks.relicProc('chain_tax');
      if (state.taps < state.maxTaps) {
        state.taps++;
        addFloater(game, cx, cy - 10, game.hooks.t('floater.plusTap'), '#00e58b', 14);
      } else {
        state.coins++;
        game.hooks.pulseCoin();
        addFloater(game, cx, cy - 10, '+1G', '#ffb020', 13);
      }
    }
    if (state.chainCount === 3 && blessingRank(game, 'chain')) state.taps = Math.min(state.maxTaps, state.taps + 1);
    const tacPts = 10 * state.chainCount;
    state.score += tacPts;
    state.runScore += tacPts;
    game.hooks.audio('pop', state.chainCount, directTap, false);
  } else {
    let base = 10 + (state.coreId === 'modular' ? countBenchRelics(game) * CORE_PASSIVES.modular.benchBasePtsPerRelic : 0);
    if (drop.type === 'golden') {
      base *= 2;
      state.coins++;
      game.hooks.pulseCoin();
      addFloater(game, cx, cy - 16, '+1G', '#ffb020', 13);
      if (state.coreId === 'broker' && (state.brokerDiscount || 0) < CORE_PASSIVES.broker.maxShopDiscount) {
        state.brokerDiscount = Math.min(CORE_PASSIVES.broker.maxShopDiscount, (state.brokerDiscount || 0) + 1);
      }
    }
    let mult = state.waveMult + reflections * 0.5 + (state.goldenFeverMult || 0);
    if (state.bossMod?.id === 'decay') mult *= 1.5;
    if (hasRelic(game, 'point_blank')) { mult *= 2.5; game.hooks.relicProc('point_blank'); }
    if (hasRelic(game, 'debt_engine') && state.coins < 0) {
      mult += Math.floor(-state.coins / 10) * 1.5;
      game.hooks.relicProc('debt_engine');
    }
    if (hasRelic(game, 'range_leech')) {
      let extended = false;
      for (const dr of game.droplets) {
        if (Number.isFinite(dr.rangeLeft) && dr.rangeLeft < cellSz * 30) { dr.rangeLeft = Math.min(cellSz * 30, dr.rangeLeft + cellSz * 1.5); extended = true; }
      }
      if (extended) game.hooks.relicProc('range_leech');
    }
    if (drop.type === 'golden' && hasRelic(game, 'golden_fever')) {
      state.goldenFeverMult = (state.goldenFeverMult || 0) + 0.2 * Math.max(1, Math.floor(Math.max(0, state.coins) / 10));
      game.hooks.relicProc('golden_fever');
    }
    if (drop.type === 'prism' && hasRelic(game, 'prism_cascade') && game.rng() < prob(game, 0.30)) {
      for (let pr = 0; pr < state.gridSize; pr++) {
        let converted = false;
        for (let pc = 0; pc < state.gridSize; pc++) {
          const pd = grid[pr]?.[pc];
          if (pd && pd.type !== 'prism') { pd.type = 'prism'; converted = true; game.hooks.relicProc('prism_cascade'); break; }
        }
        if (converted) break;
      }
    }
    if (hasRelic(game, 'ion_mining') && ++state.miningProgress === 10) {
      state.miningProgress = 0;
      awardGold(game, 'ion_mining', 1);
    }
    if (hasRelic(game, 'quantum_gambler') && game.rng() < prob(game, 0.10)) {
      mult *= 10;
      crit = true;
      awardGold(game, 'quantum_gambler', 1);
    }
    const pts = Math.min(1e300, Math.round((base + state.chainCount * 2) * mult));
    state.score = Math.min(1e300, state.score + pts);
    state.runScore = Math.min(1e300, state.runScore + pts);
    if (prevScore < state.targetScore && state.score >= state.targetScore) triggerHitstop(game, 30);
    game.hooks.audio('pop', state.chainCount, directTap, crit);
    addFloater(game, cx, cy, crit ? game.hooks.t('floater.crit', { pts }) : '+' + pts, crit ? '#fde047' : '#ffffff', crit ? 15 : 12);

    if (drop.type === 'normal' && hasRelic(game, 'orbital_shift') && game.rng() < prob(game, 0.30)) {
      game.hooks.relicProc('orbital_shift');
      for (const [dx, dy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) spawnDroplet(game, r, c, dx, dy, { color: '#a78bfa' });
    }
    if (directTap && hasRelic(game, 'domino_tap')) {
      game.hooks.relicProc('domino_tap');
      for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        if (grid[r + dr]?.[c + dc]) hitCell(game, r + dr, c + dc, dc, dr, false, false, 0, 0);
      }
    }
    if (drop.type !== 'normal' && hasRelic(game, 'mut_catalyst')) {
      game.hooks.relicProc('mut_catalyst');
      for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        if (grid[r + dr]?.[c + dc]) hitCell(game, r + dr, c + dc, dc, dr, false, false, 0, 0);
      }
    }
    if (hasRelic(game, 'perimeter_rail') && state.perimeterRailCount < 8 &&
        (r === 0 || r === state.gridSize - 1 || c === 0 || c === state.gridSize - 1)) {
      state.perimeterRailCount++;
      game.hooks.relicProc('perimeter_rail');
      const [dx, dy] = (r === 0 || r === state.gridSize - 1) ? [c < state.gridSize / 2 ? 1 : -1, 0] : [0, r < state.gridSize / 2 ? 1 : -1];
      spawnDroplet(game, r, c, dx, dy, { pierce: true, color: '#38bdf8' });
    }
    if (hasRelic(game, 'crit_contagion') && state.critContagionCount < 12) {
      for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nb = grid[r + dr]?.[c + dc];
        if (nb && !nb.frozen && nb.lv >= nb.burstLv - 1 && state.critContagionCount < 12) {
          state.critContagionCount++;
          game.hooks.relicProc('crit_contagion');
          burstCell(game, r + dr, c + dc, false, 0);
        }
      }
    }
    if (hasRelic(game, 'chain_arc') && state.chainCount % 5 === 0 && !state.inResonanceArc && state.resonanceArcCount < 16) {
      game.hooks.relicProc('chain_arc');
      fireResonanceArc(game, r, c, 2);
    }

    if (hasRelic(game, 'chain_ripple') && state.chainCount % 5 === 0) {
      let best = null, bestRem = -1;
      for (let rr = 0; rr < state.gridSize; rr++) {
        for (let cc = 0; cc < state.gridSize; cc++) {
          const d = grid[rr][cc];
          if (d && (d.burstLv - d.lv) > bestRem) { bestRem = d.burstLv - d.lv; best = { rr, cc }; }
        }
      }
      if (best) {
        game.hooks.relicProc('chain_ripple');
        hitCell(game, best.rr, best.cc, 0, 0, false, false);
      }
    }

    const recLv = state.inv.overdrive.upgrades.pulse_recycle || 0;
    if (recLv > 0) {
      const recSt = calcUpgradeStats('pulse_recycle', recLv);
      if (state.recycleEarnedStage < recSt.stageCap) {
        state.recycleProgress++;
        const need = recSt.req + state.recycleEarnedStage * recSt.stepInc;
        if (state.recycleProgress >= need) {
          state.recycleProgress = 0;
          state.recycleEarnedStage++;
          if (state.taps < recSt.maxTaps) {
            state.taps++;
            addFloater(game, cx, cy - 18, game.hooks.t('floater.plusPulse'), '#00e58b', 13);
          }
        }
      }
    }

    const arcLv = state.inv.overdrive.upgrades.resonance_arc || 0;
    if (arcLv > 0 && !state.inResonanceArc) {
      const arcSt = calcUpgradeStats('resonance_arc', arcLv);
      if (arcSt.threshold > 0 && state.resonanceArcCount < arcSt.maxProcsPerTurn && state.chainCount % arcSt.threshold === 0) {
        fireResonanceArc(game, r, c, arcSt.bolts);
      }
    }
  }

  let dirs = [[0, -1], [0, 1], [-1, 0], [1, 0]];
  if (drop.type === 'cross') dirs = [[-1, -1], [1, -1], [-1, 1], [1, 1]];
  if (game.mode === 'tactical' && directTap && hasRelic(game, 'overcharge_det')) {
    dirs = [[0, -1], [0, 1], [-1, 0], [1, 0], [-1, -1], [1, -1], [-1, 1], [1, 1]];
    game.hooks.relicProc('overcharge_det');
    triggerHitstop(game, 28);
  }
  if (drop.type === 'prism') {
    dirs = [[0, -1], [1, 0], [-1, 0], [0, 1], [-1, -1], [1, 1]];
    triggerHitstop(game, 24);
  }

  if (game.mode === 'overdrive' && state.bossMod && state.bossMod.id === 'wind') {
    const mapped = [];
    for (const [dx, dy] of dirs) {
      if (dx < 0 && dy === 0) { mapped.push([1, 0]); mapped.push([1, 0.15]); }
      else mapped.push([dx, dy]);
    }
    dirs = mapped;
  }

  const isFirstBurst = !state.firstBurstDone;
  state.firstBurstDone = true;
  const isStageFirstBurst = !state.stageFirstBurstDone;
  state.stageFirstBurstDone = true;
  const pierce = (game.mode === 'tactical' && isFirstBurst && hasRelic(game, 'first_pierce')) || drop.type === 'prism';
  if (game.mode === 'tactical' && isFirstBurst && hasRelic(game, 'first_pierce')) game.hooks.relicProc('first_pierce');

  let bounces = 0;
  if (game.mode === 'overdrive' && hasRelic(game, 'wall_reflect')) bounces += 1;
  if (game.mode === 'overdrive' && Array.isArray(state.breakthroughs) && state.breakthroughs.includes('wall_mastery')) bounces += 1;
  if (state.mirrorShieldActive || tacticalTraits(game).includes('mirror')) bounces = Math.max(bounces, 2);
  bounces += blessingRank(game, 'walls');

  const directBonus = (game.mode === 'tactical' && directTap && hasRelic(game, 'short_burst')) ? 1 : 0;
  if (directBonus > 0) game.hooks.relicProc('short_burst');
  const fireWave = (colorOverride) => {
    for (const [dx, dy] of dirs) {
      spawnDroplet(game, r, c, dx, dy, { pierce, bouncesLeft: bounces, directBonus, firstStageBurst: isStageFirstBurst, color: colorOverride || pColor });
    }
  };
  fireWave();

  if (game.mode === 'overdrive' && hasRelic(game, 'chain_lucky') && game.rng() < prob(game, 0.25)) {
    game.hooks.relicProc('chain_lucky');
    fireWave('#ff2e7e');
    addFloater(game, cx, cy + 12, game.hooks.t('floater.lucky'), '#ff70ab', 11);
  }

  if (game.mode === 'overdrive' && hasRelic(game, 'chain_echo') && state.echoCount < 8 &&
      game.droplets.length < MAX_DROPLETS && game.rng() < prob(game, 0.30)) {
    state.echoCount++;
    game.hooks.relicProc('chain_echo');
    fireWave('#c084fc');
  }

  game.hooks.updateLiveHUD();

  if (countRemainingDrops(game) === 0) {
    if (game.mode === 'overdrive') {
      if (state.refillsThisTap < MAX_OVERDRIVE_REFILLS) {
        state.pendingRefill = true;
        state.refillTimer = 0.15;
      }
    } else if (game.mode === 'tactical' && state.wave2Preview?.length && !state.wave2Done) {
      state.wave2Done = true;
      state.wave = 2;
      game.hooks.cutin(game.hooks.t('cutin.wave2'), '#00e5ff', 950);
      game.hooks.audio('fanfare', 'wave', 2);
      triggerHitstop(game, 28);
      for (const p of state.wave2Preview) {
        if (!bumpers[p.r][p.c]) {
          const boost = tacticalTraits(game).includes('mirror') ? 1 + (p.r + p.c) % 2 : 0;
          grid[p.r][p.c] = makeDrop(game, p.lv, state.burstLv + boost, { type: p.type });
        }
      }
      state.wave2Preview = null;
    } else if (game.mode === 'tactical') {
      triggerHitstop(game, 30);
    }
  }
}

export function hitCell(game, r, c, vx, vy, bounced = false, directTap = false, reflections = 0, pulseBoost = 0, beam = null) {
  const { state, grid } = game;
  const drop = grid[r][c];
  if (!drop) return false;
  const cellSz = game.boardPx / state.gridSize;
  const cx = (c + 0.5) * cellSz;
  const cy = (r + 0.5) * cellSz;

  const horiz = Math.abs(vx) >= Math.abs(vy);
  let armorBlocks = !directTap && ((drop.armor === 'LR' && horiz) || (drop.armor === 'UD' && !horiz));
  if (game.mode === 'overdrive' && directTap && hasRelic(game, 'critical_jackpot') && game.rng() < prob(game, 0.20)) {
    game.hooks.relicProc('critical_jackpot');
    if (drop.frozen) sendThawShock(game, r, c);
    burstCell(game, r, c, true);
    return true;
  }
  let edgeAnchorBypass = false;
  if (game.mode === 'tactical' && beam && beam.bounced && !beam.edgeAnchorUsed && hasRelic(game, 'edge_anchor')) {
    if (armorBlocks || drop.frozen) {
      armorBlocks = false;
      edgeAnchorBypass = true;
      beam.edgeAnchorUsed = true;
      game.hooks.relicProc('edge_anchor');
    }
  }
  if (armorBlocks) {
    if (game.mode === 'overdrive' && beam && hasRelic(game, 'armor_crush') && game.rng() < prob(game, 0.40)) {
      drop.armor = null;
      game.hooks.relicProc('armor_crush');
      if (hasRelic(game, 'hazard_bounty') && state.hazardBountyGold < 6 && game.rng() < prob(game, 0.20)) {
        state.hazardBountyGold++;
        awardGold(game, 'hazard_bounty', 1);
      }
      if (hasRelic(game, 'armor_converter')) {
        drop.type = 'cross';
        drop.lv = Math.max(drop.lv, drop.burstLv - 1);
        game.hooks.relicProc('armor_converter');
      }
      game.hooks.audio('armorBlock', true);
    } else {
      game.hooks.audio('armorBlock', false);
      spawnParticles(game, cx, cy, '#b4c6e0', 6);
      addFloater(game, cx, cy, 'BLK', '#cbd5e1', 11);
      return true;
    }
  }
  if (directTap && hasRelic(game, 'armor_breaker')) {
    let broke = !!drop.armor;
    drop.armor = null;
    [[0, 1], [0, -1], [1, 0], [-1, 0]].forEach(([dr, dc]) => {
      const nr = r + dr, nc = c + dc;
      if (nr >= 0 && nr < state.gridSize && nc >= 0 && nc < state.gridSize && grid[nr][nc] && grid[nr][nc].armor) {
        grid[nr][nc].armor = null;
        broke = true;
      }
    });
    if (broke) {
      game.hooks.relicProc('armor_breaker');
      game.hooks.audio('armorBlock', true);
    }
  }

  if (drop.frozen) {
    drop.frozen = false;
    if (game.mode === 'overdrive' && hasRelic(game, 'hazard_bounty') && state.hazardBountyGold < 6 && game.rng() < prob(game, 0.20)) {
      state.hazardBountyGold++;
      awardGold(game, 'hazard_bounty', 1);
    }
    if (game.mode === 'overdrive' && hasRelic(game, 'thermal_coil')) {
      for (let i = 0; i < state.gridSize; i++) {
        const cand = (i !== c && grid[r]?.[i]?.frozen) ? grid[r][i] : (i !== r && grid[i]?.[c]?.frozen) ? grid[i][c] : null;
        if (cand) { cand.frozen = false; game.hooks.relicProc('thermal_coil'); break; }
      }
    }
    spawnRing(game, cx, cy, '#7cefff', cellSz * 0.75);
    spawnParticles(game, cx, cy, '#bae6fd', 10);
    addFloater(game, cx, cy, game.hooks.t('floater.thaw'), '#00e5ff', 12);
    game.hooks.audio('shatter');
    if (game.mode === 'overdrive') sendThawShock(game, r, c);
    if (game.mode === 'tactical' && hasRelic(game, 'frost_shatter')) {
      game.hooks.relicProc('frost_shatter');
      for (const [dr, dc] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
        const nr = r + dr, nc = c + dc;
        if (nr >= 0 && nr < state.gridSize && nc >= 0 && nc < state.gridSize && grid[nr][nc]) {
          exciteCell(game, nr, nc, 1, false, 0);
        }
      }
    }
    const cryoPierce = state.coreId === 'cryo';
    if (!edgeAnchorBypass && !cryoPierce && (directTap || !blessingRank(game, 'ice'))) return true;
  }



  if (grid[r][c] !== drop) return true;
  if (drop.type === 'prism') {
    burstCell(game, r, c, directTap, reflections);
    return true;
  }

  const lastStandMult = game.mode === 'overdrive' && hasRelic(game, 'last_stand') && state.taps <= 1 ? 2 : 1;
  if (beam && lastStandMult > 1) game.hooks.relicProc('last_stand');
  const shortBonus = beam && game.mode === 'overdrive' && Number.isFinite(beam.rangeLeft) && hasRelic(game, 'short_boost') ? 1 : 0;
  const overheatBonus = beam && game.mode === 'overdrive' && hasRelic(game, 'overheat_core') ? 1 : 0;
  const ampBonus = (beam ? (beam.ampBonus || 0) : 0) + (game.mode === 'overdrive' ? (state.toolOverclockBonus || 0) : 0);
  if (game.mode === 'overdrive' && beam && (beam.traveledPx || 0) >= cellSz * 5 && hasRelic(game, 'long_decay')) {
    beam.ampBonus = (beam.ampBonus || 0) + 1;
    game.hooks.relicProc('long_decay');
  }
  const directBeamBonus = beam ? (beam.directBonus || 0) : 0;
  let tipBonus = 0;
  if (game.mode === 'tactical' && beam && Number.isFinite(beam.rangeLeft) && beam.rangeLeft <= cellSz * 1.05 && hasRelic(game, 'tip_resonance')) {
    tipBonus = 1;
    game.hooks.relicProc('tip_resonance');
  }
  let damage = beam
    ? (1 + reflections + beam.bridge + shortBonus + overheatBonus + ampBonus + directBeamBonus + tipBonus) * (hasRelic(game, 'glass_accelerator') ? 2 : 1) * lastStandMult
    : 1 + reflections + pulseBoost;
  if (game.mode === 'overdrive') {
    const oeLv = state.inv.overdrive.upgrades.over_excite || 0;
    if (oeLv > 0 && game.rng() < calcUpgradeStats('over_excite', oeLv, game.tuning.probMult).prob) {
      damage += 1;
      if (!game.hooks.isReducedMotion()) {
        spawnRing(game, cx, cy, '#ffffff', cellSz * 0.72);
        spawnRing(game, cx, cy, '#00e5ff', cellSz * 0.96);
        spawnParticles(game, cx, cy, '#e0fbff', 6);
      }
      addFloater(game, cx, cy - 10, '+2', '#7df3ff', 11);
    }
  }
  exciteCell(game, r, c, damage, directTap, reflections);
  return true;
}

export function exciteCell(game, r, c, damage, directTap = false, reflections = 0) {
  const drop = game.grid[r][c];
  drop.cooled = false;
  drop.lv += damage;
  drop.pulse = 1.0;
  drop.qJump = 1.0;
  if (drop.lv >= drop.burstLv) {
    burstCell(game, r, c, directTap, reflections);
  } else {
    const cellSize = game.boardPx / game.state.gridSize;
    game.hooks.audio('excite', drop.burstLv - drop.lv, directTap);
    spawnRing(game, (c + 0.5) * cellSize, (r + 0.5) * cellSize, '#ffffff', cellSize * 0.55);
  }
}

export function sendThawShock(game, r, c) {
  if (!hasRelic(game, 'zero_break')) return;
  game.hooks.relicProc('zero_break');
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if ((dr || dc) && game.grid[r + dr]?.[c + dc]) exciteCell(game, r + dr, c + dc, 1);
    }
  }
}

export function onBeamReflection(game) {
  recordReflection(game);
  if (game.mode === 'overdrive' && hasRelic(game, 'midas_beam') && game.state.midasGold < 8 && game.rng() < prob(game, 0.15)) {
    game.state.midasGold++;
    awardGold(game, 'midas_beam', 1);
  }
}

export function splitOnHit(game, r, c, beam) {
  if (game.mode !== 'overdrive' || game.state.beamSplits >= 8 ||
      game.droplets.length > 78 || beam.rangeLeft <= 0) return;
  const hasSplit = hasRelic(game, 'electron_split');
  const bankruptSplit = game.state.coins === 0 && hasRelic(game, 'bankruptcy');
  if (!hasSplit && !bankruptSplit) return;
  const chance = (hasSplit ? 0.15 : 0) + (bankruptSplit ? 0.20 : 0);
  if (game.rng() >= prob(game, chance)) return;
  game.state.beamSplits++;
  if (hasSplit) game.hooks.relicProc('electron_split');
  if (bankruptSplit) game.hooks.relicProc('bankruptcy');
  for (const side of [-1, 1]) {
    spawnDroplet(game, r, c, beam.vx - side * beam.vy, beam.vy + side * beam.vx, { color: '#ffd7a3' });
    const child = game.droplets.at(-1);
    child.rangeLeft = Math.min(child.rangeLeft, beam.rangeLeft);
  }
}

export function triggerEscalationRefill(game) {
  const { state, tuning } = game;
  if (state.refillsThisTap >= MAX_OVERDRIVE_REFILLS) {
    state.pendingRefill = false;
    return;
  }
  const previousMult = state.waveMult;
  const previousNormal = state.wave === 1 ? (state.bossMod?.id === 'onetap' ? 2 : 1)
    : 2.5 * 2 ** (state.wave - 2);
  state.pendingRefill = false;
  state.wave++;
  state.refillsThisTap++;
  state.crossBurstCount = 0;

  const rawInc = overdriveRefillInc(state.stage, state.burstLv, state.wave, tuning.refillLvInc);
  const hyperActive = state.gridSize >= 8 && hasRelic(game, 'hyper_grid');
  const inc = hyperActive ? Math.max(0, rawInc - 1) : rawInc;
  const opening = overdriveOpeningLevel(game);
  if (state.wave === 2) {
    state.gridSize = 6; state.burstLv = Math.min(MAX_OVERDRIVE_LEVEL, opening + inc); state.waveMult = 2.5;
  } else if (state.wave === 3) {
    state.gridSize = 7; state.burstLv = Math.max(state.burstLv, Math.min(MAX_OVERDRIVE_LEVEL, opening + inc)); state.waveMult = 5.0;
  } else if (state.wave === 4) {
    state.gridSize = 7; state.burstLv = Math.min(MAX_OVERDRIVE_LEVEL, state.burstLv + inc); state.waveMult = 10.0;
  } else if (state.wave === 5) {
    state.gridSize = 8; state.burstLv = Math.min(MAX_OVERDRIVE_LEVEL, state.burstLv + inc); state.waveMult = 20.0;
  } else {
    state.gridSize = 8; state.burstLv = Math.min(MAX_OVERDRIVE_LEVEL, state.burstLv + inc); state.waveMult = previousNormal * 2;
  }

  if (state.bossMod?.id === 'overload') {
    state.waveMult = previousMult + (state.waveMult - previousNormal) * 2.0;
  }
  if (hyperActive) {
    state.waveMult *= 2.0;
    game.hooks.relicProc('hyper_grid');
  }
  if (hasRelic(game, 'extreme_inflation')) {
    state.waveMult = previousMult + (state.waveMult - previousNormal) * 1.5;
    game.hooks.relicProc('extreme_inflation');
  }
  const reactorTriggered = hasRelic(game, 'overload_reactor') && state.refillsThisTap <= MAX_REACTOR_PROCS_PER_TURN;
  if (state.wave === 3 && hasRelic(game, 'wave_dividend')) {
    awardGold(game, 'wave_dividend', 3);
  }

  if (state.refillsThisTap === 2) {
    state.coins += 2;
    game.hooks.pulseCoin();
    if (hasRelic(game, 'refill_gamble') && !state.refillGambleUsed) {
      state.refillGambleUsed = true;
      state.taps = Math.min(10, state.taps + 1);
      game.hooks.relicProc('refill_gamble');
    }
  }
  if (state.wave === 4 && hasRelic(game, 'tool_fab')) {
    const tools = curInv(game).tools;
    if (tools.length < 3) {
      const choices = ['swap', 'blast', 'mirror'];
      tools.push(choices[Math.floor(game.rng() * choices.length)]);
      game.hooks.relicProc('tool_fab');
    }
  }
  if (hasRelic(game, 'overheat_core')) {
    state.burstLv = Math.max(3, state.burstLv - 1);
    game.hooks.relicProc('overheat_core');
  }
  if (overdriveHazards(state.burstLv, state.wave).short) {
    for (const beam of game.droplets) beam.rangeLeft = Math.min(beam.rangeLeft, beamRange(game));
  }
  game.hooks.cutin(
    game.hooks.t('cutin.waveEsc', { wave: state.wave, size: state.gridSize, lv: state.burstLv, mult: state.waveMult }),
    waveColor(state.wave),
    1100 / waveTempo(state.wave)
  );
  game.hooks.bumpMultCore();
  triggerHitstop(game, 32);
  game.hooks.audio('fanfare', 'wave', state.wave);
  populateGrid(game, true);
  for (const beam of game.droplets) beam.lastCell = '';
  if (game.mode === 'overdrive') {
    if (hasRelic(game, 'golden_excitation') && state.coins >= 25) {
      const count = Math.min(6, Math.floor(state.coins / 25));
      const cands = [];
      for (let r = 0; r < state.gridSize; r++) {
        for (let c = 0; c < state.gridSize; c++) {
          const d = game.grid[r]?.[c];
          if (d && d.type !== 'prism') cands.push(d);
        }
      }
      for (let i = 0; i < count && cands.length; i++) {
        const d = cands.splice(Math.floor(game.rng() * cands.length), 1)[0];
        d.type = 'golden';
        d.lv = Math.max(d.lv, d.burstLv - 1);
      }
      game.hooks.relicProc('golden_excitation');
    }
    if (reactorTriggered) {
      let critTarget = null;
      for (let r = 0; r < state.gridSize; r++) {
        for (let c = 0; c < state.gridSize; c++) {
          const d = game.grid[r]?.[c];
          if (d && d.lv < d.burstLv - 1) d.lv++;
          if (d && d.lv >= d.burstLv - 1 && !critTarget) critTarget = { r, c };
        }
      }
      if (critTarget) {
        spawnDroplet(game, critTarget.r, critTarget.c, 1, 0);
        spawnDroplet(game, critTarget.r, critTarget.c, -1, 0);
        spawnDroplet(game, critTarget.r, critTarget.c, 0, 1);
        spawnDroplet(game, critTarget.r, critTarget.c, 0, -1);
      }
      game.hooks.relicProc('overload_reactor');
    }
    if (hasRelic(game, 'wave_shock')) {
      game.hooks.relicProc('wave_shock');
      fireRefillSurge(game, 6);
    }
    if (hasRelic(game, 'overheat_core')) {
      let added = 0;
      for (let r = 0; r < state.gridSize && added < 2; r++) {
        for (let c = 0; c < state.gridSize && added < 2; c++) {
          const d = game.grid[r]?.[c];
          if (d && !d.frozen) { d.frozen = true; added++; }
        }
      }
    }
    if (hasRelic(game, 'bumper_nova') && state.novaSites?.length) {
      for (const [nr, nc] of state.novaSites) {
        const d = game.grid[nr]?.[nc];
        if (d) d.lv = Math.max(d.lv, d.burstLv - 1);
      }
      state.novaSites = [];
    }
  }
  game.hooks.updateUI();
}

export function finishTurn(game) {
  const { state } = game;
  state.busy = false;
  game.hooks.clearPointers();
  state.mirrorShieldActive = false;

  if (game.mode === 'overdrive') {

    if (state.chainCount === 0 && hasRelic(game, 'clutch_spark') && !state.clutchSparkUsed) {
      let bestPos = null, bestRem = 999;
      for (let r = 0; r < state.gridSize; r++) {
        for (let c = 0; c < state.gridSize; c++) {
          const d = game.grid[r]?.[c];
          if (d) {
            const rem = d.burstLv - d.lv;
            if (rem < bestRem) { bestRem = rem; bestPos = [r, c]; }
          }
        }
      }
      if (bestPos) {
        state.clutchSparkUsed = true;
        game.hooks.relicProc('clutch_spark');
        state.busy = true;
        burstCell(game, bestPos[0], bestPos[1], false, 0);
        return;
      }
    }
    if (state.chainCount >= 20 && hasRelic(game, 'echo_finisher') && !state.echoFinisherUsed) {
      for (let r = 0; r < state.gridSize; r++) {
        for (let c = 0; c < state.gridSize; c++) {
          const d = game.grid[r]?.[c];
          if (d && d.lv >= d.burstLv - 1) {
            state.echoFinisherUsed = true;
            game.hooks.relicProc('echo_finisher');
            state.busy = true;
            burstCell(game, r, c, false, 0);
            return;
          }
        }
      }
    }
    state.echoFinisherUsed = false;
    state.perimeterRailCount = 0;
    state.edgeHomingCount = 0;
    state.critContagionCount = 0;
    state.hazardBountyGold = 0;
    if (state.taps === 1 && hasRelic(game, 'final_spark') && !state.finalSparkFired) {
      state.finalSparkFired = true;
      const cands = [];
      for (let r = 0; r < state.gridSize; r++) {
        for (let c = 0; c < state.gridSize; c++) {
          const d = game.grid[r]?.[c];
          if (d && d.lv < d.burstLv - 1) cands.push(d);
        }
      }
      for (let i = 0; i < 3 && cands.length; i++) {
        const picked = cands.splice(Math.floor(game.rng() * cands.length), 1)[0];
        picked.lv = picked.burstLv - 1;
      }
      game.hooks.relicProc('final_spark');
    }
    state.inertiaBoost = hasRelic(game, 'inertia_drive') ? state.wave >= 5 ? 2 : state.wave >= 3 ? 1 : 0 : 0;
    if (state.score >= state.targetScore) { onStageClear(game); return; }
    if (state.taps <= 0) { game.hooks.onGameOver(); return; }
    if (state.wave > 1) {
      state.wave = 1;
      state.gridSize = 6;
      state.burstLv = overdriveOpeningLevel(game);
      state.waveMult = (state.bossMod && state.bossMod.id === 'onetap') ? 2.0 : 1.0;
      populateGrid(game, false);
    } else if (countRemainingDrops(game) === 0) {
      populateGrid(game, false);
    }
  } else {
    // A cleared board must never run the surviving-cell rules.
    if (countRemainingDrops(game) === 0) { onStageClear(game); return; }
    settleTacticalAnomalies(game);
    if (state.taps <= 0) { game.hooks.onGameOver(); return; }
  }
  if (state.coreId === 'ionizer' && state.chainCount >= CORE_PASSIVES.ionizer.cascadeMinChain) {
    state.cascadeCharge = true;
  }
  game.hooks.updateUI();
}

export function onStageClear(game) {
  const { state } = game;
  const t = game.hooks.t;
  if (state.stageCleared || (game.mode === 'tactical' && game.tacticalRoute.phase !== 'stage')) return;
  state.stageCleared = true;
  state.cascadeCharge = false;
  if (game.mode === 'tactical') {
    const boss = game.tacticalRoute.active === 'boss';
    const normal = !boss && !tacticalTraits(game).length;
    const brokerDividend = (state.coreId === 'broker' && state.taps >= CORE_PASSIVES.broker.tacticalDividendMinTaps)
      ? CORE_PASSIVES.broker.tacticalDividendGold
      : 0;
    const rawReward = (boss ? 10 : normal ? 3 : 6) + 2 * blessingRank(game, 'clear')
      + (!boss && !normal && state.coreId === 'chaos' ? 2 : 0)
      - (state.coreId === 'broker' ? 1 : 0)
      + brokerDividend;
    const reward = Math.max(1, rawReward);
    if (boss) {
      const bossId = tacticalBoss(game)?.id || '';
      recordBossDefeated(game, {
        isFreezeBoss: bossId === 'freeze_fortress' || tacticalTraits(game).includes('freeze'),
        isArea1Plus: (game.tacticalRoute?.area || 1) >= 1,
        isArea3Plus: (game.tacticalRoute?.area || 1) >= 3
      });
      if ((game.tacticalRoute?.area || 1) >= 3 && !state.victoryAchieved) {
        state.victoryAchieved = true;
        const { unlockedAscension } = recordOfficialVictory(game);
        recordDailyResult(game);
        game.hooks.onVictory({ mode: 'tactical', stage: state.stage, unlockedAscension });
      }
    }
    const endlessArea = Math.max(0, (game.tacticalRoute?.area || 1) - 3);
    const normalTapRecovery = endlessArea > 0 ? (endlessArea >= 3 ? 0 : 1) : 2;
    state.coins += reward;
    if (normal && normalTapRecovery > 0) state.taps = Math.min(state.maxTaps, state.taps + normalTapRecovery);
    if (hasRelic(game, 'clean_sweep') && (state.tapsUsedStage || 0) <= 2) {
      state.taps = Math.min(state.maxTaps, state.taps + 1);
      state.coins += 2;
      game.hooks.relicProc('clean_sweep');
    }
    commitBestRecords(game);
    game.hooks.pulseCoin();
    game.hooks.audio('chime', true);
    const clearBonus = normal && normalTapRecovery > 0
      ? (normalTapRecovery === 2 ? t('toast.stageClearTacBonus') : t('toast.stageClearTacBonus').replace('2', String(normalTapRecovery)))
      : '';
    game.hooks.toast(t('toast.stageClearTac', { reward, bonus: clearBonus }), '#00e58b');
    state.stage++;
    if (boss) offerTacticalBlessings(game);
    else completeTacticalCard(game);
    return;
  }
  const rawBaseReward = Math.max(1, 4 + Math.min(2, Math.floor(state.stage / 3)) - (state.coreId === 'broker' ? 1 : 0));
  const protoId = state.activeProtocol;
  state.activeProtocol = null;
  const baseReward = protoId === 'bounty' ? rawBaseReward * 2 : rawBaseReward;
  if (protoId === 'free_reroll') state.freeRerolls = (state.freeRerolls || 0) + 3;
  if (Array.isArray(state.breakthroughs) && state.breakthroughs.includes('free_reroll_engine')) {
    state.freeRerolls = (state.freeRerolls || 0) + 1;
  }
  state.pendingRelicDraft = [];
  if (protoId === 'relic_hunt') {
    const draftChoices = rollRelicDraftChoices(game, 3);
    if (draftChoices.length) {
      if (typeof game.hooks.openRelicDraft === 'function') {
        state.pendingRelicDraft = draftChoices;
      } else {
        const pickedId = draftChoices[0];
        const inv = curInv(game);
        inv.owned.push(pickedId);
        if (inv.equipped.length < maxSlots(game)) inv.equipped.push(pickedId);
        recordRelicDiscovery(game, pickedId);
      }
    }
  }
  if (state.bossMod) {
    recordBossDefeated(game, {
      isFreezeBoss: state.bossMod.id === 'freeze',
      isArea1Plus: state.stage >= 3,
      isArea3Plus: state.stage >= 9
    });
  }
  if (state.stage >= 18 && !state.victoryAchieved) {
    state.victoryAchieved = true;
    const { unlockedAscension } = recordOfficialVictory(game);
    recordDailyResult(game);
    game.hooks.onVictory({ mode: 'overdrive', stage: state.stage, unlockedAscension });
  }
  const tapBonus = hasRelic(game, 'pulse_cashout') ? state.taps * 2 : 0;
  const interest = Math.min(hasRelic(game, 'compound_interest') ? 10 : 5, Math.floor(state.coins / 5));
  const economy = state.odEconomy;
  economy.fundReturn = Math.floor(economy.fundPrincipal * 1.5);
  economy.fundPrincipal = 0;
  state.coins += baseReward + tapBonus + interest + economy.fundReturn;
  state.shopBaseReward = baseReward;
  state.shopTapBonus = tapBonus;
  commitBestRecords(game);
  game.hooks.pulseCoin();
  game.hooks.audio('chime', true);
  game.hooks.cutin(
    t('cutin.stageClear', {
      stage: state.stage,
      total: baseReward + tapBonus + interest,
      interestPart: game.mode === 'overdrive' ? t('cutin.stageClearInterest', { interest }) : ''
    }),
    '#00e58b',
    1200
  );
  game.hooks.updateUI();
  game.hooks.clearShopTimer();
  game.hooks.scheduleShop(() => {
    if (state.stageCleared && !state.runOver) {
      const proceedToShop = () => game.hooks.openShop(baseReward, tapBonus, interest);
      const proceedAfterBreakthrough = () => {
        if (state.pendingRelicDraft?.length && typeof game.hooks.openRelicDraft === 'function') {
          game.hooks.openRelicDraft(state.pendingRelicDraft, proceedToShop);
        } else {
          proceedToShop();
        }
      };
      if ((state.stage === 6 || state.stage === 12) && typeof game.hooks.openBreakthrough === 'function') {
        game.hooks.openBreakthrough(proceedAfterBreakthrough);
      } else {
        proceedAfterBreakthrough();
      }
    }
  }, 650);
}

export function consumeTool(game, id) {
  const idx = curInv(game).tools.indexOf(id);
  if (idx >= 0) {
    curInv(game).tools.splice(idx, 1);
    if (game.mode === 'overdrive' && hasRelic(game, 'tool_overclock')) {
      game.state.toolOverclockBonus = (game.state.toolOverclockBonus || 0) + 1;
      if (game.rng() < prob(game, 0.25)) game.state.taps += 1;
      game.hooks.relicProc('tool_overclock');
    }
  }
}

export function beginTapSequence(game, spendTap) {
  const { state } = game;
  const wasUnlocked = !state.tappedThisStage;
  state.tappedThisStage = true;
  state.tapRelicLog = [];
  state.echoCount = 0;
  state.midasGold = 0;
  state.beamSplits = 0;
  if (wasUnlocked) {
    game.hooks.audio('mechClick', 'lock');
    thawOpeningCells(game);
  }
  state.spentPulseThisTurn = spendTap;
  state.busy = true;
  if (spendTap) state.taps--;
  state.chainCount = 0;
  state.refillsThisTap = 0;
  state.firstBurstDone = false;
  state.edgeReflectLeft = (game.mode === 'tactical' && hasRelic(game, 'edge_reflect_2')) ? 2 : 0;
  state.crossBurstCount = 0;
  state.resonanceArcCount = 0;
  state.inResonanceArc = false;
}

export function activateCell(game, r, c) {
  const { state, grid, bumpers } = game;
  game.hooks.audio('init');
  if (state.busy || state.stageCleared || state.runOver ||
      (game.mode === 'tactical' && game.tacticalRoute.phase !== 'stage')) return;
  if (r < 0 || r >= state.gridSize || c < 0 || c >= state.gridSize) return;

  if (state.activeTool === 'swap') {
    if (!grid[r][c]) return;
    if (!state.swapFirst) {
      state.swapFirst = { r, c };
      game.hooks.audio('mechClick', 'equip');
      game.hooks.updateUI();
    } else {
      const a = state.swapFirst;
      const tmp = grid[a.r][a.c];
      grid[a.r][a.c] = grid[r][c];
      grid[r][c] = tmp;
      consumeTool(game, 'swap');
      state.swapFirst = null;
      state.activeTool = null;
      game.hooks.audio('mechClick', 'equip');
      game.hooks.updateUI();
      if (!state.tappedThisStage && shouldAutosaveStage(game)) saveRunState(game, 'stage');
    }
    return;
  }

  if (state.activeTool === 'blast') {
    if (!grid[r][c]) return;
    consumeTool(game, 'blast');
    state.activeTool = null;
    game.hooks.closeLoadoutSheet();
    beginTapSequence(game, false);
    burstCell(game, r, c, true);
    if (game.droplets.length === 0 && !state.pendingRefill) finishTurn(game);
    game.hooks.updateUI();
    return;
  }

  if (state.activeTool === 'phase_shift') {
    if (!grid[r][c]) return;
    grid[r][c].type = grid[r][c].type === 'cross' ? 'normal' : 'cross';
    grid[r][c].qJump = 1.0;
    state.phaseShiftUsed = true;
    state.activeTool = null;
    game.hooks.relicProc('phase_shift');
    game.hooks.audio('excite', 2, true);
    game.hooks.updateUI();
    if (!state.tappedThisStage && shouldAutosaveStage(game)) saveRunState(game, 'stage');
    return;
  }

  if (state.activeTool === 'push_one') {
    if (!state.swapFirst) {
      if (!grid[r][c]) return;
      state.swapFirst = { r, c };
      game.hooks.audio('mechClick', 'equip');
      game.hooks.updateUI();
    } else {
      const a = state.swapFirst;
      const dist = Math.abs(a.r - r) + Math.abs(a.c - c);
      if (dist === 1 && !grid[r][c] && !bumpers[r][c]) {
        grid[r][c] = grid[a.r][a.c];
        grid[a.r][a.c] = null;
        state.pushUsed = true;
        state.swapFirst = null;
        state.activeTool = null;
        game.hooks.relicProc('push_one');
        game.hooks.audio('mechClick', 'equip');
        game.hooks.updateUI();
        if (!state.tappedThisStage && shouldAutosaveStage(game)) saveRunState(game, 'stage');
      } else {
        state.swapFirst = null;
        game.hooks.updateUI();
      }
    }
    return;
  }

  if (state.activeTool === 'bumper_flip') {
    if (!bumpers[r]?.[c]) return;
    bumpers[r][c] = bumpers[r][c] === '/' ? '\\' : '/';
    state.bumperFlipUsed = true;
    state.activeTool = null;
    game.hooks.relicProc('bumper_flip');
    game.hooks.audio('reflect', true);
    game.hooks.updateUI();
    if (!state.tappedThisStage && shouldAutosaveStage(game)) saveRunState(game, 'stage');
    return;
  }

  if (state.activeTool === 'relay_node') {
    if (grid[r][c] || bumpers[r]?.[c]) return;
    grid[r][c] = makeDrop(game, Math.max(1, state.burstLv - 1), state.burstLv);
    grid[r][c].qJump = 1.0;
    state.relayNodeUsed = true;
    state.activeTool = null;
    game.hooks.relicProc('relay_node');
    game.hooks.audio('excite', 2, true);
    game.hooks.updateUI();
    if (!state.tappedThisStage && shouldAutosaveStage(game)) saveRunState(game, 'stage');
    return;
  }

  // Standard tap
  if (!grid[r][c] || state.taps <= 0) return;
  game.hooks.closeLoadoutSheet();
  const isFirstStageTap = !state.tappedThisStage;
  beginTapSequence(game, true);
  state.tapsUsedStage = (state.tapsUsedStage || 0) + 1;
  const boosted = game.mode === 'overdrive' && state.firstPulsePending && hasRelic(game, 'one_shot_pulse');
  state.firstPulsePending = false;
  if (boosted) game.hooks.relicProc('one_shot_pulse');
  const preIgnite = game.mode === 'tactical' && isFirstStageTap && hasRelic(game, 'pre_ignite');
  if (preIgnite) game.hooks.relicProc('pre_ignite');
  const isTargetFrozen = Boolean(grid[r]?.[c]?.frozen);
  const cascadeBoost = (!isTargetFrozen && state.coreId === 'ionizer' && state.cascadeCharge) ? CORE_PASSIVES.ionizer.cascadeTapBonus : 0;
  if (!isTargetFrozen) state.cascadeCharge = false;
  const glassBoost = state.coreId === 'glass' ? 2 : 0;
  const twinTap = game.mode === 'overdrive' && hasRelic(game, 'twin_tap');
  const boost = (boosted ? 3 : 0) + (preIgnite ? 1 : 0) + (twinTap ? 1 : 0) + glassBoost + cascadeBoost + state.inertiaBoost;
  state.inertiaBoost = 0;
  hitCell(game, r, c, 0, 0, false, true, 0, boost);
  if (twinTap) {
    game.hooks.relicProc('twin_tap');
    const cellSz = game.boardPx / state.gridSize;
    if (!game.hooks.isReducedMotion()) {
      spawnRing(game, (c + 0.5) * cellSz, (r + 0.5) * cellSz, '#ff70ab', cellSz * 1.15);
    }
    for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nr = r + dr, nc = c + dc;
      if (nr >= 0 && nr < state.gridSize && nc >= 0 && nc < state.gridSize && grid[nr]?.[nc]) {
        hitCell(game, nr, nc, dc, dr, false, false, 0, 0);
      }
    }
  }
  if (game.droplets.length === 0 && !state.pendingRefill) {
    finishTurn(game);
  }
  game.hooks.updateUI();
}

export function stepChain(game, dt, simDt) {
  const { state } = game;
  if (state.pendingRefill) {
    state.refillTimer -= dt;
    if (state.refillTimer <= 0) triggerEscalationRefill(game);
  }

  for (let i = game.droplets.length - 1; i >= 0; i--) {
    const d = game.droplets[i];
    if (!d) continue;
    if (!Number.isFinite(d.x) || !Number.isFinite(d.y) || !Number.isFinite(d.vx) || !Number.isFinite(d.vy) || Number.isNaN(d.rangeLeft)) {
      game.droplets.splice(i, 1);
      continue;
    }
    const cellSz = game.boardPx / state.gridSize;
    d.age = (d.age || 0) + Math.max(0, simDt);
    const speedStep = Math.hypot(d.vx, d.vy) * Math.max(0, simDt);
    const travel = Number.isFinite(d.rangeLeft) ? speedStep : 0;
    const remBefore = Number.isFinite(d.rangeLeft) ? Math.max(0, d.rangeLeft) : Infinity;
    const fraction = (travel > 0 && travel > remBefore) ? (remBefore / travel) : 1;
    d.x += d.vx * Math.max(0, simDt) * fraction;
    d.y += d.vy * Math.max(0, simDt) * fraction;
    if (Number.isFinite(d.rangeLeft)) d.rangeLeft = Math.max(0, remBefore - travel * fraction);
    d.traveledPx = (d.traveledPx || 0) + speedStep * fraction;
    const expired = (Number.isFinite(d.rangeLeft) && d.rangeLeft <= 0) || d.age >= 10;

    let hitEdge = false;
    if (d.x < 4 || d.x > game.boardPx - 4) {
      if (d.bouncesLeft > 0 || state.edgeReflectLeft > 0) {
        if (d.bouncesLeft > 0) {
          d.bouncesLeft--;
          if (game.mode === 'overdrive' && hasRelic(game, 'wall_reflect')) game.hooks.relicProc('wall_reflect');
        } else {
          state.edgeReflectLeft--;
          game.hooks.relicProc('edge_reflect_2');
        }
        d.vx = -d.vx;
        d.x = Math.max(5, Math.min(game.boardPx - 5, d.x));
        d.bounced = true;
        if (game.mode === 'tactical' && blessingRank(game, 'walls') > 0 && Number.isFinite(d.rangeLeft)) {
          d.rangeLeft += cellSz;
        }
        onBeamReflection(game);
        if (hasRelic(game, 'reflection_singularity')) d.reflections++;
        d.lastCell = '';
        hitEdge = true;
        spawnParticles(game, d.x, d.y, '#ffb020', 5);
      } else {
        if (game.mode === 'overdrive' && hasRelic(game, 'quantum_tunnel') && !d.tunneled && game.rng() < prob(game, 0.35)) {
          d.tunneled = true;
          d.x = d.x < 4 ? game.boardPx - 6 : 6;
          if (Number.isFinite(d.rangeLeft)) d.rangeLeft += cellSz * 2;
          d.lastCell = '';
          game.hooks.relicProc('quantum_tunnel');
          spawnParticles(game, d.x, d.y, '#00e5ff', 6);
          continue;
        }
                if (game.mode === 'overdrive' && hasRelic(game, 'edge_homing') && state.edgeHomingCount < 10 && game.rng() < prob(game, 0.25)) {
          for (let hr = 0; hr < state.gridSize; hr++) {
            let hit = false;
            for (let hc = 0; hc < state.gridSize; hc++) {
              const hd = game.grid[hr]?.[hc];
              if (hd && hd.lv >= hd.burstLv - 1) {
                state.edgeHomingCount++;
                game.hooks.relicProc('edge_homing');
                hitCell(game, hr, hc, d.vx, d.vy, false, false, 0, 0, d);
                hit = true;
                break;
              }
            }
            if (hit) break;
          }
        }
        game.droplets.splice(i, 1);
        continue;
      }
    }
    if (d.y < 4 || d.y > game.boardPx - 4) {
      if (d.bouncesLeft > 0 || state.edgeReflectLeft > 0) {
        if (d.bouncesLeft > 0) {
          d.bouncesLeft--;
          if (game.mode === 'overdrive' && hasRelic(game, 'wall_reflect')) game.hooks.relicProc('wall_reflect');
        } else {
          state.edgeReflectLeft--;
          game.hooks.relicProc('edge_reflect_2');
        }
        d.vy = -d.vy;
        d.y = Math.max(5, Math.min(game.boardPx - 5, d.y));
        d.bounced = true;
        if (game.mode === 'tactical' && blessingRank(game, 'walls') > 0 && Number.isFinite(d.rangeLeft)) {
          d.rangeLeft += cellSz;
        }
        onBeamReflection(game);
        if (hasRelic(game, 'reflection_singularity')) d.reflections++;
        d.lastCell = '';
        hitEdge = true;
        spawnParticles(game, d.x, d.y, '#ffb020', 5);
      } else {
        if (game.mode === 'overdrive' && hasRelic(game, 'quantum_tunnel') && !d.tunneled && game.rng() < prob(game, 0.35)) {
          d.tunneled = true;
          d.y = d.y < 4 ? game.boardPx - 6 : 6;
          if (Number.isFinite(d.rangeLeft)) d.rangeLeft += cellSz * 2;
          d.lastCell = '';
          game.hooks.relicProc('quantum_tunnel');
          spawnParticles(game, d.x, d.y, '#00e5ff', 6);
          continue;
        }
                if (game.mode === 'overdrive' && hasRelic(game, 'edge_homing') && state.edgeHomingCount < 10 && game.rng() < prob(game, 0.25)) {
          for (let hr = 0; hr < state.gridSize; hr++) {
            let hit = false;
            for (let hc = 0; hc < state.gridSize; hc++) {
              const hd = game.grid[hr]?.[hc];
              if (hd && hd.lv >= hd.burstLv - 1) {
                state.edgeHomingCount++;
                game.hooks.relicProc('edge_homing');
                hitCell(game, hr, hc, d.vx, d.vy, false, false, 0, 0, d);
                hit = true;
                break;
              }
            }
            if (hit) break;
          }
        }
        game.droplets.splice(i, 1);
        continue;
      }
    }
    if (hitEdge) {
      game.hooks.audio('reflect', false);
      if (!expired && game.mode === 'overdrive' && hasRelic(game, 'wall_prism') && game.droplets.length < MAX_DROPLETS) {
        game.hooks.relicProc('wall_prism');
        for (const sgn of [-1, 1]) {
          if (game.droplets.length >= MAX_DROPLETS) break;
          game.droplets.push({
            x: d.x, y: d.y,
            vx: d.vx * 0.707 - sgn * d.vy * 0.707,
            vy: d.vy * 0.707 + sgn * d.vx * 0.707,
            pierce: d.pierce, pierceLeft: d.pierceLeft || 0, rangeLeft: d.rangeLeft, reflections: d.reflections, bridge: d.bridge, ampBonus: d.ampBonus || 0,
            bouncesLeft: 0, bounced: true, lastCell: '', color: '#38bdf8'
          });
        }
      } else if (!expired && game.mode === 'overdrive' && hasRelic(game, 'split_bounce') && game.rng() < prob(game, 0.40) && game.droplets.length < MAX_DROPLETS) {
        game.hooks.relicProc('split_bounce');
        game.droplets.push({
          x: d.x, y: d.y,
          vx: d.vx * 0.85 - d.vy * 0.4,
          vy: d.vy * 0.85 + d.vx * 0.4,
          pierce: d.pierce, rangeLeft: d.rangeLeft, reflections: d.reflections, bridge: d.bridge,
          bouncesLeft: 0, bounced: true, lastCell: '', color: '#ff70ab'
        });
      }
    }

    const c = Math.floor(d.x / cellSz);
    const r = Math.floor(d.y / cellSz);
    if (r < 0 || r >= state.gridSize || c < 0 || c >= state.gridSize) {
      if (expired) game.droplets.splice(i, 1);
      continue;
    }
    const key = r + ',' + c;
    if (key === d.lastCell) {
      if (expired) game.droplets.splice(i, 1);
      continue;
    }

    if (game.bumpers[r]?.[c]) {
      d.lastCell = key;
      const b = game.bumpers[r][c];
      const ovx = d.vx, ovy = d.vy;
      const bx = (c + 0.5) * cellSz, by = (r + 0.5) * cellSz;
      const loopKey = `${r},${c},${Math.sign(ovx)},${Math.sign(ovy)}`;
      if (!d.visitedBumpers) d.visitedBumpers = new Set();
      d.bumperBounces = (d.bumperBounces || 0) + 1;
      if (d.visitedBumpers.has(loopKey) || d.bumperBounces > MAX_BUMPER_BOUNCES) {
        spawnRing(game, bx, by, '#7c8ca8', cellSz * 0.45);
        game.droplets.splice(i, 1);
        continue;
      }
      d.visitedBumpers.add(loopKey);
      if (b === '/') { d.vx = -ovy; d.vy = -ovx; }
      else { d.vx = ovy; d.vy = ovx; }
      game.hooks.audio('reflect', true);
      onBeamReflection(game);
      if (game.mode === 'overdrive' && d.isDiagonal && hasRelic(game, 'cross_matrix') && game.droplets.length < MAX_DROPLETS - 2 && game.rng() < prob(game, 0.35)) {
        game.hooks.relicProc('cross_matrix');
        spawnDroplet(game, r, c, 1, 0, { color: '#38bdf8' });
        spawnDroplet(game, r, c, -1, 0, { color: '#38bdf8' });
      }
      if (hasRelic(game, 'reflection_singularity')) d.reflections++;
      spawnRing(game, bx, by, '#00e5ff', cellSz * 0.6);
      spawnParticles(game, bx, by, '#00e5ff', 6);
      if (game.mode === 'tactical' && hasRelic(game, 'bumper_relay') && !d.bumperRelayUsed && Number.isFinite(d.rangeLeft)) {
        d.rangeLeft = beamRange(game);
        d.bumperRelayUsed = true;
        game.hooks.relicProc('bumper_relay');
      }
      if (game.mode === 'overdrive' && hasRelic(game, 'bumper_amp')) {
        d.ampBonus = (d.ampBonus || 0) + 1;
        d.rangeLeft = beamRange(game);
        game.hooks.relicProc('bumper_amp');
      }
      if (game.mode === 'overdrive' && (hasRelic(game, 'bumper_nova') || (hasRelic(game, 'bumper_shatter') && game.rng() < prob(game, 0.35)))) {
        const isNova = hasRelic(game, 'bumper_nova');
        game.bumpers[r][c] = null;
        if (hasRelic(game, 'hazard_bounty') && state.hazardBountyGold < 6 && game.rng() < prob(game, 0.20)) {
          state.hazardBountyGold++;
          awardGold(game, 'hazard_bounty', 1);
        }
        if (isNova) {
          game.hooks.relicProc('bumper_nova');
          state.novaSites.push([r, c]);
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) {
            spawnDroplet(game, r, c, dx, dy, { pierce: true, color: '#ff2e7e' });
          }
        } else {
          game.hooks.relicProc('bumper_shatter');
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            spawnDroplet(game, r, c, dx, dy, { color: '#ffb020' });
          }
        }
        spawnRing(game, bx, by, '#ff2e7e', cellSz * 1.15);
      }
      if (expired) game.droplets.splice(i, 1);
      continue;
    }

    if (game.grid[r]?.[c]) {
      d.lastCell = key;
      if (d.reflections) game.hooks.relicProc('reflection_singularity');
      d.passedObstacle = false;
      splitOnHit(game, r, c, d);
      hitCell(game, r, c, d.vx, d.vy, d.bounced, false, d.reflections, 0, d);
      const burstHappened = !game.grid[r]?.[c];
      if (burstHappened && (d.pierceLeft || 0) > 0) {
        d.pierceLeft--;
        if (hasRelic(game, 'pierce_lens')) game.hooks.relicProc('pierce_lens');
        else if (hasRelic(game, 'glass_accelerator')) game.hooks.relicProc('glass_accelerator');
      } else if ((!d.pierce && !d.passedObstacle) || expired) {
        game.droplets.splice(i, 1);
      }
    } else if (expired) {
      game.droplets.splice(i, 1);
      spawnRing(game, d.x, d.y, '#7df3ff', cellSz * 0.28);
      spawnParticles(game, d.x, d.y, '#00e5ff', 3);
      if (game.mode === 'tactical' && hasRelic(game, 'chain_spark')) {
        let best = null, bestRem = Infinity;
        for (const [dr, dc] of [[-1, 0], [0, -1], [0, 1], [1, 0]]) {
          const nr = r + dr, nc = c + dc;
          const nd = game.grid[nr]?.[nc];
          if (nd) {
            const remHp = Math.max(1, nd.burstLv - nd.lv);
            if (remHp < bestRem) { bestRem = remHp; best = [nr, nc]; }
          }
        }
        if (best) {
          game.hooks.relicProc('chain_spark');
          exciteCell(game, best[0], best[1], 1, false, 0);
        }
      }
      if (game.mode === 'overdrive' && hasRelic(game, 'residual_echo')) {
        game.hooks.relicProc('residual_echo');
        for (const [dr, dc] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
          const nr = r + dr, nc = c + dc;
          if (game.grid[nr]?.[nc]) exciteCell(game, nr, nc, 1, false, 0);
        }
      }
    } else {
      if (hasRelic(game, 'vacuum_bridge')) {
        d.lastCell = key;
        d.bridge++;
      }
      if (game.mode === 'overdrive' && hasRelic(game, 'void_magnet') && !d.magnetUsed) {
        let best = null, bestDist = 999;
        for (let vr = 0; vr < state.gridSize; vr++) {
          for (let vc = 0; vc < state.gridSize; vc++) {
            if (game.grid[vr]?.[vc]) {
              const dist = Math.hypot(vr - r, vc - c);
              if (dist < bestDist) { bestDist = dist; best = [vr, vc]; }
            }
          }
        }
        if (best) {
          const spd = Math.hypot(d.vx, d.vy) || 1;
          const dx = best[1] - c, dy = best[0] - r;
          const m = Math.hypot(dx, dy) || 1;
          d.vx = (dx / m) * spd;
          d.vy = (dy / m) * spd;
          d.magnetUsed = true;
          d.lastCell = key;
          game.hooks.relicProc('void_magnet');
        }
      }
    }
  }

  // Overdrive Cross Burst (up to 4 per Wave)
  if (game.mode === 'overdrive' && hasRelic(game, 'cross_burst') && state.crossBurstCount < 4 && game.droplets.length >= 2) {
    const cellSz = game.boardPx / state.gridSize;
    outer: for (let i = 0; i < game.droplets.length; i++) {
      for (let j = i + 1; j < game.droplets.length; j++) {
        if (Math.hypot(game.droplets[i].x - game.droplets[j].x, game.droplets[i].y - game.droplets[j].y) < 10) {
          const cr = Math.floor(game.droplets[i].y / cellSz);
          const cc = Math.floor(game.droplets[i].x / cellSz);
          state.crossBurstCount++;
          game.hooks.relicProc('cross_burst');
          triggerHitstop(game, 24);
          game.hooks.audio('pop', state.chainCount + 2, true, false);
          spawnRing(game, game.droplets[i].x, game.droplets[i].y, '#a78bfa', cellSz * 1.4);
          addFloater(game, game.droplets[i].x, game.droplets[i].y, game.hooks.t('floater.cross'), '#f472b6', 13);
          for (let dr = -1; dr <= 1; dr++) {
            for (let dc = -1; dc <= 1; dc++) {
              const nr = cr + dr, nc = cc + dc;
              if (nr >= 0 && nr < state.gridSize && nc >= 0 && nc < state.gridSize && game.grid[nr]?.[nc]) {
                hitCell(game, nr, nc, 0, 0, false, false);
              }
            }
          }
          break outer;
        }
      }
    }
  }

  if (state.busy && game.droplets.length === 0 && !state.pendingRefill) {
    finishTurn(game);
  }
}

export function tickVisuals(game, dt) {
  const { state } = game;
  for (let r = 0; r < state.gridSize; r++) {
    for (let c = 0; c < state.gridSize; c++) {
      const d = game.grid[r]?.[c];
      if (!d) continue;
      if (d.scale < 1) d.scale = Math.min(1, d.scale + dt * 6);
      if (d.pulse > 0) d.pulse = Math.max(0, d.pulse - dt * 5);
      if (d.qJump > 0) d.qJump = Math.max(0, d.qJump - dt * 5.6);
      if (!d.frozen) {
        const rem = Math.max(1, d.burstLv - d.lv);
        const omega = rem <= 1 ? 7.8 : (rem === 2 ? 4.4 : (rem === 3 ? 2.6 : 1.5));
        d.phase = (d.phase || 0) + dt * omega;
      }
    }
  }
  for (let i = game.rings.length - 1; i >= 0; i--) {
    const rg = game.rings[i];
    rg.r += (rg.maxR - rg.r) * Math.min(1, dt * 13);
    rg.life -= dt * 3.0;
    if (rg.life <= 0) game.rings.splice(i, 1);
  }
  for (let i = game.arcs.length - 1; i >= 0; i--) {
    game.arcs[i].life -= dt * 5.5;
    if (game.arcs[i].life <= 0) game.arcs.splice(i, 1);
  }
  for (let i = game.particles.length - 1; i >= 0; i--) {
    const p = game.particles[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt * 2.4;
    if (p.life <= 0) game.particles.splice(i, 1);
  }
  for (let i = game.floaters.length - 1; i >= 0; i--) {
    const f = game.floaters[i];
    f.y += f.vy * dt;
    f.life -= dt * 1.25;
    if (f.life <= 0) game.floaters.splice(i, 1);
  }
  if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 22);
  if (state.edgePulse > 0) state.edgePulse = Math.max(0, state.edgePulse - dt * 2.4);
}
