import { MAX_BUMPER_BOUNCES, overdriveHazards } from '../data/config.js';
import { CORE_PASSIVES } from '../data/cores.js';
import { calcUpgradeStats } from '../data/upgrades.js';
import { countBenchRelics, countRemainingDrops, hasRelic } from './state.js';
import { blessingRank, tacticalTraits } from './tactical.js';

const CARDINAL_DIRECTIONS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const DIAGONAL_DIRECTIONS = [[1, 1], [-1, 1], [1, -1], [-1, -1]];
const ALL_DIRECTIONS = [...CARDINAL_DIRECTIONS, ...DIAGONAL_DIRECTIONS];
const WALL_AXES = [['x', 'vx'], ['y', 'vy']];

export function beamRangeCells(game, { forPreview = false, firstStageBurst = false } = {}) {
  if (game.mode === 'tactical') {
    if (hasRelic(game, 'last_pulse') && countRemainingDrops(game) <= 3) {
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

export function beamWallBounces(game) {
  let bounces = 0;
  if (game.mode === 'overdrive') {
    if (hasRelic(game, 'wall_reflect')) bounces++;
    if (Array.isArray(game.state.breakthroughs) && game.state.breakthroughs.includes('wall_mastery')) bounces++;
  }
  if (game.state.mirrorShieldActive || tacticalTraits(game).includes('mirror')) bounces = Math.max(bounces, 2);
  return bounces + blessingRank(game, 'walls');
}

export function reflectAtBumper(beam, row, col, bumper) {
  const { vx, vy } = beam;
  // Re-entering the same bumper from the same direction closes a loop.
  const key = `${row},${col},${Math.sign(vx)},${Math.sign(vy)}`;
  if (!beam.visitedBumpers) beam.visitedBumpers = new Set();
  beam.bumperBounces = (beam.bumperBounces || 0) + 1;
  if (beam.visitedBumpers.has(key) || beam.bumperBounces > MAX_BUMPER_BOUNCES) return false;
  beam.visitedBumpers.add(key);
  beam.vx = bumper === '/' ? -vy : vy;
  beam.vy = bumper === '/' ? -vx : vx;
  return true;
}

export function traceTacticalRangePreview(game, r, c) {
  if (!game || game.mode !== 'tactical') return [];
  const { state, grid, bumpers } = game;
  const size = state.gridSize;
  const drop = grid[r]?.[c];
  if (!drop) return [];

  let directions = CARDINAL_DIRECTIONS;
  if (drop.lv >= drop.burstLv - 1 && hasRelic(game, 'overcharge_det')) {
    directions = ALL_DIRECTIONS;
  } else if (drop.type === 'cross') {
    directions = DIAGONAL_DIRECTIONS;
  }

  const baseCells = beamRangeCells(game, { forPreview: true });
  const finiteRange = Number.isFinite(baseCells);
  const baseBounces = beamWallBounces(game);
  const wallRangeBonus = finiteRange && blessingRank(game, 'walls') > 0 ? 1 : 0;
  const nearWall = 0.08, farWall = size - nearWall;
  const pierce = !state.tappedThisStage && hasRelic(game, 'first_pierce');
  const hasBumperRelay = hasRelic(game, 'bumper_relay');

  return directions.map(([dx, dy]) => {
    const mag = Math.hypot(dx, dy) || 1;
    const beam = { x: c + 0.5, y: r + 0.5, vx: dx / mag, vy: dy / mag };
    const points = [[beam.x, beam.y]];
    let remaining = finiteRange ? baseCells : size * 3;
    let bouncesLeft = baseBounces;
    let bumperRelayUsed = false;
    let lastCell = `${r},${c}`;

    for (let step = 0; step < 240 && remaining > 1e-6; step++) {
      const move = Math.min(0.25, remaining);
      beam.x += beam.vx * move;
      beam.y += beam.vy * move;
      remaining -= move;

      if (beam.x < nearWall || beam.x > farWall || beam.y < nearWall || beam.y > farWall) {
        for (const [position, velocity] of WALL_AXES) {
          if (beam[position] >= nearWall && beam[position] <= farWall) continue;
          beam[position] = Math.max(nearWall, Math.min(farWall, beam[position]));
          points.push([beam.x, beam.y]);
          if (bouncesLeft <= 0) return { points, endedByRange: false };
          bouncesLeft--;
          beam[velocity] = -beam[velocity];
          remaining += wallRangeBonus;
        }
        lastCell = '';
        continue;
      }

      const col = Math.max(0, Math.min(size - 1, Math.floor(beam.x)));
      const row = Math.max(0, Math.min(size - 1, Math.floor(beam.y)));
      const key = `${row},${col}`;
      if (key !== lastCell) {
        const bumper = bumpers[row]?.[col];
        if (bumper) {
          lastCell = key;
          beam.x = col + 0.5;
          beam.y = row + 0.5;
          points.push([beam.x, beam.y]);
          if (!reflectAtBumper(beam, row, col, bumper)) break;
          if (hasBumperRelay && !bumperRelayUsed && finiteRange) {
            remaining = baseCells;
            bumperRelayUsed = true;
          }
          continue;
        }
        if (grid[row]?.[col]) {
          lastCell = key;
          if (!pierce) {
            points.push([col + 0.5, row + 0.5]);
            break;
          }
        }
      }
      if (remaining <= 1e-6) {
        points.push([beam.x, beam.y]);
        return { points, endedByRange: finiteRange };
      }
    }
    return { points, endedByRange: false };
  });
}
