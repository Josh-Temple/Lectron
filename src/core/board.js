import {
  overdriveAssistRate,
  overdriveHazards,
  shuffle
} from '../data/config.js';
import { calcUpgradeStats } from '../data/upgrades.js';
import {
  countRemainingDrops,
  curInv,
  hasRelic,
  prob
} from './state.js';
import { isTacticalFreezeBoss, tacticalTraits } from './tactical.js';

export function createEmptyBoard(game, size) {
  game.grid = Array.from({ length: size }, () => Array(size).fill(null));
  game.bumpers = Array.from({ length: size }, () => Array(size).fill(null));
}

export function makeDrop(game, lv, burstLv, opts = {}) {
  return {
    lv,
    burstLv,
    type: opts.type || 'normal',
    frozen: !!opts.frozen,
    armor: opts.armor || null,
    scale: 0.15,
    pulse: 0,
    qJump: 0,
    phase: game.rng() * Math.PI * 2
  };
}

export function tacticalGap(game, r, c, size) {
  if (game.state.stage % 2 === 0) return r === c || r + c === size - 1;
  const band = Math.floor(size / 2);
  return r === band || c === band;
}

export function applyTacticalAnomalies(game) {
  const traits = tacticalTraits(game);
  if (!traits.length) return;
  const { state, grid, bumpers, rng } = game;
  const size = state.gridSize;

  if (traits.includes('gap')) {
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (!tacticalGap(game, r, c, size)) continue;
        grid[r][c] = null;
        bumpers[r][c] = null;
      }
    }
    state.wave2Preview = state.wave2Preview?.filter(({ r, c }) => !tacticalGap(game, r, c, size)) || null;
    if (!countRemainingDrops(game)) grid[0][1] = makeDrop(game, state.burstLv - 1, state.burstLv);
  }

  if (traits.includes('mirror')) {
    const cells = shuffle(grid.flatMap((row, r) => row.flatMap((drop, c) => drop ? [{ r, c }] : [])), rng);
    const count = Math.min(6, Math.max(0, cells.length - 4));
    for (const { r, c } of cells.slice(0, count)) {
      grid[r][c] = null;
      bumpers[r][c] = (r + c) % 2 === 0 ? '/' : '\\';
    }
    for (const { r, c } of cells.slice(count)) grid[r][c].burstLv += 1 + (r + c) % 2;
  }

  if (traits.includes('armor')) {
    const row = state.stage % 2 === 0 ? 0 : Math.floor(size / 2);
    const alignment = row === 0 ? 'LR' : 'UD';
    for (let c = 0; c < size; c++) {
      bumpers[row][c] = null;
      grid[row][c] ??= makeDrop(game, state.burstLv - 2, state.burstLv);
      grid[row][c].armor = alignment;
    }
  }

  if (traits.includes('freeze')) {
    const drops = grid.flat().filter(Boolean);
    const unfrozen = shuffle(drops.filter(drop => !drop.frozen), rng);
    const toFreeze = Math.max(0, Math.ceil(drops.length / 2) - (drops.length - unfrozen.length));
    for (const drop of unfrozen.slice(0, toFreeze)) drop.frozen = true;
  }
}

export function settleTacticalAnomalies(game) {
  const traits = tacticalTraits(game);
  if (game.state.spentPulseThisTurn && traits.includes('cooling')) {
    game.state.coolingTurnCount = (game.state.coolingTurnCount || 0) + 1;
    if (game.state.coolingTurnCount % 2 === 0) {
      const drop = game.grid.flat().find(cell => cell && cell.lv > 1 && cell.burstLv - cell.lv === 1);
      if (drop) {
        drop.lv--;
        drop.cooled = true;
        game.hooks.flashAnomaly(game.hooks.t('anomaly.cooled'));
      }
    }
  }
  if (game.state.spentPulseThisTurn && traits.includes('freeze')) {
    if (isTacticalFreezeBoss(game)) {
      game.state.freezeTurnCount++;
      if (game.state.freezeTurnCount % 2 !== 0) return;
    }
    const drop = game.grid.flat().find(cell => cell && !cell.frozen);
    if (drop) {
      drop.frozen = true;
      game.hooks.flashAnomaly(game.hooks.t('anomaly.refrozen'));
    }
  }
}

export function thawOpeningCells(game) {
  if (game.mode !== 'tactical' || !hasRelic(game, 'thaw_wave')) return;
  const frozen = game.grid.flat().filter(drop => drop?.frozen).slice(0, 2);
  for (const drop of frozen) drop.frozen = false;
  if (frozen.length) game.hooks.relicProc('thaw_wave');
}

