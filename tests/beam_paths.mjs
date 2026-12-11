import assert from 'node:assert/strict';
import test from 'node:test';
import { createEmptyBoard, makeDrop } from '../src/core/board.js';
import { createGameContext } from '../src/core/state.js';
import {
  beamRangeCells, countRemainingAtoms, spawnDroplet, stepChain, traceTacticalRangePreview
} from '../src/core/simulation.js';

function board(mode, relics = []) {
  const game = createGameContext({ rng: () => 0 });
  game.mode = mode;
  game.boardPx = 120;
  game.state.inv[mode].equipped = relics;
  createEmptyBoard(game, 6);
  return game;
}

test('a corner uses the beam bounce before the shared bounce and plays one reflection sound', () => {
  const game = board('tactical', ['edge_reflect_2']);
  game.tacticalRoute = { blessings: { walls: 1 } };
  game.state.edgeReflectLeft = 1;
  const events = [];
  game.hooks.relicProc = id => events.push([id, game.droplets[0].x, game.droplets[0].y]);
  game.hooks.audio = id => events.push(id);
  spawnDroplet(game, 5, 0, -1, 1, { bouncesLeft: 1 });
  const [beam] = game.droplets;
  const { rangeLeft, vx, vy } = beam;
  Object.assign(beam, { x: 1, y: 119 });

  stepChain(game, 0, 0);

  assert.deepEqual([beam.x, beam.y, beam.vx, beam.vy], [5, 115, -vx, -vy]);
  assert.deepEqual([beam.bouncesLeft, game.state.edgeReflectLeft], [0, 0]);
  assert.equal(beam.rangeLeft, rangeLeft + 40); // One 20 px cell per wall.
  assert.deepEqual(events, [['edge_reflect_2', 5, 119], 'reflect']);
});

test('a corner tunnels on X first, then homes on the first critical cell on the next step', () => {
  const game = board('overdrive', ['quantum_tunnel', 'edge_homing']);
  const procs = [];
  game.hooks.relicProc = id => procs.push(id);
  game.grid[1][3] = makeDrop(game, 3, 4, { frozen: true });
  game.grid[2][1] = makeDrop(game, 3, 4, { frozen: true });
  spawnDroplet(game, 5, 0, -1, 1);
  const [beam] = game.droplets;
  Object.assign(beam, { x: 1, y: 119 });
  const { rangeLeft } = beam;

  stepChain(game, 0, 0);
  assert.deepEqual([beam.x, beam.y, beam.rangeLeft], [114, 119, rangeLeft + 40]);
  assert.deepEqual(procs, ['quantum_tunnel']);
  assert.equal(game.droplets.length, 1);

  stepChain(game, 0, 0);
  assert.deepEqual(procs, ['quantum_tunnel', 'edge_homing']);
  assert.equal(game.droplets.length, 0);
  assert.equal(game.state.edgeHomingCount, 1);
  assert.equal(game.grid[1][3].frozen, false);
  assert.equal(game.grid[2][1].frozen, true);
});

for (const [bumper, targetRow] of [['/', 2], ['\\', 4]]) {
  test(`preview and live beam both turn at ${bumper} toward row ${targetRow}`, () => {
    const game = board('tactical');
    game.grid[3][1] = makeDrop(game, 3, 4);
    game.bumpers[3][2] = bumper;
    const target = makeDrop(game, 1, 4);
    game.grid[targetRow][2] = target;
    const [right] = traceTacticalRangePreview(game, 3, 1);
    assert.deepEqual(right, {
      points: [[1.5, 3.5], [2.5, 3.5], [2.5, targetRow + 0.5]],
      endedByRange: false
    });
    assert.equal(target.lv, 1);

    spawnDroplet(game, 3, 1, 1, 0);
    for (let i = 0; i < 40 && game.droplets.length; i++) stepChain(game, 0.02, 0.02);
    assert.equal(target.lv, 2);
    assert.equal(game.droplets.length, 0);
  });
}

test('a diagonal preview distinguishes range exhaustion from spending the last bounce at a corner', () => {
  const game = board('tactical');
  game.grid[0][0] = makeDrop(game, 3, 4, { type: 'cross' });
  game.tacticalRoute = { blessings: { walls: 1 } };
  const [inward, , , outward] = traceTacticalRangePreview(game, 0, 0);
  assert.equal(inward.endedByRange, true);
  assert.equal(outward.endedByRange, false);
  assert.equal(outward.points.length, 3);
  assert.equal(outward.points[1][0], 0.08);
  assert.ok(outward.points[1][1] < 0.08);
  assert.deepEqual(outward.points[2], [0.08, 0.08]);
});

test('previewing last_pulse on a partially initialized board leaves its proc for live beams', () => {
  const game = board('tactical', ['last_pulse']);
  game.grid = [[makeDrop(game, 3, 4)]];
  const procs = [];
  game.hooks.relicProc = id => procs.push(id);
  assert.equal(countRemainingAtoms(game), 1);
  assert.equal(beamRangeCells(game, { forPreview: true }), Infinity);
  assert.deepEqual(procs, []);
  assert.equal(beamRangeCells(game), Infinity);
  assert.deepEqual(procs, ['last_pulse']);
});