export function applyRefillObstacles(game) {
  const extraIce = hasRelic(game, 'extreme_inflation') ? 4 : 0;
  const hazards = overdriveHazards(game.state.burstLv, game.state.wave);
  if (!hazards.ice && !extraIce) return;

  const { grid, bumpers, rng } = game;
  const occupied = shuffle(grid.flatMap((row, r) => row.flatMap((drop, c) => drop ? [{ r, c }] : [])), rng);
  if (hazards.blank) {
    const blanks = Math.min(Math.floor(occupied.length * hazards.blank), Math.max(0, occupied.length - extraIce - 2));
    for (const { r, c } of occupied.splice(0, blanks)) grid[r][c] = null;
    const deflector = occupied.length > extraIce + 1 ? occupied.pop() : null;
    if (deflector) {
      const { r, c } = deflector;
      grid[r][c] = null;
      bumpers[r][c] = rng() < 0.5 ? '/' : '\\';
    }
  }

  const iceCount = Math.min(occupied.length, Math.floor(occupied.length * hazards.ice) + extraIce);
  const armorCount = Math.floor(occupied.length * hazards.armor);
  occupied.forEach(({ r, c }, i) => {
    if (i < iceCount) grid[r][c].frozen = true;
    else if (i < iceCount + armorCount) grid[r][c].armor = rng() < 0.5 ? 'UD' : 'LR';
  });
}

export function applyPreCharge(game) {
  if (game.mode !== 'overdrive') return;
  const preLv = game.state.inv.overdrive.upgrades.pre_charge || 0;
  if (preLv <= 0) return;
  let remaining = calcUpgradeStats('pre_charge', preLv).charges;
  const size = game.state.gridSize;
  while (remaining > 0) {
    const cands = [];
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        const d = game.grid[r][c];
        if (d && !d.frozen && d.type !== 'prism' && d.lv < d.burstLv - 1) cands.push(d);
      }
    }
    if (cands.length === 0) break;
    const picked = cands[Math.floor(game.rng() * cands.length)];
    picked.lv = Math.min(picked.burstLv - 1, picked.lv + 1);
    remaining--;
  }
}

export function populateGrid(game, isRefill = false) {
  const { state, tuning, rng } = game;
  const size = state.gridSize;
  createEmptyBoard(game, size);
  const { grid, bumpers } = game;
  const muts = curInv(game).mutations;

  if (game.mode === 'tactical') {
    const st = state.stage;
    const endlessArea = Math.max(0, (game.tacticalRoute?.area || 1) - 3);
    const baseDensity = Math.min(0.84, 0.56 + st * 0.02);
    const density = endlessArea > 0 ? Math.min(0.94, baseDensity + endlessArea * 0.04) : baseDensity;
    let bLv = st >= 13 ? Math.max(5, tuning.initBurstLv + 1) : tuning.initBurstLv;
    if (endlessArea > 0) bLv = Math.min(10, bLv + endlessArea);
    state.burstLv = bLv;
    const critRatio = endlessArea > 0 ? Math.max(0.14, 0.34 - endlessArea * 0.05) : 0.34;
    const baseFrozenRate = Math.min(0.24, 0.10 + Math.max(0, st - 7) * 0.015);
    const frozenRate = endlessArea > 0 ? Math.min(0.48, baseFrozenRate + endlessArea * 0.07) : baseFrozenRate;
    const baseArmorRate = Math.min(0.22, 0.09 + Math.max(0, st - 9) * 0.015);
    const armorRate = endlessArea > 0 ? Math.min(0.44, baseArmorRate + endlessArea * 0.07) : baseArmorRate;

    if (st >= 5) {
      const bCount = Math.min(4, 1 + Math.floor((st - 5) / 3));
      for (let i = 0; i < bCount; i++) {
        const r = 1 + Math.floor(rng() * (size - 2));
        const c = 1 + Math.floor(rng() * (size - 2));
        bumpers[r][c] = rng() < 0.5 ? '/' : '\\';
      }
    }

    let criticals = 0;
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (bumpers[r][c]) continue;
        if (rng() < density) {
          const roll = rng();
          let lv = roll < critRatio ? bLv - 1 : roll < 0.72 ? Math.max(1, bLv - 2) : Math.max(1, bLv - 3);
          if (lv === bLv - 1) criticals++;
          let type = 'normal';
          if (st >= 3 && rng() < Math.min(0.32, 0.12 + (st - 3) * 0.02)) type = 'cross';
          let frozen = (st >= 7 || endlessArea > 0) && rng() < frozenRate;
          let armor = null;
          if (!frozen && (st >= 9 || endlessArea > 0) && rng() < armorRate) {
            armor = rng() < 0.5 ? 'UD' : 'LR';
          }
          grid[r][c] = makeDrop(game, lv, bLv, { type, frozen, armor });
        }
      }
    }
    let guard = 0;
    while (criticals < 4 && guard++ < 50) {
      const r = Math.floor(rng() * size), c = Math.floor(rng() * size);
      if (grid[r][c] && grid[r][c].lv < bLv - 1) {
        grid[r][c].lv = bLv - 1;
        grid[r][c].frozen = false;
        criticals++;
      }
    }
    state.wave2Preview = null;
    state.wave2Done = false;
    if (st >= 11 || endlessArea > 0) {
      state.wave2Preview = [];
      const baseW2 = Math.min(12, 6 + Math.floor(Math.max(0, st - 11) / 2));
      const w2Count = endlessArea > 0 ? Math.min(20, baseW2 + endlessArea * 2) : baseW2;
      for (let i = 0; i < w2Count; i++) {
        const r = Math.floor(rng() * size), c = Math.floor(rng() * size);
        if (!bumpers[r][c] && !state.wave2Preview.some(p => p.r === r && p.c === c)) {
          state.wave2Preview.push({ r, c, lv: bLv - 1 - (i % 2), type: i % 3 === 0 ? 'cross' : 'normal' });
        }
      }
    }
    applyTacticalAnomalies(game);
  } else {
    const bLv = state.burstLv;
    const isOneTapBoss = !isRefill && state.bossMod && state.bossMod.id === 'onetap';
    const pressure = Math.min(3, Math.max(0, Math.floor((bLv - 19) / 6)));
    const trait = state.stageTrait || 'standard';
    const baseDensity = isRefill ? 0.68 : (isOneTapBoss ? 0.78 : Math.min(0.82, 0.60 + state.stage * 0.015));
    const density = trait === 'dense' ? Math.min(0.90, baseDensity + 0.10) : baseDensity;

    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (rng() < density) {
          let lv;
          if (isOneTapBoss && rng() < 0.70) {
            lv = bLv - 1;
          } else if (isRefill && hasRelic(game, 'crit_refill') && rng() < prob(game, 0.35 / (1 + pressure))) {
            lv = bLv - 1;
            game.hooks.relicProc('crit_refill');
          } else {
            const roll = rng();
            const remaining = roll < 0.36 ? 1 : roll < 0.75 ? 2 : 3;
            lv = Math.max(1, bLv - remaining - pressure);
          }
          let type = 'normal';
          const rMut = rng();
          const prismRate = pressure ? Math.min(muts.prism * 0.08, 0.20 / pressure) : muts.prism * 0.08;
          const goldRate = muts.golden * 0.10 + (trait === 'gold_vein' ? 0.06 : 0);
          const crossRate = muts.cross * 0.12 + (trait === 'diagonal' ? 0.15 : 0);
          if (rMut < prismRate) type = 'prism';
          else if (rMut < prismRate + goldRate) type = 'golden';
          else if (rMut < prismRate + goldRate + crossRate) type = 'cross';
          grid[r][c] = makeDrop(game, lv, bLv, { type });
        }
      }
    }
    if (isRefill && game.droplets.length > 0 && rng() * 100 <
        overdriveAssistRate(state.stage, bLv, state.wave, tuning.assistRate)) {
      const cellSz = game.boardPx / size;
      let assisted = 0;
      for (const d of game.droplets) {
        if (assisted >= 3) break;
        const tr = Math.floor((d.y + d.vy * 0.18) / cellSz);
        const tc = Math.floor((d.x + d.vx * 0.18) / cellSz);
        if (tr >= 0 && tr < size && tc >= 0 && tc < size) {
          grid[tr][tc] = makeDrop(game, bLv - 1, bLv, { type: 'normal' });
          assisted++;
        }
      }
    }
    if (!countRemainingDrops(game)) grid[Math.floor(size / 2)][Math.floor(size / 2)] = makeDrop(game, bLv - 1, bLv);
    if (trait === 'cryo') {
      const unfrozen = shuffle(grid.flatMap((row, r) => row.flatMap((drop, c) => drop && !drop.frozen ? [{ r, c }] : [])), rng);
      const targetFreeze = Math.min(unfrozen.length, Math.max(isRefill ? 1 : 2, Math.round(unfrozen.length * 0.12)));
      for (const { r, c } of unfrozen.slice(0, targetFreeze)) grid[r][c].frozen = true;
    } else if (trait === 'deflector') {
      const emptyOrDrop = shuffle(grid.flatMap((row, r) => row.flatMap((_, c) => !bumpers[r][c] ? [{ r, c }] : [])), rng);
      let placed = 0;
      for (const { r, c } of emptyOrDrop) {
        if (placed >= 2) break;
        if (grid[r][c] && countRemainingDrops(game) <= 4) continue;
        grid[r][c] = null;
        bumpers[r][c] = rng() < 0.5 ? '/' : '\\';
        placed++;
      }
    }
    if (isRefill) {
      applyRefillObstacles(game);
      const drops = grid.flat().filter(Boolean);
      if (hasRelic(game, 'chaos_refill') && rng() < prob(game, 0.25)) {
        for (const drop of drops) {
          drop.frozen = false;
          drop.armor = null;
        }
        game.hooks.relicProc('chaos_refill');
      }
      if (state.wave >= 4 && hasRelic(game, 'refill_overdose')) {
        for (const drop of shuffle(drops, rng).slice(0, 3)) drop.lv = drop.burstLv - 1;
        game.hooks.relicProc('refill_overdose');
      }
    }
    if (!isRefill && state.bossMod && state.bossMod.id === 'freeze') {
      let f = 0, tries = 0;
      while (f < 6 && tries++ < 80) {
        const r = Math.floor(rng() * size), c = Math.floor(rng() * size);
        if (grid[r][c] && !grid[r][c].frozen) { grid[r][c].frozen = true; f++; }
      }
    }
    applyPreCharge(game);
  }
}
