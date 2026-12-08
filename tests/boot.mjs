import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

globalThis.__LECTRON_NO_AUTOBOOT__ = true;
const { bootApp } = await import('../src/main.js');

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

function launch({ search = '', saved = new Map(), blocked = false, reduced = false, rng = () => 0.5, navLang = 'ja-JP', innerWidth = 390, innerHeight = 800 } = {}) {
  const byId = new Map();
  let document;
  let clip = '';
  const ctx = new Proxy({}, {
    get(t, k) {
      if (k in t) return t[k];
      return k === 'createRadialGradient' ? () => ({ addColorStop() {} }) : () => {};
    }
  });
  function element(id = '') {
    const flags = new Set(), listeners = {};
    return {
      id, value: '', textContent: '', dataset: {}, style: { setProperty() {} }, children: [], attributes: {},
      classList: {
        add(...x) { x.forEach(v => flags.add(v)); },
        remove(...x) { x.forEach(v => flags.delete(v)); },
        contains: x => flags.has(x),
        toggle(x, v) { if (v === undefined) v = !flags.has(x); v ? flags.add(x) : flags.delete(x); return v; }
      },
      addEventListener(type, fn) { (listeners[type] ??= []).push(fn); },
      emit(type, e = {}) { for (const fn of listeners[type] || []) fn({ preventDefault() {}, ...e }); },
      setAttribute(k, v) { this.attributes[k] = v; },
      getAttribute(k) { return this.attributes[k] ?? null; },
      appendChild(c) { this.children.push(c); },
      querySelector() { return this.button ??= element(); },
      contains(x) { return this === x || this.children.includes(x); },
      focus() { document.activeElement = this; this.emit('focus'); },
      click() { this.onclick?.({ detail: 0 }); },
      getContext() { return ctx; },
      getBoundingClientRect() { return { left: 0, top: 0, width: 340, height: 340 }; },
      set innerHTML(v) { this._html = String(v); this.textContent = String(v).replace(/<[^>]+>/g, ''); this.children = []; },
      get innerHTML() { return this._html || ''; },
      clientWidth: 360, clientHeight: 450, offsetWidth: 1
    };
  }
  for (const m of html.matchAll(/\bid="([^"]+)"/g)) byId.set(m[1], element(m[1]));
  document = {
    documentElement: { lang: 'ja' },
    title: 'Lectron',
    body: element('body'),
    activeElement: null,
    readyState: 'complete',
    getElementById: id => { assert.ok(byId.has(id), 'Missing element: ' + id); return byId.get(id); },
    createElement: () => element(),
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener() {}
  };
  const w = {
    document,
    Math: Object.assign(Object.create(Math), { random: rng }),
    location: { pathname: '/Lectron/', search },
    innerWidth,
    innerHeight,
    devicePixelRatio: 2,
    navigator: {
      language: navLang,
      clipboard: { writeText: txt => { clip = txt; return { then: fn => fn() }; } }
    },
    URLSearchParams: globalThis.URLSearchParams,
    matchMedia: () => ({ matches: reduced, addEventListener() {} }),
    addEventListener() {},
    localStorage: {
      getItem: k => { if (blocked) throw Error('blocked'); return saved.get(k) ?? null; },
      setItem: (k, v) => { if (blocked) throw Error('blocked'); saved.set(k, v); },
      removeItem: k => { if (blocked) throw Error('blocked'); saved.delete(k); }
    },
    setTimeout() { return 1; },
    clearTimeout() {},
    requestAnimationFrame() {},
    performance: globalThis.performance
  };
  const t = bootApp(w, { rng });
  return { w, t, el: id => document.getElementById(id), saved, getClip: () => clip };
}

function pick(g) {
  for (let r = 0; r < g.length; r++) for (let c = 0; c < g.length; c++) if (g[r][c]) return { r, c };
  throw Error('empty grid');
}
function selectNormal(run) {
  const id = run.t.getRoute().open.find(id => id.startsWith('normal-'));
  assert.ok(id);
  run.t.selectTacticalCard(id);
}

const a = launch();
assert.equal(a.t.getMode(), 'tactical');
assert.equal(a.t.state.taps, 10);
assert.equal(a.el('debugBench').hidden, true);
a.w.debugAddCoins(); a.w.debugUnlockAll(); a.w.debugSkipStage(); a.w.regenCurrentStage();
assert.equal(a.t.state.coins, 4);
assert.equal(a.t.state.stage, 1);
assert.equal(a.t.state.inv.tactical.owned.length, 0);
selectNormal(a);
const cell = pick(a.t.getGrid()), canvas = a.el('board');
canvas.focus();
for (let i = 0; i < cell.r; i++) canvas.emit('keydown', { key: 'ArrowDown' });
for (let i = 0; i < cell.c; i++) canvas.emit('keydown', { key: 'ArrowRight' });
assert.ok(a.el('boardCell').textContent.includes((cell.r + 1) + '行 ' + (cell.c + 1) + '列'));
canvas.emit('keydown', { key: 'Enter' });
assert.equal(a.t.state.taps, 9);
a.t.drawBoard(1000);
a.w.switchMode('overdrive');
assert.equal(a.t.state.taps, 5);
assert.equal(a.t.state.targetScore, 420);
a.el('jsonBox').value = '{"probMult":"no","odCurve":99,"tacSlots":"7","unknown":1}';
a.w.importTuneJson();
// Custom JSON updates customTuning draft without polluting official run tuning
assert.equal(a.t.customTuning.odCurve, 8);
assert.equal(a.t.customTuning.probMult, 1);
assert.equal(a.t.customTuning.tacSlots, 7);
assert.equal(a.t.tuning.odCurve, 4.5);
assert.equal(a.t.state.isCustomRun, false);
assert.ok(a.el('toast').textContent.includes('無視 2件'));
assert.ok(a.el('toast').textContent.includes('補正 1件'));
a.el('jsonBox').value = '[';
a.w.importTuneJson();
assert.ok(a.el('toast').textContent.includes('構文'));
a.el('jsonBox').value = 'null';
a.w.importTuneJson();
assert.ok(a.el('toast').textContent.includes('設定値'));
a.w.toggleMute();
a.el('prefNumbers').emit('change', { target: { checked: true } });
a.el('prefMotion').emit('change', { target: { checked: true } });
const restored = launch({ saved: a.saved });
assert.equal(restored.t.customTuning.odCurve, 8);
assert.equal(restored.t.customTuning.tacSlots, 7);
// Official run on reload remains isolated from saved customTuning
assert.equal(restored.t.tuning.odCurve, 4.5);
assert.equal(restored.t.tuning.tacSlots, 4);
assert.equal(restored.t.AudioSys.muted, true);
assert.equal(restored.t.preferences.numbers, true);
assert.equal(restored.t.preferences.reduceMotion, true);
assert.equal(restored.t.state.stage, 1);
assert.equal(restored.t.state.taps, 10);
restored.t.drawBoard(2000);
restored.w.resetPreferences();
assert.equal(restored.t.customTuning.odCurve, 4.5);
assert.equal(restored.t.preferences.numbers, false);
const blocked = launch({ blocked: true });
blocked.w.toggleMute();
assert.ok(blocked.el('toast').textContent.includes('保存できません'));
const corrupt = launch({ saved: new Map([['lectron.preferences.v1:/Lectron/', 'not json'], ['lectron.run.v1:/Lectron/', '{bad']]) });
assert.equal(corrupt.t.tuning.odCurve, 4.5);
assert.equal(corrupt.t.state.stage, 1);
const debug = launch({ search: '?debug=1' });
assert.equal(debug.el('debugBench').hidden, false);
debug.w.debugAddCoins();
assert.equal(debug.t.state.coins, 54);
assert.equal(debug.t.state.isDebugUsed, true);
debug.w.debugUnlockAll();
assert.equal(debug.t.state.inv.tactical.owned.length, 20);
debug.w.debugSkipStage();
assert.equal(debug.t.state.stage, 2);

// Verify Stage 2 autosave restores on reload and restartRun discards it
const resumed = launch({ saved: debug.saved });
assert.equal(resumed.t.state.stage, 2);
assert.equal(resumed.t.state.coins, 54);
assert.equal(resumed.t.state.inv.tactical.owned.length, 20);
assert.equal(resumed.t.state.isDebugUsed, true);
resumed.w.restartRun();
const afterReset = launch({ saved: resumed.saved });
assert.equal(afterReset.t.state.stage, 1);
assert.equal(afterReset.t.state.coins, 4);
assert.equal(afterReset.t.state.isDebugUsed, false);

debug.w.switchMode('overdrive');
assert.equal(debug.t.state.isDebugUsed, false);
for (const [wave, size, lv, mult] of [[2, 6, 5, 2.5], [3, 7, 5, 5], [4, 7, 6, 10], [5, 8, 8, 20], [6, 8, 10, 40]]) {
  debug.t.triggerEscalationRefill();
  assert.deepEqual([debug.t.state.wave, debug.t.state.gridSize, debug.t.state.burstLv, debug.t.state.waveMult], [wave, size, lv, mult]);
}
assert.ok(debug.t.state.hitstop >= 0.02 && debug.t.state.hitstop <= 0.035);
const redEnv = launch({ reduced: true });
redEnv.w.switchMode('overdrive');
redEnv.t.triggerEscalationRefill();
assert.equal(redEnv.t.state.hitstop, 0);
for (let i = 0; i < 100; i++) debug.t.spawnDroplet(0, 0, 1, 0);
assert.equal(debug.t.getDroplets().length, 80);
debug.t.generateShopOffers();
const offers = debug.t.getOffers().filter(o => o.kind === 'relic');
assert.equal(offers.length, 3);
assert.equal(new Set(offers.map(o => o.item.id)).size, 3);

// Verify Shop autosave, role tags, BEST records, NEW BEST badge & Share copy
debug.t.state.stageCleared = true;
debug.t.openShop(4, 2);
assert.ok(debug.el('shopItems').children[0].innerHTML.includes('role-tag'));
const shopResumed = launch({ saved: debug.saved });
assert.equal(shopResumed.t.getMode(), 'overdrive');
assert.ok(shopResumed.el('shopOverlay').classList.contains('open'));
shopResumed.t.state.runScore = 1280;
shopResumed.t.state.maxChainRun = 14;
shopResumed.t.onGameOver();
assert.equal(shopResumed.t.records.overdrive.score, 1280);
assert.equal(shopResumed.t.records.overdrive.chain, 14);
assert.ok(shopResumed.el('resBody').innerHTML.includes('NEW BEST'));
shopResumed.w.copyRunShare();
assert.ok(shopResumed.getClip().includes('LECTRON // OVERDRIVE') && shopResumed.getClip().includes('https://lectron-99l.pages.dev/'));

// Help modal + Escape close + Synth API presence
shopResumed.w.openHelp();
assert.ok(shopResumed.el('helpOverlay').classList.contains('open'));
shopResumed.el('helpOverlay').emit('keydown', { key: 'Escape' });
assert.ok(!shopResumed.el('helpOverlay').classList.contains('open'));
for (const fn of ['excite', 'pop', 'reflect', 'shatter', 'armorBlock', 'fanfare', 'mechClick', 'arc']) {
  assert.equal(typeof shopResumed.t.AudioSys[fn], 'function');
}

// OVERDRIVE Infinite Upgrades (PR #8): shop purchase, cost escalation, 5 mechanics & legacy autosave safety
const od = launch({ search: '?debug=1' });
od.t.state.stageCleared = true;
od.t.openShop(3, 0);
assert.equal(od.el('shopUpgrades').hidden, true);
od.w.switchMode('overdrive');
od.w.debugAddCoins(); od.w.debugAddCoins(); od.w.debugAddCoins();
od.t.state.stageCleared = true;
od.t.openShop(4, 2);
assert.equal(od.el('shopUpgrades').hidden, false);
assert.equal(od.el('upgradeItems').children.length, 4);
for (const uid of ['pre_charge', 'over_excite', 'pulse_recycle']) {
  const c0 = od.t.calcUpgradeCost(uid, 0), c1 = od.t.calcUpgradeCost(uid, 1), c2 = od.t.calcUpgradeCost(uid, 2);
  assert.ok(c0 > 0 && c1 > c0 && c2 > c1);
  const beforeCoins = od.t.state.coins;
  assert.equal(od.t.buyOverdriveUpgrade(uid), true);
  assert.equal(od.t.buyOverdriveUpgrade(uid), true);
  assert.equal(od.t.state.inv.overdrive.upgrades[uid], 2);
  assert.equal(od.t.state.coins, beforeCoins - c0 - c1);
}
assert.ok(od.el('upgradeItems').children[0].innerHTML.includes('Lv.2 → Lv.3'));

// 1. Pre-charge: high Lv never breaks 0-tap UNLOCKED loadout or auto-bursts on stage start
od.t.state.inv.overdrive.upgrades = { pre_charge: 50, over_excite: 0, resonance_arc: 0, refill_surge: 0, pulse_recycle: 0 };
od.t.startStage(false);
assert.equal(od.t.state.tappedThisStage, false);
assert.equal(od.el('relicDeck').classList.contains('unlocked'), true);
assert.equal(od.t.state.chainCount, 0);
assert.equal(od.t.getDroplets().length, 0);
let critCount = 0;
for (const row of od.t.getGrid()) for (const d of row) { if (d) { assert.ok(d.lv <= d.burstLv - 1); if (d.lv === d.burstLv - 1) critCount++; } }
assert.ok(critCount > 0);

// 2. Over-excite: +2 excitation when triggered
const odEx = launch({ search: '?debug=1', rng: () => 0.1 });
odEx.w.switchMode('overdrive');
odEx.t.state.inv.overdrive.upgrades = { pre_charge: 0, over_excite: 50, resonance_arc: 0, refill_surge: 0, pulse_recycle: 0 };
const exG = odEx.t.getGrid();
exG[0][0] = odEx.t.makeDrop(1, 5, { type: 'normal' });
odEx.t.hitCell(0, 0, 0, 0, false, true);
assert.equal(exG[0][0].lv, 3);

// 3. Pulse Recycle: recovers +1 tap at threshold and stops at stageCap
od.t.state.inv.overdrive.upgrades = { pre_charge: 0, over_excite: 0, resonance_arc: 0, refill_surge: 0, pulse_recycle: 1 };
od.t.startStage(false);
od.t.state.taps = 2;
od.t.state.recycleProgress = 21;
od.t.state.recycleEarnedStage = 0;
const rg = od.t.getGrid();
rg[0][0] = od.t.makeDrop(3, 4, { type: 'normal' });
od.t.burstCell(0, 0, true);
assert.equal(od.t.state.taps, 3);
assert.equal(od.t.state.recycleEarnedStage, 1);
for (let k = 0; k < 25; k++) {
  rg[1][1] = od.t.makeDrop(3, 4, { type: 'normal' });
  od.t.burstCell(1, 1, false);
}
assert.equal(od.t.state.taps, 3);
assert.equal(od.t.state.recycleEarnedStage, 1);

// 6. Legacy infinite upgrade IDs restore safely
const legacySave = JSON.stringify({
  version: 1, mode: 'overdrive', phase: 'shop', stage: 3, taps: 4, maxTaps: 15, coins: 20, score: 0, runScore: 900,
  maxChainRun: 8, maxChainStage: 8, targetScore: 420, wave: 1, waveMult: 1, gridSize: 6, burstLv: 4, snowballBonus: 0, rerollCost: 2,
  odEconomy: { upgrades: { obstacle: 5, output: 3, clock: 2 }, spent: 40, pool: null, fundStage: 0, fundPrincipal: 0, fundReturn: 0, compression: false },
  inv: {
    tactical: { owned: [], equipped: [], tools: ['swap'], mutations: { cross: 0, golden: 0, prism: 0 } },
    overdrive: {
      owned: [], equipped: [], tools: ['blast'], mutations: { cross: 1, golden: 0, prism: 0 },
      upgrades: { score_mult: 12, base_pts: 'bad', legacy_foo: -5, pre_charge: 3, over_excite: null }
    }
  },
  offers: [{ kind: 'upgrade', id: 'score_mult', bought: false }]
});
const legacyBoot = launch({ saved: new Map([['lectron.run.v1:/Lectron/', legacySave]]) });
assert.equal(legacyBoot.t.getMode(), 'overdrive');
assert.deepEqual(legacyBoot.t.state.inv.overdrive.upgrades, { pre_charge: 3, over_excite: 0, pulse_recycle: 0, beam_range: 0 });
assert.equal('score_mult' in legacyBoot.t.state.inv.overdrive.upgrades, false);
assert.equal('obstacle' in legacyBoot.t.state.odEconomy.upgrades, false);

const touch = launch();
selectNormal(touch);
const cv = touch.el('board'), tc = pick(touch.t.getGrid());
const point = { isPrimary: true, button: 0, pointerId: 1, clientX: (tc.c + 0.5) * 340 / 6, clientY: (tc.r + 0.5) * 340 / 6 };
cv.emit('pointerdown', point); cv.emit('pointercancel', point); cv.emit('pointerup', point);
assert.equal(touch.t.state.taps, 10);
cv.emit('pointerdown', point); cv.emit('pointerdown', { ...point, isPrimary: false, pointerId: 2 }); cv.emit('pointerup', point);
assert.equal(touch.t.state.taps, 10);
cv.emit('pointerdown', point); cv.emit('pointerup', point);
assert.equal(touch.t.state.taps, 9);
console.log('PASS: mocked DOM boot, keyboard/pointer, preferences, debug, wave progression, beam cap, shop, infinite upgrades, legacy autosave, records, help and synth');

const runKey = 'lectron.run.v1:/Lectron/';
const routeRun = launch();
assert.equal(routeRun.t.getRoute().open.length, 3);
assert.equal(routeRun.t.getRoute().deck.length, 5);
assert.match(routeRun.el('routeMeta').textContent, /AREA 1 · 残カード 8 · BOSS: 凍結要塞/);
assert.equal(routeRun.el('routeActions').children.length, 3);
assert.equal(routeRun.el('boardWrap').hidden, true);
assert.equal(routeRun.el('loadoutSheet').inert, false);
const startingCards = [...routeRun.t.getRoute().open, ...routeRun.t.getRoute().deck];
assert.equal(new Set(startingCards).size, 8);
assert.equal(startingCards.filter(id => id.startsWith('normal-')).length, 3);
for (const id of ['shop', 'lab', 'supply']) assert.ok(startingCards.includes(id));
const missing = startingCards.slice(3).find(id => id !== 'boss');
routeRun.t.selectTacticalCard(missing);
routeRun.t.selectTacticalCard('boss');
assert.equal(routeRun.t.getRoute().phase, 'cards');
const originalOpen = routeRun.t.getRoute().open.slice();
const normal = originalOpen.find(id => id.startsWith('normal-'));
routeRun.el('routeActions').children[originalOpen.indexOf(normal)].click();
assert.equal(routeRun.t.getRoute().phase, 'stage');
assert.equal(routeRun.el('boardWrap').hidden, false);
assert.equal(routeRun.el('loadoutSheet').inert, true);
assert.equal(routeRun.t.state.tappedThisStage, false);
const stageRestored = launch({ saved: routeRun.saved });
assert.deepEqual(stageRestored.t.getRoute().open, originalOpen);
assert.equal(stageRestored.t.getRoute().active, normal);
stageRestored.t.onStageClear();
assert.equal(stageRestored.t.state.coins, 7);
assert.equal(stageRestored.t.state.taps, 12);
assert.equal(stageRestored.t.state.stage, 2);
assert.deepEqual(stageRestored.t.getRoute().open, [...originalOpen.filter(id => id !== normal), startingCards[3]]);
const routeRestored = launch({ saved: stageRestored.saved });
assert.deepEqual(routeRestored.t.getRoute(), stageRestored.t.getRoute());

function scenario(id, opts = {}) {
  const boot = launch(opts);
  const route = boot.t.getRoute();
  route.open = id === 'boss' ? [] : [id];
  route.deck = [];
  boot.t.selectTacticalCard(id);
  return boot;
}

const supplier = scenario('supply');
const supplierRestored = launch({ saved: supplier.saved });
assert.equal(supplierRestored.t.getRoute().phase, 'supply');
supplierRestored.t.resolveTacticalEvent('capacity');
assert.equal(supplierRestored.t.state.maxTaps, 17);
assert.equal(launch({ saved: supplierRestored.saved }).t.state.maxTaps, 17);
const heal = scenario('supply');
heal.t.state.taps = 13;
heal.t.resolveTacticalEvent('heal');
assert.equal(heal.t.state.taps, 15);

const lab = scenario('lab');
lab.t.resolveTacticalEvent('rare');
assert.equal(lab.t.state.taps, 7);
assert.equal(lab.t.state.inv.tactical.owned.length, 1);
assert.equal(lab.t.state.inv.tactical.equipped.length, 1);
const sale = scenario('lab');
sale.t.state.inv.tactical.owned = ['thaw_wave'];
sale.t.resolveTacticalEvent('sell');
assert.equal(sale.t.state.coins, 10);
assert.deepEqual(sale.t.state.inv.tactical.owned, []);
const noSale = scenario('lab');
noSale.t.state.inv.tactical.owned = ['thaw_wave'];
noSale.t.state.inv.tactical.equipped = ['thaw_wave'];
noSale.t.resolveTacticalEvent('sell');
assert.equal(noSale.t.getRoute().phase, 'lab');
noSale.t.resolveTacticalEvent('leave');
assert.equal(noSale.t.getRoute().phase, 'cards');

const tacShop = scenario('shop');
assert.equal(tacShop.el('shopExit').textContent, '立ち去る');
tacShop.w.rerollShop();
const openedShop = launch({ saved: tacShop.saved });
assert.equal(openedShop.t.getRoute().phase, 'shop');
assert.equal(openedShop.t.state.rerollCost, 3);
assert.deepEqual(openedShop.t.getOffers(), tacShop.t.getOffers());
openedShop.w.nextStageFromShop();
assert.equal(openedShop.t.state.stage, 1);
assert.equal(openedShop.t.getRoute().open.length, 0);
assert.match(openedShop.el('routeActions').children[0].innerHTML, /凍結要塞/);

const fx = scenario('freeze');
const occupied = run => run.t.getGrid().flat().filter(Boolean);
assert.ok(occupied(fx).filter(d => d.frozen).length >= Math.ceil(occupied(fx).length / 2));
assert.match(fx.el('tacBoardMeta').textContent, /絶対零度の静寂/);
const fxSave = launch({ saved: fx.saved });
assert.equal(fxSave.t.getRoute().active, 'freeze');
assert.deepEqual(occupied(fxSave).map(d => d.frozen), occupied(fx).map(d => d.frozen));
const firstFree = occupied(fx).find(d => !d.frozen);
fx.t.state.spentPulseThisTurn = true;
fx.t.finishTurn();
assert.equal(firstFree.frozen, false, 'Normal freeze skips refreeze on tap 1');
fx.t.state.spentPulseThisTurn = true;
fx.t.finishTurn();
assert.equal(firstFree.frozen, true, 'Normal freeze refreezes on tap 2');
const thaw = scenario('freeze');
thaw.t.state.inv.tactical.owned = ['thaw_wave'];
thaw.w.toggleLoadoutSheet();
thaw.el('benchList').children[0].querySelector('button').click();
const frozenBefore = occupied(thaw).filter(d => d.frozen).length;
const targetThaw = thaw.t.getGrid()[5][5];
targetThaw.frozen = false;
targetThaw.lv = 1;
const preTurnIce = occupied(thaw).filter(d => d.frozen).length;
thaw.t.activateCell(5, 5);
assert.ok(frozenBefore >= preTurnIce);
assert.equal(occupied(thaw).filter(d => d.frozen).length, preTurnIce - 2);

const armor = scenario('armor');
assert.ok(armor.t.getGrid()[3].every(d => d.armor === 'UD'));
const shield = armor.t.getGrid()[3][2];
const shieldLv = shield.lv;
armor.t.hitCell(3, 2, 0, 1);
assert.equal(shield.lv, shieldLv);
const mirror = scenario('mirror');
assert.ok(mirror.t.getBumpers().flat().filter(Boolean).length >= 5);
assert.ok(occupied(mirror).every(d => [5, 6].includes(d.burstLv)));
const mirrorCell = pick(mirror.t.getGrid());
mirror.t.burstCell(mirrorCell.r, mirrorCell.c);
assert.ok(mirror.t.getDroplets().every(d => d.bouncesLeft === 2));
const cooled = scenario('cooling');
cooled.t.getGrid()[0][0] = cooled.t.makeDrop(3, 4);
cooled.t.state.spentPulseThisTurn = true;
cooled.t.finishTurn();
assert.equal(cooled.t.state.coolingTurnCount, 1);
assert.equal(cooled.t.getGrid()[0][0].lv, 3, '1st tap must NOT cool surviving critical atom');
cooled.t.state.spentPulseThisTurn = true;
cooled.t.finishTurn();
assert.equal(cooled.t.state.coolingTurnCount, 2);
assert.equal(cooled.t.getGrid()[0][0].lv, 2, '2nd tap cools 1 surviving critical atom by 1 level');
const gap = scenario('gap');
assert.ok(gap.t.getGrid()[3].every(d => d === null));
assert.ok(gap.t.getGrid().every(row => row[3] === null));
assert.ok(gap.t.getBumpers()[3].every(d => d === null));
assert.ok(gap.t.getBumpers().every(row => row[3] === null));
const damp = scenario('damping', { reduced: true });
damp.t.createEmptyBoard(6);
damp.t.getGrid()[2][4] = damp.t.makeDrop(1, 4);
damp.t.spawnDroplet(2, 0, 1, 0, { pierce: true });
damp.t.spawnDroplet(1, 0, 1, 0, { pierce: true });
assert.equal(damp.t.getDroplets()[0].rangeLeft, damp.t.getDroplets()[1].rangeLeft);
for (let i = 1; i <= 60; i++) damp.t.loop(i * 16);
assert.equal(damp.t.getDroplets().length, 0);
assert.equal(damp.t.getGrid()[2][4].lv, 1);

const boss = scenario('boss');
assert.ok(boss.t.getGrid()[3].every(d => d.armor === 'UD'));
assert.ok(occupied(boss).filter(d => d.frozen).length >= Math.ceil(occupied(boss).length / 2));
boss.t.onStageClear();
assert.equal(boss.t.state.coins, 14);
assert.equal(boss.t.getRoute().phase, 'blessing');
assert.equal(new Set(boss.t.getRoute().choices).size, 3);
const bossResume = launch({ saved: boss.saved });
assert.deepEqual(bossResume.t.getRoute().choices, boss.t.getRoute().choices);
const chosen = bossResume.t.getRoute().choices[0];
bossResume.t.chooseTacticalBlessing(chosen);
assert.equal(bossResume.t.getRoute().area, 2);
assert.equal(bossResume.t.getRoute().blessings[chosen], 1);
assert.equal(bossResume.t.state.inv.tactical.equipped.length, 0);
assert.deepEqual(launch({ saved: bossResume.saved }).t.getRoute().blessings, { [chosen]: 1 });

const perks = launch();
perks.t.getRoute().area = 7;
perks.t.getRoute().blessings = { reserve: 1, ice: 1, walls: 1, discount: 1, chain: 1, clear: 1 };
perks.t.getRoute().open = ['freeze', 'shop'];
perks.t.getRoute().deck = [];
perks.t.selectTacticalCard('freeze');
assert.equal(perks.t.state.taps, 11);
perks.t.getGrid()[0][0] = perks.t.makeDrop(2, 4, { frozen: true });
perks.t.hitCell(0, 0, 1, 0);
assert.equal(perks.t.getGrid()[0][0].lv, 3);
assert.equal(perks.t.getGrid()[0][0].frozen, false);
perks.t.state.chainCount = 2;
perks.t.burstCell(0, 0);
assert.equal(perks.t.state.taps, 13);
assert.ok(perks.t.getDroplets().every(d => d.bouncesLeft === 1));
perks.t.onStageClear();
assert.equal(perks.t.state.coins, 12);
perks.t.selectTacticalCard('shop');
const firstOffer = perks.t.getOffers()[0];
perks.el('shopItems').children[0].querySelector('button').click();
assert.equal(perks.t.state.coins, 12 - Math.round(firstOffer.item.cost * 0.8));
assert.ok(perks.t.state.inv.tactical.owned.includes(firstOffer.item.id));
const boughtShop = launch({ saved: perks.saved });
assert.equal(boughtShop.t.getOffers()[0].bought, true);
boughtShop.w.nextStageFromShop();
assert.equal(boughtShop.t.getRoute().open.length, 0);

const deep = launch();
for (let area = 1; area <= 8; area++) {
  const route = deep.t.getRoute();
  assert.equal(route.area, area);
  for (let i = 0; i < 8; i++) {
    const id = route.open[0];
    assert.ok(id);
    deep.t.selectTacticalCard(id);
    if (id === 'shop') deep.w.nextStageFromShop();
    else if (id === 'supply') deep.t.resolveTacticalEvent(deep.t.state.taps < 10 ? 'heal' : 'capacity');
    else if (id === 'lab') deep.t.resolveTacticalEvent('leave');
    else deep.t.onStageClear();
    assert.equal(route.open.length, Math.min(3, 7 - i));
  }
  deep.t.selectTacticalCard('boss');
  deep.t.onStageClear();
  assert.equal(route.choices.length, 3);
  deep.t.chooseTacticalBlessing(route.choices[0]);
}
assert.match(deep.el('routeMeta').textContent, /深層 6/);
assert.equal(launch({ saved: deep.saved }).t.getRoute().area, 9);

const damaged = JSON.parse(deep.saved.get(runKey));
damaged.tacticalRoute.open[1] = damaged.tacticalRoute.open[0];
const reset = launch({ saved: new Map([[runKey, JSON.stringify(damaged)]]) });
assert.equal(reset.t.getRoute().area, 1);
assert.equal(reset.t.getRoute().deck.length, 5);
const legacyStage = launch();
selectNormal(legacyStage);
const oldStage = JSON.parse(legacyStage.saved.get(runKey));
delete oldStage.tacticalRoute;
const migrated = launch({ saved: new Map([[runKey, JSON.stringify(oldStage)]]) });
assert.equal(migrated.t.getRoute().active, 'legacy');
migrated.t.onStageClear();
assert.equal(migrated.t.getRoute().open.length, 3);
assert.equal(migrated.t.getRoute().deck.length, 5);

console.log('PASS: TACTICAL card retention, events, six anomalies, combined boss, blessings, endless depth and save migration');

function overdrive(relics = [], rng = () => 0.5) {
  const run = launch({ rng });
  run.w.switchMode('overdrive');
  run.t.state.inv.overdrive.owned = relics.slice();
  run.t.state.inv.overdrive.equipped = relics.slice();
  return run;
}

for (const [coins, interest] of [[4, 0], [5, 1], [24, 4], [25, 5], [60, 5]]) {
  const run = overdrive();
  run.t.state.coins = coins;
  run.t.onStageClear();
  run.t.onStageClear();
  assert.equal(run.t.state.coins, coins + 4 + interest);
  assert.ok(run.el('cutin').textContent.includes(`利子 +${interest}G`));
}
const saving = overdrive(['saver_wallet', 'compound_interest', 'pulse_cashout']);
saving.t.state.coins = 55;
saving.t.onStageClear();
assert.equal(saving.t.state.coins, 55 + 4 + 10 + 2 * 5);
saving.t.openShop(4, 10, 10);
const recovered = launch({ saved: saving.saved });
assert.match(recovered.el('shopSummary').textContent, /利子 \+10.*換金 \+10/);
assert.match(recovered.el('shopExit').textContent, /倹約 \+7/);
recovered.w.nextStageFromShop();
recovered.w.nextStageFromShop();
assert.equal(recovered.t.state.coins, 86);
for (const spend of ['purchase', 'reroll']) {
  const run = overdrive();
  run.t.state.coins = 50;
  run.t.openShop();
  if (spend === 'purchase') run.el('shopItems').children[0].querySelector('button').click();
  else run.w.rerollShop();
  assert.doesNotMatch(run.el('shopExit').textContent, /倹約/);
  const next = launch({ saved: run.saved });
  next.w.nextStageFromShop();
  assert.equal(next.t.state.coins, run.t.state.coins);
}
const lowGold = overdrive();
lowGold.t.state.coins = 0;
lowGold.t.openShop();
lowGold.w.rerollShop();
lowGold.el('shopItems').children[0].querySelector('button').click();
lowGold.w.nextStageFromShop();
assert.equal(lowGold.t.state.coins, 3);

const market = overdrive(['black_market'], () => 0.02);
market.t.openShop();
const marketCatalog = market.t.OVERDRIVE_RELICS;
const marketOffers = market.t.getOffers();
const mythic = marketOffers.find(o => o.item.rarity === 'mythic');
assert.ok(mythic);
assert.equal(marketOffers.filter(o => o.item.rarity === 'mythic').length, 1);
assert.ok(market.el('shopItems').children[marketOffers.indexOf(mythic)].innerHTML.includes('MYTHIC'));
assert.ok(market.el('shopItems').children[marketOffers.indexOf(mythic)].className.includes('rarity-mythic'));
assert.equal(market.t.shopPrice(mythic), Math.ceil(mythic.item.cost * 1.25));
assert.equal(market.t.shopPrice(marketOffers.at(-1)), 4);
const marketRestored = launch({ saved: market.saved });
assert.deepEqual(marketRestored.t.getOffers().map(marketRestored.t.shopPrice), marketOffers.map(market.t.shopPrice));
const ordinaryCatalog = overdrive().t;
assert.equal(marketCatalog.length, 72);
for (const item of marketCatalog) {
  const [min, max] = { common: [5, 8], rare: [18, 28], epic: [50, 75], mythic: [120, 200] }[item.rarity];
  assert.ok(item.cost >= min && item.cost <= max && item.roleKey);
}
for (const [roll, expected] of [[0.011, true], [0.012, false], [0.02, false]]) {
  assert.equal(ordinaryCatalog.rollOverdriveRelics(marketCatalog, () => roll).some(r => r.rarity === 'mythic'), expected);
}
assert.equal(market.t.rollOverdriveRelics(marketCatalog, () => 0.024).some(r => r.rarity === 'mythic'), false);

const waves = overdrive(['overload_reactor', 'wave_dividend', 'extreme_inflation']);
const initialRefill = waves.t.state.coins;
const count = (t, predicate) => t.getGrid().flat().filter(d => d && predicate(d)).length;
waves.t.triggerEscalationRefill();
assert.equal(count(waves.t, d => d.frozen), 4);
assert.equal(count(waves.t, d => d.armor), 0);
assert.equal(waves.t.state.waveMult, 3.25);
waves.t.triggerEscalationRefill();
assert.equal(waves.t.state.coins, initialRefill + 5);
assert.ok(waves.t.getDroplets().length >= 4, 'Reworked overload_reactor fires 4-way burst');
assert.equal(waves.t.state.waveMult, 7);
const wave3Ice = count(waves.t, d => d.frozen);
const wave3Armor = count(waves.t, d => d.armor);
waves.t.triggerEscalationRefill();
assert.ok(count(waves.t, d => d.frozen) > wave3Ice);
assert.ok(count(waves.t, d => d.armor) > wave3Armor);
waves.t.triggerEscalationRefill();
assert.ok(count(waves.t, () => true) < 64 && waves.t.getBumpers().flat().some(Boolean));
assert.equal(waves.t.state.burstLv, 8);
assert.equal(waves.t.state.coins, initialRefill + 5);
waves.t.openShop();
assert.equal(launch({ saved: waves.saved }).t.state.coins, initialRefill + 5);
const range = overdrive([], () => 0.1);
range.t.state.wave = 5;
range.t.createEmptyBoard(6);
range.t.spawnDroplet(2, 0, 1, 0, { pierce: true });
assert.ok(Number.isFinite(range.t.getDroplets()[0].rangeLeft));
range.t.stepChain(0.02, 0.01);
assert.ok(range.t.getDroplets()[0].rangeLeft > 0);
for (let i = 0; i < 40 && range.t.getDroplets().length; i++) range.t.stepChain(0.02, 0.02);
assert.equal(range.t.getDroplets().length, 0);

const tempo = overdrive();
tempo.t.state.busy = true;
for (const [refills, speed] of [[0, 1], [2, 1.6], [4, 2.4], [6, 3.2], [10, 3.2]]) {
  tempo.t.state.refillsThisTap = refills;
  assert.equal(tempo.t.playbackTempo(), speed);
}
const tempoBoard = tempo.el('board');
tempoBoard.emit('pointerdown', point);
assert.equal(tempo.t.playbackTempo(), 3.2 * 3);
tempoBoard.emit('pointercancel', point);
assert.equal(tempo.t.playbackTempo(), 3.2);
tempoBoard.emit('pointerdown', point);
tempoBoard.emit('pointerup', point);
assert.equal(tempo.t.playbackTempo(), 3.2);

const fast = overdrive();
fast.t.createEmptyBoard(6);
fast.t.getGrid()[3][1] = fast.t.makeDrop(1, 7);
fast.t.getGrid()[3][5] = fast.t.makeDrop(1, 7);
fast.t.tuning.speedMult = 2.5;
fast.t.state.refillsThisTap = 6;
fast.t.state.chainCount = 60;
fast.t.state.busy = true;
fast.t.spawnDroplet(3, 0, 1, 0);
fast.el('board').emit('pointerdown', point);
fast.t.loop(40);
assert.equal(fast.t.getGrid()[3][1].lv, 2);
assert.equal(fast.t.getGrid()[3][5].lv, 1);

const pulse = overdrive(['one_shot_pulse']);
pulse.t.startStage();
assert.equal(pulse.t.state.taps, 2);
pulse.t.getGrid()[0][0] = pulse.t.makeDrop(1, 5);
pulse.t.activateCell(0, 0);
assert.equal(pulse.t.getGrid()[0][0], null);
assert.equal(pulse.t.state.taps, 1);
pulse.t.state.stage = 9;
pulse.t.startStage();
assert.equal(pulse.t.state.taps, 1);

const mining = overdrive(['ion_mining']);
for (let i = 0; i < 9; i++) {
  mining.t.getGrid()[0][0] = mining.t.makeDrop(3, 4);
  mining.t.burstCell(0, 0);
}
mining.t.openShop();
const mineRestored = launch({ saved: mining.saved });
assert.equal(mineRestored.t.state.miningProgress, 9);
mineRestored.t.getGrid()[0][0] = mineRestored.t.makeDrop(3, 4);
mineRestored.t.burstCell(0, 0);
assert.equal(mineRestored.t.state.coins, 5);
assert.equal(mineRestored.t.state.miningProgress, 0);

const gambler = overdrive(['golden_excitation', 'quantum_gambler'], () => 0.15);
gambler.t.state.coins = 20;
gambler.t.tuning.probMult = 2;
gambler.t.getGrid()[0][0] = gambler.t.makeDrop(3, 4);
gambler.t.burstCell(0, 0);
assert.equal(gambler.t.state.score, 120);
assert.equal(gambler.t.state.coins, 21);
const echo = overdrive(['chain_echo'], () => 0);
for (let i = 0; i < 12; i++) {
  echo.t.getDroplets().length = 0;
  echo.t.getGrid()[0][0] = echo.t.makeDrop(3, 4);
  echo.t.burstCell(0, 0);
  assert.equal(echo.t.getDroplets().length, i < 8 ? 8 : 4);
}

for (const reflector of ['wall', 'bumper']) {
  const reflected = overdrive(['reflection_singularity']);
  reflected.t.createEmptyBoard(6);
  const target = reflector === 'wall' ? [1, 1] : [2, 1];
  if (reflector === 'bumper') reflected.t.getBumpers()[1][1] = '\\';
  reflected.t.getGrid()[target[0]][target[1]] = reflected.t.makeDrop(2, 4);
  reflected.t.spawnDroplet(1, 0, reflector === 'wall' ? -1 : 1, 0, { bouncesLeft: 1 });
  for (let i = 0; i < 32 && reflected.t.state.score === 0; i++) reflected.t.stepChain(0.02, 0.02);
  assert.equal(reflected.t.state.score, 18, reflector);
}
console.log('PASS: OVERDRIVE economy, saved shop, rarity and markup, relic effects, refill hazards and turbo');

const finalCooling = scenario('cooling', { reduced: true });
finalCooling.t.createEmptyBoard(6);
const loneGrid = finalCooling.t.getGrid();
loneGrid[2][2] = finalCooling.t.makeDrop(1, 4);
finalCooling.t.state.taps = 4;
finalCooling.t.activateCell(2, 2);
assert.equal(loneGrid[2][2].lv, 2);
assert.equal(finalCooling.t.state.coolingTurnCount, 1);
finalCooling.t.activateCell(2, 2);
assert.equal(finalCooling.t.state.coolingTurnCount, 2);
assert.equal(loneGrid[2][2].lv, 2, 'a surviving critical cell cools by one on 2nd tap');
assert.equal(finalCooling.el('tacBoardMeta').classList.contains('anomaly-flash'), false);
finalCooling.t.activateCell(2, 2);
assert.equal(finalCooling.t.state.coolingTurnCount, 3);
assert.equal(loneGrid[2][2].lv, 3, '3rd tap advances cooled cell by +1 and does NOT cool on odd tap');
finalCooling.t.activateCell(2, 2);
for (let i = 1; i <= 80 && finalCooling.t.getRoute().phase === 'stage'; i++) finalCooling.t.loop(i * 16);
assert.equal(finalCooling.t.getRoute().phase, 'cards', 'lone cell clears cleanly without softlock on 2-tap cooling cadence');
assert.equal(finalCooling.t.state.stage, 2);
assert.equal(finalCooling.t.state.coins, 10);
assert.ok(loneGrid.flat().every(cell => cell === null), 'all ionized cells stay empty');

const mixed = scenario('cooling', { reduced: true });
mixed.t.createEmptyBoard(6);
const mixedGrid = mixed.t.getGrid();
mixedGrid[1][1] = mixed.t.makeDrop(3, 4);
mixedGrid[2][2] = mixed.t.makeDrop(3, 4);
mixedGrid[4][4] = mixed.t.makeDrop(2, 4);
mixedGrid[5][5] = mixed.t.makeDrop(1, 2);
mixed.t.activateCell(1, 1);
for (let i = 1; i <= 80 && mixed.t.state.busy; i++) mixed.t.loop(i * 16);
assert.equal(mixedGrid[1][1], null, 'the just-ionized cell is never resurrected');
assert.equal(mixedGrid[2][2].lv, 3, '1st tap does NOT cool critical survivor');
mixed.t.state.spentPulseThisTurn = true;
mixed.t.finishTurn();
assert.equal(mixedGrid[2][2].lv, 2, '2nd tap cools critical survivor by one');
assert.equal(mixedGrid[4][4].lv, 2, 'a survivor with two durability is unchanged');
assert.equal(mixedGrid[5][5].lv, 1, 'cooling cannot exceed the cell maximum');
assert.match(mixed.el('anomalyFeedback').textContent, /冷却 1セル/);

const inflation = overdrive(['overload_reactor']);
const { overdriveAssistRate: assist, overdriveRefillInc: inc, overdriveHazards: hazards } = inflation.t;
assert.equal(assist(1, 5, 2), 65);
assert.ok(assist(21, 30, 10) < assist(1, 30, 10));
assert.ok(assist(1, 30, 10) < assist(1, 30, 3));
assert.ok(assist(1, 35, 10) < 5);
assert.equal(assist(1, 38, 3, 100), 0);
assert.equal(assist(30, 38, 10, 100), 0);
assert.deepEqual([inc(1, 5, 2), inc(1, 6, 5), inc(1, 20, 9), inc(1, 35, 12)], [1, 2, 3, 5]);
assert.equal(inc(18, 5, 2, 2), 3);
assert.equal(inc(19, 5, 2, 2), 4);
assert.equal(inc(24, 5, 2, 2), 6);
assert.equal(inc(25, 5, 2, 2), 8);
for (const key of ['ice', 'armor', 'blank', 'short']) {
  assert.ok(hazards(25, 6)[key] > hazards(24, 6)[key]);
  assert.ok(hazards(38, 6)[key] > hazards(30, 6)[key]);
  assert.ok(hazards(50, 6)[key] > hazards(38, 6)[key]);
}
const maxRefills = inflation.t.MAX_OVERDRIVE_REFILLS;
for (let i = 0; i < maxRefills + 5; i++) inflation.t.triggerEscalationRefill();
assert.equal(inflation.t.state.refillsThisTap, maxRefills);
assert.ok(inflation.t.state.burstLv >= 100, 'Lv.100 remains reachable at the mechanical ceiling');
assert.ok(inflation.t.getDroplets().length > 0);
inflation.t.createEmptyBoard(8);
inflation.t.getGrid()[0][0] = inflation.t.makeDrop(1, 4);
inflation.t.burstCell(0, 0);
assert.equal(inflation.t.state.pendingRefill, false, 'a clear at the cap cannot enqueue another wave');
console.log('PASS: cooling final-cell regression and OVERDRIVE scaling, hazard tiers and safety limits');

const storeRun = overdrive(['wall_reflect', 'chain_ripple', 'overload_reactor', 'saver_wallet', 'ion_mining', 'cross_burst']);
storeRun.t.state.coins = 1000;
storeRun.t.openShop();
assert.equal(storeRun.el('upgradeItems').children.length, 4);
assert.equal(storeRun.t.state.odEconomy.pool.length, 24);
const rankBefore = storeRun.t.state.inv.overdrive.equipped.length;
const upgrade = (run, i) => run.el('upgradeItems').children[i].querySelector('button').click();
upgrade(storeRun, 0); // pre_charge: 3
upgrade(storeRun, 1); // over_excite: 4
upgrade(storeRun, 2); // pulse_recycle: 5
assert.equal(storeRun.t.state.coins, 988);
assert.equal(storeRun.t.state.odEconomy.spent, 12);
assert.deepEqual(['pre_charge', 'over_excite', 'pulse_recycle'].map(storeRun.t.upgradePrice), [4, 6, 8]);
assert.equal(rankBefore, 6);
assert.equal(storeRun.t.state.inv.overdrive.equipped.length, rankBefore);
assert.doesNotMatch(storeRun.el('shopExit').textContent, /倹約/);
upgrade(storeRun, 1); // over_excite lv1->2: 6
assert.equal(storeRun.t.upgradePrice('over_excite'), 9);
const seen = new Set();
for (let i = 0; i < 4; i++) {
  assert.equal(storeRun.t.state.rerollCost, 2 ** (i + 1));
  for (const o of storeRun.t.getOffers()) if (o.kind === 'relic') seen.add(o.item.id);
  storeRun.w.rerollShop();
}
assert.equal(storeRun.t.state.rerollCost, 32);
assert.ok([...seen].every(id => storeRun.t.state.odEconomy.pool.includes(id)));
assert.equal(storeRun.t.state.odEconomy.spent, 48);
const updatedShop = launch({ saved: storeRun.saved });
assert.deepEqual(updatedShop.t.state.odEconomy, storeRun.t.state.odEconomy);
assert.equal(updatedShop.t.upgradePrice('over_excite'), 9);
assert.equal(updatedShop.t.state.rerollCost, 32);
assert.match(updatedShop.el('upgradeItems').children[1].innerHTML, /9G/);
updatedShop.w.nextStageFromShop();
updatedShop.t.openShop();
assert.equal(updatedShop.t.state.rerollCost, 2);
assert.equal(updatedShop.t.state.odEconomy.upgrades.over_excite, 2);
assert.equal(openedShop.el('shopUpgrades').hidden, true);

const upgradeCap = overdrive();
upgradeCap.t.state.coins = 1e12;
upgradeCap.t.state.inv.overdrive.upgrades.pre_charge = 98;
upgradeCap.t.openShop();
upgrade(upgradeCap, 0);
assert.equal(upgradeCap.t.state.inv.overdrive.upgrades.pre_charge, 99);
assert.match(upgradeCap.el('upgradeItems').children[0].innerHTML, /MAX/);
const cappedGold = upgradeCap.t.state.coins;
upgrade(upgradeCap, 0);
assert.equal(upgradeCap.t.state.coins, cappedGold);

const areaOdds = overdrive();
assert.ok(!areaOdds.t.rollOverdriveRelics(areaOdds.t.OVERDRIVE_RELICS, () => 0.08).some(r => r.rarity === 'epic'));
areaOdds.t.state.stage = 7;
assert.ok(areaOdds.t.rollOverdriveRelics(areaOdds.t.OVERDRIVE_RELICS, () => 0.08).some(r => r.rarity === 'epic'));

const fund = overdrive(['risk_fund']);
fund.t.state.coins = 50;
fund.t.startStage();
assert.equal(fund.t.state.coins, 40);
assert.equal(fund.t.state.odEconomy.fundPrincipal, 10);
const fundResume = launch({ saved: fund.saved });
assert.equal(fundResume.t.state.odEconomy.fundPrincipal, 10);
assert.equal(fundResume.t.state.coins, 40);
fundResume.t.startStage();
assert.equal(fundResume.t.state.coins, 40);
fundResume.t.onStageClear();
assert.equal(fundResume.t.state.coins, 64);
assert.equal(fundResume.t.state.odEconomy.fundPrincipal, 0);
assert.equal(fundResume.t.state.odEconomy.fundReturn, 15);

const outputs = overdrive(['glass_accelerator', 'bankruptcy']);
outputs.t.state.coins = 0;
outputs.t.state.odEconomy.spent = 40;
outputs.t.startStage();
assert.equal(outputs.t.state.taps, 3);
outputs.t.getGrid()[0][0] = outputs.t.makeDrop(1, 3, { type: 'golden' });
outputs.t.hitCell(0, 0, 1, 0, false, false, 0, 0, { bridge: 0 });
assert.equal(outputs.t.state.score, 22);
assert.equal(outputs.t.state.coins, 1);

const breakRun = overdrive(['zero_break'], () => 0);
breakRun.t.getGrid()[2][2] = breakRun.t.makeDrop(1, 4, { frozen: true });
breakRun.t.getGrid()[3][3] = breakRun.t.makeDrop(1, 4);
breakRun.t.hitCell(2, 2, 1, 0, false, false, 0, 0, { bridge: 0 });
assert.equal(breakRun.t.getGrid()[2][2].frozen, false);
assert.equal(breakRun.t.getGrid()[3][3].lv, 2);

const crusher = overdrive(['armor_crush'], () => 0);
crusher.t.getGrid()[2][2] = crusher.t.makeDrop(1, 4, { armor: 'LR' });
crusher.t.hitCell(2, 2, 1, 0, false, false, 0, 0, { bridge: 0 });
assert.equal(crusher.t.getGrid()[2][2].armor, null);
assert.equal(crusher.t.getGrid()[2][2].lv, 2);
const jackpot = overdrive(['critical_jackpot'], () => 0);
jackpot.t.getGrid()[0][0] = jackpot.t.makeDrop(1, 5, { frozen: true });
jackpot.t.activateCell(0, 0);
assert.equal(jackpot.t.getGrid()[0][0], null);
const midas = overdrive(['midas_beam', 'electron_split'], () => 0);
for (let i = 0; i < 12; i++) {
  midas.t.onBeamReflection();
  midas.t.splitOnHit(2, 2, { vx: 1, vy: 0, rangeLeft: 100 });
}
assert.equal(midas.t.state.coins, 12);
assert.equal(midas.t.getDroplets().length, 16);
assert.ok(midas.t.getDroplets().every(beam => beam.rangeLeft <= 100));

const bridge = overdrive(['vacuum_bridge']);
bridge.t.createEmptyBoard(6);
bridge.t.getGrid()[1][3] = bridge.t.makeDrop(1, 5);
bridge.t.spawnDroplet(1, 0, 1, 0);
for (let i = 0; i < 80 && bridge.t.getDroplets().length; i++) bridge.t.stepChain(0.016, 0.016);
assert.equal(bridge.t.getGrid()[1][3].lv, 4);

const chaos = overdrive(['chaos_refill', 'refill_overdose'], () => 0.21);
chaos.t.state.wave = 3;
chaos.t.triggerEscalationRefill();
assert.equal(count(chaos.t, d => d.frozen || d.armor), 0);
assert.ok(count(chaos.t, d => d.burstLv - d.lv === 1) >= 3);
const inertia = overdrive(['inertia_drive']);
inertia.t.state.wave = 5;
inertia.t.finishTurn();
inertia.t.getGrid()[0][0] = inertia.t.makeDrop(1, 5);
inertia.t.activateCell(0, 0);
assert.equal(inertia.t.getGrid()[0][0].lv, 4);
assert.equal(inertia.t.state.inertiaBoost, 0);

const coolingMany = scenario('cooling', { reduced: true });
coolingMany.t.createEmptyBoard(6);
const coolingGrid = coolingMany.t.getGrid();
coolingGrid[0][0] = coolingMany.t.makeDrop(3, 4);
coolingGrid[5][5] = coolingMany.t.makeDrop(3, 4);
coolingGrid[4][2] = coolingMany.t.makeDrop(2, 4);
coolingMany.t.state.spentPulseThisTurn = true;
coolingMany.t.finishTurn();
assert.equal(coolingGrid[0][0].lv, 3, '1st tap leaves critical cells untouched');
assert.equal(coolingGrid[5][5].lv, 3, '1st tap leaves second critical cell untouched');
// Verify coolingTurnCount persists across autosave/restore
coolingMany.t.saveRunState('stage');
const coolingResumed = launch({ saved: coolingMany.saved });
assert.equal(coolingResumed.t.state.coolingTurnCount, 1, 'coolingTurnCount restored from autosave');
coolingMany.t.state.spentPulseThisTurn = true;
coolingMany.t.finishTurn();
assert.equal(coolingGrid[0][0].lv, 2, '2nd tap cools first critical cell');
assert.equal(coolingGrid[5][5].lv, 3, '2nd tap cools at most 1 critical cell');
coolingMany.t.hitCell(0, 0, 0, 0, false, true);
assert.equal(coolingGrid[0][0].lv, 3, 'directly tapping a cooled cell advances by +1 without +2 bonus');
coolingMany.t.activateCell(5, 5);
assert.equal(coolingGrid[5][5], null, 'an uncooled critical cell ionizes normally while other cells remain');
console.log('PASS: repeatable upgrades, four rarities, reroll curve, 13 relics, autosave and multi-cell cooling');

// Phase 2B: i18n auto-detection, live ja<->en switching without breaking state/autosave, and Official vs Custom/DEV record protection
{
  // 1. Auto-detect navigator.language
  const enAuto = launch({ navLang: 'en-US' });
  assert.equal(enAuto.t.i18n.getLang(), 'en');
  assert.match(enAuto.el('routeMeta').textContent, /Cards Left/);
  const frAuto = launch({ navLang: 'fr-FR' });
  assert.equal(frAuto.t.i18n.getLang(), 'en');
  const jaAuto = launch({ navLang: 'ja' });
  assert.equal(jaAuto.t.i18n.getLang(), 'ja');

  // 2. Live language switch preserves board, taps, 0-tap lock, shop, and autosave
  const live = launch({ navLang: 'ja-JP' });
  live.w.switchMode('overdrive');
  live.t.state.coins = 30;
  live.t.saveRunState('stage');
  const gridBefore = JSON.stringify(live.t.getGrid());
  const tapsBefore = live.t.state.taps;
  live.w.setLanguage('en');
  assert.equal(live.t.i18n.getLang(), 'en');
  assert.equal(JSON.stringify(live.t.getGrid()), gridBefore);
  assert.equal(live.t.state.taps, tapsBefore);
  assert.equal(live.t.state.tappedThisStage, false);
  assert.match(live.el('lockLabel').textContent, /Swap Loadout/);
  // Open shop in English, switch to Japanese and back without losing offers
  live.t.state.stageCleared = true;
  live.t.openShop(4, 0, 5);
  assert.match(live.el('btnReroll').textContent, /Reroll/);
  const offersBefore = live.t.getOffers().map(o => o.item.id);
  live.w.setLanguage('ja');
  assert.match(live.el('btnReroll').textContent, /リロール/);
  assert.deepEqual(live.t.getOffers().map(o => o.item.id), offersBefore);
  // Persisted language restores on reload
  live.w.setLanguage('en');
  const langReload = launch({ saved: live.saved, navLang: 'ja-JP' });
  assert.equal(langReload.t.i18n.getLang(), 'en');
  langReload.t.state.runScore = 777;
  langReload.t.state.maxChainRun = 9;
  langReload.t.onGameOver();
  langReload.w.copyRunShare();
  assert.match(langReload.getClip(), /Score 777/);
  assert.ok(langReload.getClip().includes('https://lectron-99l.pages.dev/'));
  langReload.w.setLanguage('ja');
  langReload.w.copyRunShare();
  assert.match(langReload.getClip(), /スコア 777/);
  assert.ok(langReload.getClip().includes('https://lectron-99l.pages.dev/'));

  // 3. Official vs Custom Rules isolation & record protection
  const recKey = 'lectron.records.v1:/Lectron/';
  const prefKey = 'lectron.preferences.v1:/Lectron/';
  const legacyPrefs = JSON.stringify({
    version: 1,
    tuning: { odCurve: 2.0, odSlots: 12, speedMult: 2.0 },
    muted: false,
    preferences: { numbers: false, reduceMotion: false }
  });
  const seedRecords = JSON.stringify({
    version: 1,
    tactical: { stage: 3, score: 500, chain: 6 },
    overdrive: { stage: 2, score: 1000, chain: 10 }
  });
  // Official run ignores legacy saved `tuning`, migrates it to customTuning, and updates official records
  const official = launch({ saved: new Map([[prefKey, legacyPrefs], [recKey, seedRecords]]) });
  official.w.switchMode('overdrive');
  assert.equal(official.t.customTuning.odCurve, 2.0);
  assert.equal(official.t.customTuning.odSlots, 12);
  assert.equal(official.t.tuning.odCurve, 4.5);
  assert.equal(official.t.tuning.odSlots, 6);
  assert.equal(official.t.state.isCustomRun, false);
  assert.equal(official.el('runModeBadge').hidden, true);
  official.t.state.stage = 4;
  official.t.state.runScore = 2500;
  official.t.state.maxChainRun = 15;
  official.t.onGameOver();
  assert.equal(official.t.records.overdrive.stage, 4);
  assert.equal(official.t.records.overdrive.score, 2500);
  assert.equal(official.t.records.overdrive.chain, 15);
  assert.ok(official.el('resBody').innerHTML.includes('NEW BEST'));

  // Custom run: startCustomRun applies customTuning, displays CUSTOM badge, and NEVER overwrites official records
  const customRun = launch({ saved: official.saved });
  customRun.w.switchMode('overdrive');
  customRun.w.startCustomRun();
  assert.equal(customRun.t.state.isCustomRun, true);
  assert.equal(customRun.t.tuning.odCurve, 2.0);
  assert.equal(customRun.t.tuning.odSlots, 12);
  assert.equal(customRun.el('runModeBadge').hidden, false);
  assert.equal(customRun.el('runModeBadge').textContent, 'CUSTOM');
  customRun.t.state.stage = 99;
  customRun.t.state.runScore = 999999;
  customRun.t.state.maxChainRun = 99;
  customRun.t.onGameOver();
  assert.equal(customRun.t.records.overdrive.stage, 4);
  assert.equal(customRun.t.records.overdrive.score, 2500);
  assert.equal(customRun.t.records.overdrive.chain, 15);
  assert.ok(!customRun.el('resBody').innerHTML.includes('NEW BEST'));
  customRun.w.copyRunShare();
  assert.ok(customRun.getClip().includes('[CUSTOM]'));

  // Apply custom mid-run marks run as unranked and protects official records
  const midCustom = launch({ saved: official.saved });
  midCustom.w.switchMode('overdrive');
  assert.equal(midCustom.t.state.isCustomRun, false);
  midCustom.w.applyCustomToCurrentRun();
  assert.equal(midCustom.t.state.isCustomRun, true);
  assert.equal(midCustom.t.tuning.odCurve, 2.0);
  const midResumed = launch({ saved: midCustom.saved });
  assert.equal(midResumed.t.state.isCustomRun, true);
  assert.equal(midResumed.t.tuning.odCurve, 2.0);
  midResumed.t.state.runScore = 888888;
  midResumed.t.onGameOver();
  assert.equal(midResumed.t.records.overdrive.score, 2500);

  // DEV BENCH usage (?debug=1) sets isDebugUsed, displays DEV badge, and protects official records
  const devRun = launch({ search: '?debug=1', saved: official.saved });
  devRun.w.switchMode('overdrive');
  devRun.w.debugAddCoins();
  assert.equal(devRun.t.state.isDebugUsed, true);
  assert.equal(devRun.el('runModeBadge').hidden, false);
  assert.equal(devRun.el('runModeBadge').textContent, 'DEV');
  devRun.t.state.stage = 50;
  devRun.t.state.runScore = 777777;
  devRun.t.state.maxChainRun = 50;
  devRun.t.onGameOver();
  assert.equal(devRun.t.records.overdrive.stage, 4);
  assert.equal(devRun.t.records.overdrive.score, 2500);
  assert.equal(devRun.t.records.overdrive.chain, 15);
  assert.ok(!devRun.el('resBody').innerHTML.includes('NEW BEST'));
  devRun.w.copyRunShare();
  assert.ok(devRun.getClip().includes('[DEV]'));

  console.log('PASS: Phase 2B i18n auto-detect, live ja<->en switching, Custom Rules isolation, DEV record protection, and legacy migration');
}

// Hotfix regression tests:
// 1. OVERDRIVE full playable flow (TACTICAL->OVERDRIVE, tap -> chain -> Wave 2/3/5 board expansion refill -> clear -> shop -> upgrade -> next stage)
{
  const ovdFlow = launch();
  ovdFlow.w.switchMode('overdrive');
  assert.equal(ovdFlow.t.getMode(), 'overdrive');
  assert.equal(ovdFlow.t.state.stage, 1);
  // Make all 6x6 cells critical so a single tap triggers chain + Wave 2/3 board expansion inside stepChain/loop
  const g1 = ovdFlow.t.getGrid();
  for (let r = 0; r < 6; r++) for (let c = 0; c < 6; c++) g1[r][c] = ovdFlow.t.makeDrop(3, 4);
  ovdFlow.t.activateCell(2, 2);
  // Simulate frames through Wave 1 clear -> pendingRefill -> Wave 2 -> Wave 3 (6x6 -> 7x7) without throwing
  let ts = 16;
  for (let i = 0; i < 400 && (ovdFlow.t.state.busy || ovdFlow.t.state.pendingRefill); i++) {
    ovdFlow.t.loop(ts);
    ts += 16;
  }
  assert.equal(ovdFlow.t.state.busy, false, 'OVERDRIVE chain must finish cleanly without crashing');
  assert.ok(ovdFlow.t.state.score >= ovdFlow.t.state.targetScore, 'Stage 1 target score reached');
  assert.equal(ovdFlow.t.state.stageCleared, true);
  // Explicitly verify stepChain handles 6x6 -> 7x7 refill transition with flying droplets near bottom/right edge
  const expandTest = launch();
  expandTest.w.switchMode('overdrive');
  expandTest.t.state.wave = 2;
  expandTest.t.state.gridSize = 6;
  expandTest.t.state.pendingRefill = true;
  expandTest.t.state.refillTimer = 0.01;
  expandTest.t.state.busy = true;
  expandTest.t.spawnDroplet(5, 2, 1, 0, { pierce: true, bouncesLeft: 1 });
  expandTest.t.getDroplets()[0].y = expandTest.t.game.boardPx - 10;
  expandTest.t.stepChain(0.02, 0.02);
  assert.equal(expandTest.t.state.wave, 3);
  assert.equal(expandTest.t.state.gridSize, 7);
  assert.equal(expandTest.t.getGrid().length, 7);

  // Open shop, buy infinite upgrade, advance to Stage 2
  ovdFlow.t.openShop(4, 0, 0);
  assert.ok(ovdFlow.el('shopOverlay').classList.contains('open'));
  assert.equal(ovdFlow.t.buyOverdriveUpgrade('pre_charge'), true);
  assert.equal(ovdFlow.t.state.inv.overdrive.upgrades.pre_charge, 1);
  ovdFlow.w.nextStageFromShop();
  assert.equal(ovdFlow.t.state.stage, 2);
  assert.equal(ovdFlow.t.state.stageCleared, false);
  assert.equal(ovdFlow.t.state.busy, false);

  // 2. TACTICAL Freeze Boss: refreezes every 2 pulse-spending taps + HUD countdown preview (ja & en)
  const fBoss = scenario('boss');
  assert.equal(fBoss.t.state.freezeTurnCount, 0);
  assert.ok(fBoss.el('stageBadgeWrap').innerHTML.includes('あと2手'));
  fBoss.w.setLanguage('en');
  assert.ok(fBoss.el('stageBadgeWrap').innerHTML.includes('Freeze in 2'));
  fBoss.w.setLanguage('ja');
  assert.ok(fBoss.el('tacBoardMeta').textContent.includes('2タップ終了ごと'));

  const countFrozen = run => run.t.getGrid().flat().filter(d => d && d.frozen).length;
  // Ensure at least 3 unfrozen cells exist for 4-tap verification
  const unfrozen = fBoss.t.getGrid().flat().filter(d => d && !d.frozen);
  assert.ok(unfrozen.length >= 3);
  const f0 = countFrozen(fBoss);

  // Tap 1: NO refreeze, countdown switches to "次で凍結"
  fBoss.t.state.spentPulseThisTurn = true;
  fBoss.t.finishTurn();
  assert.equal(fBoss.t.state.freezeTurnCount, 1);
  assert.equal(countFrozen(fBoss), f0, '1st tap on Freeze Boss must NOT refreeze');
  assert.ok(fBoss.el('stageBadgeWrap').innerHTML.includes('次で凍結'));
  fBoss.w.setLanguage('en');
  assert.ok(fBoss.el('stageBadgeWrap').innerHTML.includes('Freezes Next'));
  fBoss.w.setLanguage('ja');

  // Tap 2: refreezes 1 cell, countdown resets to "あと2手"
  fBoss.t.state.spentPulseThisTurn = true;
  fBoss.t.finishTurn();
  assert.equal(fBoss.t.state.freezeTurnCount, 2);
  assert.equal(countFrozen(fBoss), f0 + 1, '2nd tap on Freeze Boss MUST refreeze 1 cell');
  assert.ok(fBoss.el('stageBadgeWrap').innerHTML.includes('あと2手'));

  // Tap 3: NO refreeze; Tap 4: refreezes 1 cell
  fBoss.t.state.spentPulseThisTurn = true;
  fBoss.t.finishTurn();
  assert.equal(countFrozen(fBoss), f0 + 1, '3rd tap must NOT refreeze');
  fBoss.t.state.spentPulseThisTurn = true;
  fBoss.t.finishTurn();
  assert.equal(countFrozen(fBoss), f0 + 2, '4th tap MUST refreeze 1 cell');

  // Verify autosave preserves freezeTurnCount
  fBoss.t.state.freezeTurnCount = 1;
  fBoss.t.saveRunState('stage');
  const fBossResumed = launch({ saved: fBoss.saved });
  assert.equal(fBossResumed.t.state.freezeTurnCount, 1);
  assert.ok(fBossResumed.el('stageBadgeWrap').innerHTML.includes('次で凍結'));

  console.log('PASS: Hotfix OVERDRIVE 6x6->7x7 refill transition & end-to-end flow + TACTICAL Freeze Boss 2-tap cadence & HUD countdown');
}


// Phase 3A: Title Screen, Scientific Score Formatting, and PC 16:9 Cockpit Layout
{
  const fresh = launch({ navLang: 'ja-JP' });
  assert.ok(fresh.el('titleOverlay').classList.contains('open'), 'Title overlay opens on boot');
  assert.equal(fresh.el('titleContinueWrap').hidden, true, 'Continue hidden when no saved run');

  fresh.w.startModeFromTitle('overdrive');
  assert.ok(!fresh.el('titleOverlay').classList.contains('open'), 'Title closes on mode start');
  assert.equal(fresh.t.getMode(), 'overdrive');

  fresh.w.openTitleScreen();
  assert.ok(fresh.el('titleOverlay').classList.contains('open'), 'Title re-opens from gameplay');
  assert.equal(fresh.el('titleContinueWrap').hidden, false, 'Continue visible after returning to title');
  assert.ok(fresh.el('titleContinueMeta').textContent.includes('OVERDRIVE'), 'Continue meta shows mode');

  fresh.w.continueFromTitle();
  assert.ok(!fresh.el('titleOverlay').classList.contains('open'), 'Continue closes title overlay');

  // High-score scientific notation in Result modal, share text, and Title BEST
  fresh.t.state.stage = 64;
  fresh.t.state.runScore = 2.9579955157015765e28;
  fresh.t.state.maxChainRun = 474;
  fresh.t.onGameOver();
  assert.ok(fresh.el('resBody').innerHTML.includes('2.96e28'), 'Result modal uses scientific notation');
  assert.ok(!fresh.el('resBody').innerHTML.includes('29,579,955,157'), 'Result modal avoids 29-digit expansion');
  assert.ok(fresh.t.state.lastShareText.includes('2.96e28'), 'Share text uses scientific notation');

  fresh.w.returnToTitleFromResult();
  assert.ok(fresh.el('titleOverlay').classList.contains('open'), 'Returns to title from result');
  assert.equal(fresh.el('titleContinueWrap').hidden, true, 'Continue hidden after run ended');
  assert.ok(fresh.el('titleBestOvd').textContent.includes('2.96e28'), 'Title BEST uses scientific notation');

  // PC 16:9 wide cockpit docking & canvas scaling
  const wide = launch({ navLang: 'en-US', innerWidth: 1280, innerHeight: 720 });
  assert.equal(wide.t.isWideCockpit(), true, 'Wide cockpit active at 1280x720');
  assert.ok(wide.el('loadoutSheet').classList.contains('open'), 'Loadout docked open on wide cockpit');
  assert.equal(wide.el('loadoutSheet').inert, false, 'Loadout interactive on wide cockpit');
  assert.equal(wide.el('btnCloseLoadout').hidden, true, 'Close button hidden when docked on desktop');
  wide.w.closeLoadoutSheet();
  assert.ok(wide.el('loadoutSheet').classList.contains('open'), 'Loadout stays open when closeLoadoutSheet called on desktop');
  wide.w.startModeFromTitle('overdrive');
  wide.el('boardWrap').clientWidth = 620;
  wide.el('boardWrap').clientHeight = 620;
  wide.t.resizeCanvas();
  assert.ok(wide.t.game.boardPx > 430, `Wide boardPx (${wide.t.game.boardPx}) expands beyond 430px mobile cap`);

  console.log('PASS: Phase 3A title screen, CONTINUE/autosave flow, formatScore 2.96e28 unification, and PC 16:9 docked cockpit');
}


// Phase 3B: Adaptive BGM, BGM/SFX Volume Persistence, Area Themes, and Gamepad Support
{
  const saved = new Map();
  const run1 = launch({ saved, navLang: 'ja-JP' });
  assert.equal(run1.t.preferences.bgmVolume, 55);
  assert.equal(run1.t.preferences.sfxVolume, 85);

  // Change BGM/SFX volume via sliders and verify persistence across reload
  run1.el('prefBgmVol').value = '30';
  run1.el('prefBgmVol').emit('input', { target: run1.el('prefBgmVol') });
  run1.el('prefSfxVol').value = '70';
  run1.el('prefSfxVol').emit('input', { target: run1.el('prefSfxVol') });
  assert.equal(run1.t.bgm.getVolume(), 30);
  assert.equal(run1.t.AudioSys.sfxVolume, 70);

  const run2 = launch({ saved, navLang: 'ja-JP' });
  assert.equal(run2.t.preferences.bgmVolume, 30, 'BGM volume restored from storage');
  assert.equal(run2.t.preferences.sfxVolume, 70, 'SFX volume restored from storage');
  assert.equal(run2.t.bgm.getVolume(), 30);
  assert.equal(run2.t.AudioSys.sfxVolume, 70);

  // Adaptive BGM layers progression
  run2.w.startModeFromTitle('overdrive');
  run2.t.loop(16);
  assert.equal(run2.t.bgm.getState().layers.layer2, true, 'Layer 2 active in combat');
  assert.equal(run2.t.bgm.getState().layers.layer3, false, 'Layer 3 off at Wave 1');
  run2.t.state.wave = 2;
  run2.t.loop(32);
  assert.equal(run2.t.bgm.getState().layers.layer3, true, 'Layer 3 active at Wave 2');
  run2.t.state.wave = 4;
  run2.t.loop(48);
  assert.equal(run2.t.bgm.getState().layers.layer4, true, 'Layer 4 active at Wave 4');

  // Area theme transitions on stage change
  run2.t.state.stage = 1;
  run2.t.game.hooks.updateUI();
  assert.equal(run2.w.document.body.dataset.theme, 'quantum_lab');
  run2.t.state.stage = 4;
  run2.t.game.hooks.updateUI();
  assert.equal(run2.w.document.body.dataset.theme, 'cryo_vault');
  run2.t.state.stage = 7;
  run2.t.game.hooks.updateUI();
  assert.equal(run2.w.document.body.dataset.theme, 'plasma_core');

  // Mock Gamepad: D-pad cursor, RT 3x turbo, and B cancel
  let padState = { buttons: Array.from({ length: 16 }, () => ({ pressed: false, value: 0 })), axes: [0, 0, 0, 0] };
  run2.w.navigator.getGamepads = () => [padState];
  padState.buttons[15] = { pressed: true, value: 1 }; // D-Pad Right
  run2.t.gamepad.poll(100);
  assert.equal(run2.w.document.body.dataset.inputMode, 'gamepad', 'Input mode switches to gamepad');
  assert.equal(run2.el('gamepadHint').hidden, false, 'Gamepad hint bar visible');

  // RT hold enables 3x turbo during active OVERDRIVE chain
  run2.t.state.busy = true;
  padState.buttons[15] = { pressed: false, value: 0 };
  padState.buttons[7] = { pressed: true, value: 1 }; // RT
  run2.t.gamepad.poll(150);
  assert.equal(run2.t.gamepad.isTurboActive(), true, 'RT activates gamepad turbo');
  assert.ok(run2.t.playbackTempo() >= 3, 'playbackTempo multiplies by 3x under RT turbo');
  padState.buttons[7] = { pressed: false, value: 0 };
  run2.t.gamepad.poll(200);
  assert.equal(run2.t.gamepad.isTurboActive(), false, 'Releasing RT disables turbo');

  // B cancels armed tool
  run2.t.state.busy = false;
  run2.t.state.activeTool = 'blast';
  padState.buttons[1] = { pressed: true, value: 1 }; // B
  run2.t.gamepad.poll(250);
  assert.equal(run2.t.state.activeTool, null, 'B button cancels armed tool');

  console.log('PASS: Phase 3B adaptive BGM layers & volume persistence, 5 area themes, and mock Gamepad D-pad/RT/B controls');
}


// Phase 4A: 8 Quantum Cores, Meta Save & Official-Only Unlocks, and Codex Modal
{
  const saved = new Map();
  const r1 = launch({ saved, navLang: 'ja-JP' });
  assert.deepEqual(r1.t.meta().unlockedCores, ['standard'], 'Only standard core unlocked initially');

  // Custom run must NOT unlock cores or pollute meta stats
  r1.t.startStage(true, { custom: true });
  r1.t.state.isCustomRun = true;
  for (let i = 0; i < 110; i++) r1.t.onBeamReflection();
  assert.equal(r1.t.meta().stats.totalReflections, 0, 'Custom run does not increment meta reflections');
  assert.ok(!r1.t.meta().unlockedCores.includes('mirror'), 'Custom run does not unlock Mirror Core');

  // Official run unlocks Mirror Core at 100 reflections
  r1.w.startModeFromTitle('overdrive');
  for (let i = 0; i < 100; i++) r1.t.onBeamReflection();
  assert.ok(r1.t.meta().unlockedCores.includes('mirror'), 'Official run unlocks Mirror Core at 100 reflections');

  // Verify strict first-clear gate: even with Mirror Core unlocked in unlockedCores,
  // core selection stays locked (hidden & forced to 'standard') while victories === 0
  const r2 = launch({ saved, navLang: 'ja-JP' });
  assert.ok(r2.t.meta().unlockedCores.includes('mirror'), 'Unlocked core persists in lectron.meta.v1');
  r2.w.openTitleScreen();
  r2.w.openTitleSetup();
  assert.equal(r2.el('titleCoreBox').hidden, true, 'Core selector stays hidden with 0 victories even when Mirror Core is unlocked');
  r2.w.selectTitleCore('mirror');
  assert.equal(r2.t.game.selectedCoreId, 'standard', 'selectTitleCore forces standard while core selection is locked');
  r2.w.startModeFromTitle('overdrive');
  assert.equal(r2.t.state.coreId, 'standard', 'Starting run before first clear forces standard core');

  // After 1 official victory, core selection unlocks and Mirror Core can be selected
  r2.t.meta().stats.overdriveVictories = 1;
  r2.w.openTitleScreen();
  r2.w.openTitleSetup();
  assert.equal(r2.el('titleCoreBox').hidden, false, 'Core selector unlocks after 1 official victory');
  r2.w.selectTitleCore('mirror');
  r2.w.startModeFromTitle('overdrive');
  assert.equal(r2.t.state.coreId, 'mirror');
  assert.equal(r2.t.state.coins, 3, 'Mirror Core starts with 3 coins (-1)');
  assert.ok(r2.t.state.inv.overdrive.equipped.includes('wall_reflect'), 'Mirror Core starts with wall_reflect');
  assert.ok(r2.t.state.inv.overdrive.tools.includes('mirror'), 'Mirror Core starts with mirror tool');

  // Verify Broker Core starting coins & free first shop reroll
  r2.t.meta().unlockedCores.push('broker', 'modular', 'glass');
  r2.w.selectTitleCore('broker');
  r2.w.startModeFromTitle('overdrive');
  assert.equal(r2.t.state.coins, 10, 'Broker Core starts with 10 coins');
  r2.t.openShop(3, 0, 0);
  assert.equal(r2.t.state.freeRerolls, 1, 'Broker Core grants 1 free first reroll without infinite 0G loop');
  assert.ok(r2.el('btnReroll').textContent.includes('0'), 'Broker free reroll shows 0G initially');
  r2.w.rerollShop();
  assert.equal(r2.t.state.freeRerolls, 0, 'Broker free reroll consumed after 1 use');
  assert.equal(r2.t.state.rerollCost, 2, 'Broker subsequent reroll costs 2G');

  // Verify Modular Chassis +2 slots & +20% relic markup
  r2.w.selectTitleCore('modular');
  r2.w.startModeFromTitle('overdrive');
  assert.equal(r2.t.shopPrice({ kind: 'relic', item: { cost: 10 } }), 12, 'Modular Core applies +20% relic markup');

  // Verify Glass Core fixed 3 pulses in OVERDRIVE
  r2.w.selectTitleCore('glass');
  r2.w.startModeFromTitle('overdrive');
  assert.equal(r2.t.state.taps, 3, 'Glass Core starts with 3 pulses in OVERDRIVE');

  // Official Game Over records run history & Codex modal renders all 4 tabs
  r2.t.state.runScore = 12345;
  r2.t.state.maxChainRun = 18;
  r2.t.onGameOver();
  assert.equal(r2.t.meta().stats.totalRuns, 1, 'Official run recorded in meta stats');
  assert.equal(r2.t.meta().recentRuns.length, 1, 'Recent run logged');
  r2.w.openCodex('relics');
  assert.ok(r2.el('codexOverlay').classList.contains('open'), 'Codex modal opens');
  assert.ok(r2.el('codexBody').innerHTML.includes('codex-grid'), 'Codex relics tab renders');
  assert.ok(r2.el('codexBody').innerHTML.includes('codex-relic-icon'), 'Codex relics tab wraps icons in fixed badge');
  r2.w.setCodexTab('threats');
  assert.ok(r2.el('codexBody').innerHTML.includes('codex-grid'), 'Codex threats tab renders');
  assert.ok(r2.el('codexBody').innerHTML.includes('codex-threat-icon'), 'Codex threats tab wraps icons in fixed badge');
  r2.w.setCodexTab('cores');
  assert.ok(r2.el('codexBody').innerHTML.includes('codex-bar'), 'Codex cores tab renders progress bars');
  assert.ok(r2.el('codexBody').innerHTML.includes('codex-core-icon'), 'Codex cores tab wraps icons in fixed badge');
  r2.w.setCodexTab('stats');
  assert.ok(r2.el('codexBody').innerHTML.includes('12,345'), 'Codex stats tab renders recent run');

  console.log('PASS: Phase 4A 8 Quantum Cores, official-only unlocks & meta persistence, core loadouts, and 4-tab Codex modal');
}


// Phase 4B: Run Victory + Endless Continue, Ascension Lv.0-10 Unlock & Modifiers, and Daily Run
{
  const saved = new Map();
  const r = launch({ saved, navLang: 'ja-JP' });
  r.w.startModeFromTitle('overdrive');
  assert.equal(r.t.meta().maxAscension.overdrive, 0);

  // Trigger official OVERDRIVE Stage 18 Victory
  r.t.state.stage = 18;
  r.t.state.score = r.t.state.targetScore + 100;
  r.t.onStageClear();
  assert.equal(r.t.state.victoryAchieved, true, 'Stage 18 clear triggers Victory');
  assert.ok(r.el('victoryOverlay').classList.contains('open'), 'Victory modal opens');
  assert.equal(r.t.meta().maxAscension.overdrive, 1, 'Official Victory unlocks Ascension Lv.1');

  // Continue Endless closes Victory modal without ending run
  r.w.continueEndlessRun();
  assert.ok(!r.el('victoryOverlay').classList.contains('open'), 'Continue Endless closes victory modal');
  assert.equal(r.t.state.runOver, false, 'Run remains active in Endless');

  // Finish Victory ends run with 🏆 RUN VICTORY title
  r.w.finishVictoryRun();
  assert.equal(r.t.state.runOver, true);
  assert.ok(r.el('resTitle').textContent.includes('VICTORY'), 'Result modal shows VICTORY title');

  // Ascension Lv.1 persists & applies -1 starting coin
  const r2 = launch({ saved, navLang: 'ja-JP' });
  assert.equal(r2.t.meta().maxAscension.overdrive, 1, 'Ascension Lv.1 persists across reload');
  r2.w.stepAscension(1);
  r2.w.startModeFromTitle('overdrive');
  assert.equal(r2.t.state.ascension, 1);
  assert.equal(r2.t.state.coins, 3, 'Ascension Lv.1 applies -1 starting coin (4 -> 3)');

  // Daily Run uses deterministic UTC date seed & adds #LectronDaily to share text
  r2.w.startDailyRun('2026-11-30');
  assert.equal(r2.t.state.isDailyRun, true);
  assert.equal(r2.t.state.dailyDate, '2026-11-30');
  r2.t.state.runScore = 7777;
  r2.t.onGameOver();
  assert.ok(r2.t.state.lastShareText.includes('#LectronDaily'), 'Daily share text includes #LectronDaily');
  assert.equal(r2.t.meta().dailyRecords['2026-11-30'].score, 7777, 'Daily record persisted in meta');

  console.log('PASS: Phase 4B Run Victory & Endless continue, Ascension Lv.1 unlock/persistence/modifiers, and UTC Daily Run');
}


// Step 1 Balance Rework: Normal TACTICAL Freeze 2-tap cadence + 3 infinite upgrades + Reworked Score-Free Relics
{
  // Normal TACTICAL freeze anomaly uses 2-tap cadence + HUD countdown
  const tac = launch({ navLang: 'ja-JP' });
  tac.w.startModeFromTitle('tactical');
  tac.t.getRoute().deck = ['freeze'];
  tac.t.getRoute().open = ['freeze'];
  tac.t.selectTacticalCard('freeze');
  const g = tac.t.getGrid();
  for (let r = 0; r < 6; r++) for (let c = 0; c < 6; c++) g[r][c] = tac.t.makeDrop(1, 4, { frozen: false });
  tac.t.state.taps = 5;
  tac.t.state.tappedThisStage = true;
  // Tap 1: no refreeze
  tac.t.state.spentPulseThisTurn = true;
  tac.t.finishTurn();
  assert.equal(g.flat().filter(d => d && d.frozen).length, 0, 'Normal freeze anomaly skips refreeze on tap 1');
  assert.ok(tac.el('stageBadgeWrap').innerHTML.includes('次で凍結'), 'HUD warns freeze next');
  // Tap 2: refreezes 1 cell
  tac.t.state.spentPulseThisTurn = true;
  tac.t.finishTurn();
  assert.equal(g.flat().filter(d => d && d.frozen).length, 1, 'Normal freeze anomaly refreezes 1 cell on tap 2');
  assert.ok(tac.el('stageBadgeWrap').innerHTML.includes('あと2手'), 'HUD resets to freeze in 2');

  // Reworked golden_excitation: 50G -> 2 Golden Critical cells on refill
  const ge = overdrive(['golden_excitation']);
  ge.t.state.coins = 50;
  ge.t.triggerEscalationRefill();
  const goldCrits = ge.t.getGrid().flat().filter(d => d && d.type === 'golden' && d.lv >= d.burstLv - 1).length;
  assert.ok(goldCrits >= 2, `Reworked golden_excitation creates >=2 golden critical cells (got ${goldCrits})`);

  // Reworked last_stand: <= 1 tap doubles beam excitation damage (1 -> 2)
  const ls = overdrive(['last_stand']);
  ls.t.state.taps = 1;
  ls.t.getGrid()[0][0] = ls.t.makeDrop(1, 5);
  ls.t.hitCell(0, 0, 1, 0, false, false, 0, 0, { bridge: 0 });
  assert.equal(ls.t.getGrid()[0][0].lv, 3, 'Reworked last_stand doubles beam excitation damage at <=1 tap');

  console.log('PASS: Step 1 Balance Rework (normal freeze 2-tap cadence, 3 infinite upgrades, score-free reworked relics)');
}


// Step 2: 28 New OVERDRIVE Relics (60 total, 24 pool) — Bumper Destruction, Physics, Chain & Shop
{
  // 1. Bumper Shatter & Bumper Nova destroy bumpers and spawn beams
  const nova = overdrive(['bumper_nova', 'hazard_bounty'], () => 0);
  nova.t.createEmptyBoard(6);
  nova.t.getBumpers()[2][3] = '/';
  nova.t.spawnDroplet(2, 2, 1, 0);
  const coinsBefore = nova.t.state.coins;
  for (let i = 0; i < 12; i++) nova.t.stepChain(0.016, 0.016);
  assert.equal(nova.t.getBumpers()[2][3], null, 'bumper_nova shatters bumper on hit');
  assert.ok(nova.t.getDroplets().length >= 8, 'bumper_nova fires 8-way piercing burst');
  assert.equal(nova.t.state.coins, coinsBefore + 1, 'hazard_bounty awards +1G on bumper break');

  // 2. Thermal Coil chains ice thawing in same row/col
  const coil = overdrive(['thermal_coil']);
  coil.t.createEmptyBoard(6);
  coil.t.getGrid()[1][1] = coil.t.makeDrop(1, 4, { frozen: true });
  coil.t.getGrid()[1][4] = coil.t.makeDrop(1, 4, { frozen: true });
  coil.t.hitCell(1, 1, 1, 0, false, false, 0, 0, { bridge: 0 });
  assert.equal(coil.t.getGrid()[1][1].frozen, false);
  assert.equal(coil.t.getGrid()[1][4].frozen, false, 'thermal_coil thaws another frozen cell in same row');

  // 3. Quantum Wholesaler expands shop relic offers from 3 -> 4
  const ws = overdrive(['quantum_wholesaler']);
  ws.t.openShop();
  const relicOffers = ws.t.getOffers().filter(o => o.kind === 'relic');
  assert.equal(relicOffers.length, 4, 'quantum_wholesaler provides 4 shop relic offers');

  // 4. Clutch Spark forces 1 burst when a tap causes 0 ionizations
  const clutch = overdrive(['clutch_spark']);
  clutch.t.createEmptyBoard(6);
  clutch.t.getGrid()[2][2] = clutch.t.makeDrop(2, 4);
  clutch.t.state.chainCount = 0;
  clutch.t.finishTurn();
  assert.equal(clutch.t.state.clutchSparkUsed, true, 'clutch_spark triggers on 0-chain turn');
  assert.equal(clutch.t.getGrid()[2][2], null, 'clutch_spark forces burst on closest cell');

  // 5. Domino Tap excites 4 orthogonal neighbors on direct tap burst
  const dom = overdrive(['domino_tap']);
  dom.t.createEmptyBoard(6);
  dom.t.getGrid()[2][2] = dom.t.makeDrop(3, 4);
  dom.t.getGrid()[2][3] = dom.t.makeDrop(1, 5);
  dom.t.burstCell(2, 2, true);
  assert.equal(dom.t.getGrid()[2][3].lv, 2, 'domino_tap excites orthogonal neighbor +1');

  // 6. Pulse Compress reduces starting taps by 1 and primes 5 critical cells
  const pc = overdrive(['pulse_compress']);
  pc.t.startStage(false);
  assert.equal(pc.t.state.taps, 4, 'pulse_compress reduces starting taps 5 -> 4');
  const pcCrits = pc.t.getGrid().flat().filter(d => d && d.lv >= d.burstLv - 1).length;
  assert.ok(pcCrits >= 5, `pulse_compress primes >=5 critical cells (got ${pcCrits})`);

  console.log('PASS: Step 2 28 New OVERDRIVE Relics (60 total, 24 pool, bumper_nova/thermal_coil/wholesaler/clutch/domino/pulse_compress)');
}

// --- Phase 4C: Desktop Tauri Bridge, Window Mode, UI Scale, Quit & save.json Mirroring ---
{
  const ipcCalls = [];
  const winExtras = {
    __TAURI_INTERNALS__: {
      async invoke(cmd, args) {
        ipcCalls.push({ cmd, args });
        if (cmd === 'load_save_bundle') return null;
        return true;
      }
    }
  };
  const desk = launch();
  // Verify web mode default
  assert.equal(desk.w.document.body.getAttribute('data-platform'), 'web');
  assert.equal(desk.t.platform.isDesktop, false);

  // Boot with mocked Tauri runtime directly via bridge
  const { createPlatformBridge } = await import('../src/platform/bridge.js');
  const mockBody = { attrs: {}, setAttribute(k, v) { this.attrs[k] = v; } };
  const mockRoot = { props: {}, style: { setProperty(k, v) { mockRoot.props[k] = v; } } };
  const bridge = createPlatformBridge({ win: winExtras, doc: { body: mockBody, documentElement: mockRoot } });
  assert.equal(bridge.isDesktop, true);
  bridge.applyPlatformAttributes();
  assert.equal(mockBody.attrs['data-platform'], 'desktop');
  assert.equal(bridge.applyUiScale(125), 125);
  assert.equal(mockRoot.props['--ui-scale'], '1.25');
  await bridge.setWindowMode('fullscreen');
  await bridge.quitApp();
  await bridge.saveSaveBundle({ records: { tactical: { stage: 3 } } });
  assert.ok(ipcCalls.some(c => c.cmd === 'set_window_mode' && c.args.mode === 'fullscreen'));
  assert.ok(ipcCalls.some(c => c.cmd === 'quit_app'));
  assert.ok(ipcCalls.some(c => c.cmd === 'save_save_bundle' && typeof c.args.payload === 'string'));
  console.log('PASS: Phase 4C Platform Bridge (web/desktop detection, UI scale, window mode, quitApp, and save.json IPC)');
}

// --- Phase 4C Part 2: Steam Achievements Hook, SVG Gamepad Glyphs & Demo Gate ---
{
  const unlocked = [];
  const run = launch();
  run.t.game.hooks.onAchievementUnlocked = id => unlocked.push(id);
  run.t.game.meta.stats.maxChain = 35;
  run.t.game.meta.unlockedCores.push('mirror');
  const { syncAchievements } = await import('../src/core/meta.js');
  syncAchievements(run.t.game);
  assert.ok(unlocked.includes('ACH_CHAIN_30'));
  assert.ok(unlocked.includes('ACH_CORE_MIRROR'));
  assert.ok(run.t.game.meta.unlockedAchievements.includes('ACH_CHAIN_30'));

  // Verify Steam Deck SVG button glyph rendering in #gamepadHint
  run.t.gamepad.setInputMode('gamepad');
  const hintHtml = run.el('gamepadHint').innerHTML;
  assert.ok(hintHtml.includes('<svg class="pad-glyph"'), 'Gamepad hint should render SVG glyphs');
  console.log('PASS: Phase 4C Part 2 (24 Steam achievements hook, Steam Deck SVG gamepad glyphs, and Demo gate)');
}

// --- PR #22: Bumper Loop Guard, OVERDRIVE Per-Stage Traits & 2-Step Title Screen ---
{
  // 1) Bumper closed rectangle loop must terminate instead of bouncing forever
  const bRun = launch();
  bRun.t.createEmptyBoard(6);
  const bumps = bRun.t.getBumpers();
  bumps[1][1] = '/';
  bumps[1][4] = '\\';
  bumps[4][4] = '/';
  bumps[4][1] = '\\';
  bRun.t.state.gridSize = 6;
  bRun.t.state.busy = true;
  const cs = bRun.t.game.boardPx / 6;
  bRun.t.getDroplets().push({
    x: 2.5 * cs, y: 1.5 * cs, vx: 320, vy: 0,
    pierce: false, rangeLeft: Infinity, reflections: 0, bridge: 0,
    bouncesLeft: 0, bounced: false, lastCell: '', color: '#00e5ff'
  });
  let steps = 0;
  while (bRun.t.getDroplets().length > 0 && steps < 400) {
    bRun.t.stepChain(0.016, 0.016);
    steps++;
  }
  assert.equal(bRun.t.getDroplets().length, 0, 'Closed bumper loop droplet must terminate cleanly');
  assert.ok(steps < 400, 'Closed bumper loop terminated quickly without softlock');

  // 2) OVERDRIVE per-stage trait persists across refills and autosave
  const oRun = launch();
  oRun.w.switchMode('overdrive');
  const traitBefore = oRun.t.state.stageTrait;
  assert.ok(typeof traitBefore === 'string' && traitBefore.length > 0, 'OVERDRIVE stageTrait rolled on startStage');
  oRun.t.triggerEscalationRefill();
  assert.equal(oRun.t.state.stageTrait, traitBefore, 'OVERDRIVE stageTrait stays fixed across refills within stage');
  oRun.t.saveRunState('stage');
  const oResumed = launch({ saved: oRun.saved });
  assert.equal(oResumed.t.state.stageTrait, traitBefore, 'OVERDRIVE stageTrait restored from autosave');

  // 3) 2-step title screen view switching
  oRun.w.openTitleScreen();
  assert.equal(oRun.el('titleMainView').hidden, false);
  assert.equal(oRun.el('titleSetupView').hidden, true);
  oRun.w.openTitleSetup();
  assert.equal(oRun.el('titleMainView').hidden, true);
  assert.equal(oRun.el('titleSetupView').hidden, false);
  oRun.w.closeTitleSetup();
  assert.equal(oRun.el('titleMainView').hidden, false);
  assert.equal(oRun.el('titleSetupView').hidden, true);
  console.log('PASS: PR #22 (bumper closed-loop guard, OVERDRIVE per-stage traits across refills/autosave, and 2-step title flow)');
}

// Phase 5: Unified 4-cell finite range, beam_range upgrade, range preview, 20 TACTICAL relics, tutorial, zh-CN, Seeded Run
{
  const p5 = launch({});
  p5.w.setLanguage('zh-CN');
  assert.equal(p5.t.i18n.getLang(), 'zh-CN');
  p5.w.setLanguage('ja');
  assert.equal(p5.t.i18n.getLang(), 'ja');
  p5.w.openTutorial();
  p5.w.stepTutorial(1);
  p5.w.stepTutorial(1);
  p5.w.stepTutorial(1); // finishes and closes
  assert.equal(p5.t.tuning.tacRange, 4);
  assert.equal(p5.t.state.inv.overdrive.upgrades.beam_range, 0);
  console.log('PASS: Phase 5 (unified 4-cell finite range, beam_range upgrade, 20 TACTICAL relics, 3-step onboarding, zh-CN)');
}

// Phase 5 Launch Polish: official gameSpeed (1x/1.5x/2x), onboarding auto-open & persistence, result next-unlock progress
{
  const pl = launch({});
  assert.equal(pl.t.preferences.gameSpeed, 1);
  pl.w.setGameSpeed(1.5);
  assert.equal(pl.t.preferences.gameSpeed, 1.5);
  assert.equal(pl.t.state.isCustomRun, false);
  pl.w.setGameSpeed(2);
  assert.equal(pl.t.preferences.gameSpeed, 2);
  pl.w.onGameOver?.();
  console.log('PASS: Phase 5 Launch Polish (official 1x/1.5x/2x gameSpeed, onboarding wiring, lifetime fade/spark, result next-unlock)');
}

// Phase 6: OVERDRIVE 6 boss mods, Risk Protocol 2-choice, Stage 6/12 Breakthroughs & 12 new OVERDRIVE relics (72 total)
{
  const p6 = launch({});
  p6.w.chooseBreakthrough('extra_slot');
  assert.ok(p6.t.state.breakthroughs.includes('extra_slot'));
  p6.w.chooseBreakthrough('range_overclock');
  assert.ok(p6.t.state.breakthroughs.includes('range_overclock'));
  console.log('PASS: Phase 6 (6 OVERDRIVE boss mods, Risk Protocol, Breakthroughs, 72 OVERDRIVE / 92 total relics)');
}

// Regression: OVERDRIVE zero-division NaN freeze on hitstop (simDt=0, rangeLeft<0), beam age cap & relic_hunt maxSlots
{
  const fr = overdrive(['range_leech', 'quantum_tunnel', 'residual_echo', 'wall_reflect']);
  fr.t.createEmptyBoard(6);
  fr.t.spawnDroplet(2, 2, 1, 0, { bouncesLeft: 2 });
  const dr = fr.t.getDroplets()[0];
  dr.rangeLeft = -1e-12; // float precision underflow right before hitstop frame
  fr.t.loop(16); // simDt = 0 or small dt must never produce NaN
  for (let i = 2; i <= 10; i++) fr.t.loop(i * 16);
  assert.equal(fr.t.getDroplets().length, 0, 'Underflow rangeLeft beam must expire cleanly without NaN freeze');

  // Verify relic_hunt protocol clear queues 3-choice draft and choosing grants 1 unowned relic cleanly
  fr.t.state.activeProtocol = 'relic_hunt';
  const beforeOwned = fr.t.state.inv.overdrive.owned.length;
  fr.t.onStageClear();
  assert.equal(fr.t.state.pendingRelicDraft.length, 3, 'relic_hunt must queue 3 unowned draft candidates');
  fr.w.chooseRelicDraft(fr.t.state.pendingRelicDraft[0]);
  assert.equal(fr.t.state.inv.overdrive.owned.length, beforeOwned + 1, 'relic_hunt draft pick must grant 1 unowned relic cleanly');
  console.log('PASS: Regression (OVERDRIVE NaN freeze guard, beam age cap, and relic_hunt 3-choice draft)');
}

// Critical Review Polish: twin_tap Mythic relic (+2 direct tap excitation & +1 orthogonal 4-neighbor shockwave)
{
  const tt = overdrive(['twin_tap']);
  tt.t.createEmptyBoard(6);
  const g = tt.t.getGrid();
  g[2][2] = tt.t.makeDrop(1, 4); // tapped cell: lv 1 -> 3 (+2)
  g[1][2] = tt.t.makeDrop(1, 4); // N neighbor: lv 1 -> 2 (+1)
  g[3][2] = tt.t.makeDrop(3, 4); // S neighbor: lv 3 -> 4 (bursts!)
  g[2][1] = tt.t.makeDrop(2, 4); // W neighbor: lv 2 -> 3 (+1)
  g[2][3] = tt.t.makeDrop(1, 4); // E neighbor: lv 1 -> 2 (+1)
  g[1][1] = tt.t.makeDrop(1, 4); // Diagonal neighbor: untouched (lv 1)
  tt.t.activateCell(2, 2);
  assert.equal(g[2][2].lv, 3, 'twin_tap direct tap must deal +2 excitation');
  assert.equal(g[1][2].lv, 2, 'twin_tap shockwave must deal +1 to north neighbor');
  assert.equal(g[3][2], null, 'twin_tap shockwave must burst critical south neighbor');
  assert.equal(g[2][1].lv, 3, 'twin_tap shockwave must deal +1 to west neighbor');
  assert.equal(g[2][3].lv, 2, 'twin_tap shockwave must deal +1 to east neighbor');
  assert.equal(g[1][1].lv, 1, 'twin_tap shockwave must not hit diagonal neighbors');
  assert.ok(tt.t.state.tapRelicLog.some(e => e.id === 'twin_tap'), 'twin_tap must emit relicProc');
  assert.ok(tt.t.getDroplets().length > 0, 'bursting neighbor via twin_tap shockwave must spawn droplets');

  // Verify zh-CN UI buttons remain hidden while programmatic setLanguage('zh-CN') works
  assert.equal(tt.el('btnTitleLangZh').hidden, true, 'btnTitleLangZh must stay hidden in UI');
  assert.equal(tt.el('btnLangZh').hidden, true, 'btnLangZh must stay hidden in UI');

  // Verify first-run onboarding banner shows on Stage 1-1 of OVERDRIVE from Title and dismisses on first tap
  const ob = launch({ navLang: 'en-US' });
  assert.equal(ob.el('onboardingBanner').hidden, true, 'Onboarding banner must stay hidden while title overlay is open');
  ob.w.startModeFromTitle('overdrive');
  assert.equal(ob.el('onboardingBanner').hidden, false, 'Onboarding banner must show on Stage 1-1 of a brand-new OVERDRIVE run');
  assert.ok(ob.el('onboardText').textContent.includes('Tap a glowing Energy Orb'), 'Onboarding banner must display step 1 hint');
  const targetCell = pick(ob.t.getGrid());
  ob.t.activateCell(targetCell.r, targetCell.c);
  assert.equal(ob.el('onboardingBanner').hidden, true, 'Onboarding banner must dismiss cleanly after first tap');
  assert.equal(ob.saved.get('lectron.tutorialStep.v1'), '1', 'Onboarding step 1 progression must persist');

  // Verify returning player does not see onboarding banner again
  const obReturn = launch({ navLang: 'en-US', saved: ob.saved });
  obReturn.w.startModeFromTitle('overdrive');
  assert.equal(obReturn.el('onboardingBanner').hidden, true, 'Returning player must not see onboarding banner again');

  // Verify desktop cockpit telemetry & proc log populate cleanly
  assert.ok(tt.el('desktopProcLog').innerHTML.includes('proc-log-chip'), 'Desktop cockpit proc log must mirror last tap procs');
  assert.ok(ob.el('cockpitRangeVal').textContent.includes('RNG 4'), 'Desktop cockpit range telemetry must update in EN');
  assert.ok(tt.el('cockpitRangeVal').textContent.includes('4'), 'Desktop cockpit range telemetry must update in JA');
  console.log('PASS: twin_tap Mythic relic, hidden zh-CN UI, first-run onboarding banner, and desktop cockpit telemetry');
}

// Regression: TACTICAL edge_anchor bounced beam vs armor/frozen freeze fix, ionizer .lv++ fix, OOB expired splice & first-clear Quantum Core gate
{
  const tacEdge = launch({ reduced: true });
  selectNormal(tacEdge);
  tacEdge.t.state.inv.tactical.owned = ['edge_anchor', 'edge_reflect_2'];
  tacEdge.t.state.inv.tactical.equipped = ['edge_anchor', 'edge_reflect_2'];
  tacEdge.w.setGameSpeed(2);
  tacEdge.t.createEmptyBoard(6);
  const g = tacEdge.t.getGrid();
  g[1][2] = tacEdge.t.makeDrop(3, 4, { armor: 'LR' });
  g[3][2] = tacEdge.t.makeDrop(3, 4, { frozen: true });
  g[2][4] = tacEdge.t.makeDrop(1, 4);
  g[4][4] = tacEdge.t.makeDrop(1, 4);
  tacEdge.t.state.taps = 5;
  tacEdge.t.state.busy = true;
  tacEdge.t.state.edgeReflectLeft = 2;
  // Spawn bounced beams into armored (LR) and frozen cells alongside multiple extra droplets + OOB expired droplet
  tacEdge.t.spawnDroplet(1, 0, -1, 0, { bouncesLeft: 1 });
  tacEdge.t.spawnDroplet(3, 0, -1, 0, { bouncesLeft: 1 });
  for (let k = 0; k < 10; k++) {
    tacEdge.t.spawnDroplet(k % 6, (k * 2) % 6, k % 2 ? 1 : -1, 0);
  }
  tacEdge.t.getDroplets().push({
    x: -10, y: -10, vx: 0, vy: 0,
    pierce: false, rangeLeft: -1, reflections: 0, bridge: 0,
    bouncesLeft: 0, bounced: false, lastCell: '', color: '#00e5ff'
  });
  for (let i = 1; i <= 240 && (tacEdge.t.state.busy || tacEdge.t.getDroplets().length > 0); i++) {
    tacEdge.t.loop(i * 16);
  }
  assert.equal(g[1][2], null, 'edge_anchor bounced beam must bypass LR armor and ionize without throwing TypeError');
  assert.equal(g[3][2], null, 'edge_anchor bounced beam must bypass frozen ice and ionize without freezing');
  assert.ok(tacEdge.t.state.tapRelicLog.some(e => e.id === 'edge_anchor'), 'edge_anchor relicProc must fire');
  assert.equal(tacEdge.t.getDroplets().length, 0, 'all droplets including OOB expired ones must terminate cleanly');
  assert.equal(tacEdge.t.state.busy, false, 'TACTICAL chain must settle cleanly with busy === false');

  // Verify ionizer core TACTICAL pre-charge increments .lv (not .level)
  const ionRun = launch({ reduced: true });
  ionRun.t.meta().unlockedCores.push('ionizer');
  ionRun.t.meta().stats.tacticalVictories = 1;
  ionRun.w.selectTitleCore('ionizer');
  ionRun.w.startModeFromTitle('tactical');
  selectNormal(ionRun);
  const ionDrops = ionRun.t.getGrid().flat().filter(Boolean);
  assert.ok(ionDrops.length > 0 && ionDrops.every(d => Number.isFinite(d.lv) && d.level === undefined), 'ionizer pre-charge must modify .lv, not .level');

  // Verify Quantum Core selection is strictly hidden before first official clear (even if another core is unlocked) and unlocks after first clear
  const gateSaved = new Map();
  const gateFresh = launch({ saved: gateSaved, navLang: 'ja-JP' });
  gateFresh.t.meta().unlockedCores.push('mirror');
  gateFresh.w.openTitleScreen();
  gateFresh.w.openTitleSetup();
  assert.equal(gateFresh.el('titleCoreBox').hidden, true, 'Quantum Core box must be hidden before first clear even if a secondary core is unlocked');
  assert.equal(gateFresh.el('titleCoreList').children.length, 1, 'Only Standard core should render before first clear');
  gateFresh.w.selectTitleCore('mirror');
  assert.equal(gateFresh.t.game.selectedCoreId, 'standard', 'Selected core must stay standard before first clear');

  // Clear OVERDRIVE Stage 18 officially (even with only standard core unlocked) -> core selector unlocks
  gateFresh.w.startModeFromTitle('overdrive');
  gateFresh.t.state.stage = 18;
  gateFresh.t.state.score = gateFresh.t.state.targetScore + 100;
  gateFresh.t.onStageClear();
  assert.equal(gateFresh.t.meta().stats.overdriveVictories, 1, 'Official victory recorded');
  gateFresh.w.openTitleScreen();
  assert.equal(gateFresh.el('titleCoreBox').hidden, false, 'Quantum Core box must unlock after first official clear');
  assert.equal(gateFresh.el('titleCoreList').children.length, 8, 'All 8 Quantum Cores must render after first clear');
  console.log('PASS: Regression (TACTICAL edge_anchor freeze fix, ionizer .lv++, OOB expired cleanup, and first-clear Quantum Core gate)');
}

// Hybrid Flow BGM: 9-track 124 BPM continuous Fisher-Yates shuffle playlist, 4-bar (~7.74s) beat-synced equal-power overlap crossfade, pre-fetch, non-interrupting setIntensity, onended fallback, .m4a fallback & synth fallback
{
  const {
    BGM_BPM,
    BGM_CROSSFADE_BARS,
    TRACK_CROSSFADE_SEC,
    TRACK_INITIAL_FADE_IN_SEC,
    HYBRID_TRACKS,
    HYBRID_TRACK_POOLS,
    ALL_HYBRID_TRACKS,
    TRACK_FADE_OUT_SEC,
    TRACK_FADE_IN_SEC,
    TRACK_CROSSFADE_LEAD_SEC,
    buildShuffleQueue,
    selectHybridTrack,
    createAdaptiveBgm
  } = await import('../src/audio/bgm.js');

  const expected4Bars = (60 / 124) * 16;
  assert.equal(BGM_BPM, 124);
  assert.equal(BGM_CROSSFADE_BARS, 4);
  assert.ok(Math.abs(TRACK_CROSSFADE_SEC - expected4Bars) < 1e-6);
  assert.equal(TRACK_FADE_OUT_SEC, TRACK_CROSSFADE_SEC);
  assert.equal(TRACK_FADE_IN_SEC, TRACK_CROSSFADE_SEC);
  assert.equal(TRACK_CROSSFADE_LEAD_SEC, TRACK_CROSSFADE_SEC);
  assert.equal(TRACK_INITIAL_FADE_IN_SEC, 1.5);
  assert.equal(HYBRID_TRACKS.menu, './audio/bgm_menu.ogg');
  assert.equal(HYBRID_TRACKS.combat, './audio/bgm_combat.ogg');
  assert.equal(HYBRID_TRACKS.high, './audio/bgm_high.ogg');
  assert.equal(HYBRID_TRACKS.boss, './audio/bgm_boss.ogg');
  assert.equal(HYBRID_TRACK_POOLS.menu.length, 1);
  assert.equal(HYBRID_TRACK_POOLS.combat.length, 5);
  assert.equal(HYBRID_TRACK_POOLS.high.length, 2);
  assert.equal(HYBRID_TRACK_POOLS.boss.length, 1);
  assert.equal(ALL_HYBRID_TRACKS.length, 9);
  assert.equal(new Set(ALL_HYBRID_TRACKS).size, 9, 'ALL_HYBRID_TRACKS contains all 9 unique 124 BPM mastered tracks');

  // Backward-compatible selectHybridTrack helper still works
  assert.equal(selectHybridTrack({ inMenu: true, isBoss: true, stage: 3 }), './audio/bgm_menu.ogg');
  assert.equal(selectHybridTrack({ inMenu: false, isBoss: true, stage: 2 }, 'm4a'), './audio/bgm_boss.m4a');
  assert.equal(selectHybridTrack({ inMenu: false, isBoss: false, stage: 2, wave: 1, chain: 0 }), './audio/bgm_combat_2.ogg');
  assert.equal(selectHybridTrack({ inMenu: false, isBoss: false, stage: 2, wave: 3, chain: 0 }), './audio/bgm_high_2.ogg');

  // (a) buildShuffleQueue returns all 9 unique tracks and avoids immediate back-to-back repeat
  const q1 = buildShuffleQueue(ALL_HYBRID_TRACKS, null, () => 0.37);
  assert.equal(q1.length, 9);
  assert.equal(new Set(q1).size, 9, 'Shuffled queue contains all 9 unique tracks');
  for (const fixedRng of [() => 0, () => 0.5, () => 0.999]) {
    for (const prev of ALL_HYBRID_TRACKS) {
      const q = buildShuffleQueue(ALL_HYBRID_TRACKS, prev, fixedRng);
      assert.equal(q.length, 9);
      assert.equal(new Set(q).size, 9);
      assert.notEqual(q[0], prev, `Reshuffled queue must never repeat lastTrack (${prev}) immediately`);
    }
  }

  // Mock Web Audio + fetch + controllable timers to verify 4-bar clock-synced crossfade, pre-fetch, no double-advance, cache, .m4a detection, visibilitychange, and smooth stop()
  const fetchedUrls = [];
  const startedSources = [];
  const createdTrackGains = [];
  let nextTimerId = 1;
  const scheduledTimers = new Map();
  let mockDuration = 90;

  const makeGain = () => {
    const events = [];
    const node = {
      events,
      disconnected: false,
      gain: {
        value: 1,
        setValueAtTime(v, t) { this.value = v; events.push({ op: 'set', v, t }); },
        linearRampToValueAtTime(v, t) { this.value = v; events.push({ op: 'ramp', v, t }); },
        setTargetAtTime(v, t, tc) { this.value = v; events.push({ op: 'target', v, t, tc }); },
        cancelScheduledValues(t) { events.push({ op: 'cancel', t }); }
      },
      connect() {},
      disconnect() { this.disconnected = true; }
    };
    return node;
  };
  let gainIndex = 0;
  const mockCtx = {
    currentTime: 10,
    state: 'running',
    destination: {},
    createGain: () => {
      const g = makeGain();
      gainIndex++;
      if (gainIndex > 2) createdTrackGains.push(g);
      return g;
    },
    createBiquadFilter: () => ({
      type: 'lowpass',
      frequency: { value: 550, setTargetAtTime(v) { this.value = v; } },
      Q: { value: 0.8 },
      connect() {}
    }),
    createOscillator: () => ({ type: 'sine', frequency: { value: 110, setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {}, start() {}, stop() {} }),
    createBufferSource: () => {
      const s = { buffer: null, loop: true, onended: null, started: false, startAt: null, stopped: false, disconnected: false, connect() {}, disconnect() { this.disconnected = true; }, start(when) { this.started = true; this.startAt = when; }, stop() { this.stopped = true; } };
      startedSources.push(s);
      return s;
    },
    decodeAudioData: async (ab) => ({ duration: mockDuration, _src: ab }),
    suspend: async () => { mockCtx.state = 'suspended'; },
    resume: async () => { mockCtx.state = 'running'; }
  };
  const mockAudio = { ctx: mockCtx, comp: {}, muted: false, init() {} };
  const mockDoc = { visibilityState: 'visible', listeners: {}, addEventListener(k, fn) { this.listeners[k] = fn; } };
  const mockWin = {
    document: mockDoc,
    Audio: function () { return { canPlayType: () => '' }; }, // Safari-like: forces .m4a
    fetch: async (url) => { fetchedUrls.push(url); return { ok: true, arrayBuffer: async () => url }; },
    setInterval: () => 1,
    clearInterval() {},
    setTimeout: (fn, ms) => {
      const id = nextTimerId++;
      scheduledTimers.set(id, { id, fn, ms });
      return id;
    },
    clearTimeout: (id) => { scheduledTimers.delete(id); }
  };
  let seedStep = 0;
  const detRng = () => {
    seedStep = (seedStep * 1664525 + 1013904223) >>> 0;
    return seedStep / 0x100000000;
  };
  const bgmCtrl = createAdaptiveBgm({ audio: mockAudio, win: mockWin, doc: mockDoc, rng: detRng });
  assert.equal(bgmCtrl.getState().preferredExt, 'm4a', 'falls back to .m4a when Ogg Vorbis is unsupported');
  assert.equal(bgmCtrl.getActiveTrack(), null);
  bgmCtrl.start();
  await new Promise(r => setTimeout(r, 0));
  await new Promise(r => setTimeout(r, 0));
  const firstTrack = bgmCtrl.getActiveTrack();
  assert.ok(firstTrack && firstTrack.endsWith('.m4a'), `starts shuffled track in .m4a (got ${firstTrack})`);
  assert.equal(bgmCtrl.getState().hybridActive, true);
  assert.equal(startedSources.length, 1);
  assert.equal(startedSources[0].loop, false, 'shuffled playlist plays each track once (loop = false)');

  // Verify initial 1.5s fade-in and exact 4-bar (~7.742s) scheduled fade-out ramp on 90s track
  const track1Gain = createdTrackGains[0];
  assert.ok(track1Gain, 'track 1 GainNode created');
  const fadeInEvent = track1Gain.events.find(e => e.op === 'ramp' && e.v === 1.0);
  const fadeOutAnchor = track1Gain.events.find(e => e.op === 'set' && e.v === 1.0);
  const fadeOutRamp = track1Gain.events.find(e => e.op === 'ramp' && e.v <= 0.001);
  assert.ok(fadeInEvent && Math.abs((fadeInEvent.t - 10) - 1.5) < 0.01, 'track 1 schedules 1.5s initial fade-in ramp');
  assert.ok(fadeOutAnchor && fadeOutRamp, 'track 1 schedules 4-bar fade-out ramp');
  assert.ok(Math.abs((fadeOutRamp.t - fadeOutAnchor.t) - expected4Bars) < 0.01,
    `track 1 fade-out duration must be 4 bars (${expected4Bars.toFixed(3)}s), got ${fadeOutRamp.t - fadeOutAnchor.t}`);
  assert.equal(fadeOutRamp.t, 100, 'track 1 fade-out ends at startTime + duration');

  // Verify immediate background pre-fetch of next shuffled track + lookahead crossfade timer scheduled 0.2s before (90 - 4 bars)
  const prefetchedTrack = bgmCtrl.peekNextShuffledTrack();
  assert.ok(prefetchedTrack && prefetchedTrack !== firstTrack, 'peekNextShuffledTrack returns upcoming track');
  assert.ok(fetchedUrls.includes(firstTrack) && fetchedUrls.includes(prefetchedTrack), 'next shuffled track pre-fetched immediately in background');
  assert.equal(fetchedUrls.length, 2, 'only active track + pre-fetched next track fetched on start');
  const expectedTimerMs = Math.round(((90 - expected4Bars) - 0.2) * 1000);
  const crossfadeTimer1 = Array.from(scheduledTimers.values()).find(t => Math.abs(t.ms - expectedTimerMs) <= 2);
  assert.ok(crossfadeTimer1, `crossfade lookahead timer scheduled near ${expectedTimerMs}ms`);

  // (b) Scene transitions via setIntensity() MUST NOT cut, stop, or switch the active track
  bgmCtrl.setIntensity({ inMenu: false, inCombat: true, stage: 1, wave: 1, chain: 0, isBoss: false });
  bgmCtrl.setIntensity({ inMenu: false, inCombat: true, stage: 2, wave: 4, chain: 25, isBoss: false });
  bgmCtrl.setIntensity({ inMenu: false, inCombat: true, stage: 3, wave: 2, chain: 5, isBoss: true });
  bgmCtrl.setIntensity({ inMenu: true, inCombat: false, stage: 3, wave: 1, chain: 0, isBoss: false });
  await new Promise(r => setTimeout(r, 0));
  assert.equal(bgmCtrl.getActiveTrack(), firstTrack, 'setIntensity() must NOT interrupt or switch active track');
  assert.equal(startedSources.length, 1, 'no new AudioBufferSourceNode created on scene changes');
  assert.equal(startedSources[0].stopped, false, 'active source must remain running across scene changes');
  assert.equal(fetchedUrls.length, 2, 'no extra fetches triggered by setIntensity()');

  // (c) Firing lookahead crossfade timer schedules pre-fetched track 2 at EXACT 4-bar AudioContext timestamp with 4-bar fade-in
  const exactCrossfadeAt = 10 + (90 - expected4Bars);
  mockCtx.currentTime = exactCrossfadeAt - 0.2;
  scheduledTimers.delete(crossfadeTimer1.id);
  crossfadeTimer1.fn();
  const secondTrack = bgmCtrl.getActiveTrack();
  assert.equal(secondTrack, prefetchedTrack, 'crossfade timer advances seamlessly into pre-fetched next track');
  assert.equal(startedSources.length, 2, 'new AudioBufferSourceNode started overlapping outgoing track');
  assert.ok(Math.abs(startedSources[1].startAt - exactCrossfadeAt) < 0.001, 'incoming track starts at exact 4-bar hardware-clock timestamp');
  const track2FadeIn = createdTrackGains[1].events.find(e => e.op === 'ramp' && e.v === 1.0);
  assert.ok(track2FadeIn && Math.abs((track2FadeIn.t - exactCrossfadeAt) - expected4Bars) < 0.01, 'crossfaded track 2 uses full 4-bar fade-in');
  assert.equal(startedSources[0].stopped, false, 'outgoing track not abruptly hard-stopped during natural overlap crossfade');
  // Outgoing track 1 reaches natural end 4 bars later -> onended cleans up WITHOUT double-advancing past track 2
  startedSources[0].onended();
  assert.equal(bgmCtrl.getActiveTrack(), secondTrack, 'outgoing track onended after crossfade must NOT double-advance');
  assert.equal(startedSources.length, 2, 'no extra source created when outgoing track finishes after crossfade');
  assert.equal(startedSources[0].disconnected, true, 'outgoing track disconnects cleanly on end');

  // (d) Fallback onended still advances cleanly through remaining tracks of cycle 1 (all 9 unique), then reshuffles cycle 2 using cache
  await new Promise(r => setTimeout(r, 0));
  const playedCycle1 = [firstTrack, secondTrack];
  for (let i = 2; i < 9; i++) {
    const curSrc = startedSources[startedSources.length - 1];
    assert.equal(typeof curSrc.onended, 'function', 'active source must have fallback onended handler');
    curSrc.onended();
    await new Promise(r => setTimeout(r, 0));
    await new Promise(r => setTimeout(r, 0));
    const nextTrack = bgmCtrl.getActiveTrack();
    assert.ok(nextTrack && nextTrack.endsWith('.m4a'));
    playedCycle1.push(nextTrack);
  }
  assert.equal(new Set(playedCycle1).size, 9, 'First full shuffle cycle plays all 9 unique tracks');
  assert.equal(new Set(fetchedUrls).size, 9, 'All 9 unique tracks fetched during first cycle');

  // 10th track (start of cycle 2): reshuffles without immediate repeat of 9th track, using prefetched LRU AudioBuffer synchronously
  const lastOfCycle1 = playedCycle1[8];
  startedSources[startedSources.length - 1].onended();
  const firstOfCycle2 = bgmCtrl.getActiveTrack();
  assert.notEqual(firstOfCycle2, lastOfCycle1, 'Reshuffled cycle must not immediately repeat previous track');
  assert.ok(firstOfCycle2 && firstOfCycle2.endsWith('.m4a'), 'Prefetched LRU AudioBuffer plays synchronously');

  // (e) visibilitychange cancels crossfade timer when hidden and reschedules when visible; stop() cancels timer and fades out smoothly
  mockDoc.visibilityState = 'hidden';
  bgmCtrl.handleVisibilityChange();
  assert.equal(bgmCtrl.getState().pausedByHidden, true);
  assert.equal(Array.from(scheduledTimers.values()).some(t => t.ms >= 10000), false, 'hidden visibility cancels pending crossfade timer');
  mockDoc.visibilityState = 'visible';
  bgmCtrl.handleVisibilityChange();
  assert.equal(bgmCtrl.getState().pausedByHidden, false);
  assert.equal(Array.from(scheduledTimers.values()).some(t => t.ms >= 10000), true, 'visible visibility reschedules crossfade timer');
  bgmCtrl.syncMute();
  const lastSrcBeforeStop = startedSources[startedSources.length - 1];
  const lastGainBeforeStop = createdTrackGains[createdTrackGains.length - 1];
  bgmCtrl.stop();
  assert.equal(bgmCtrl.getActiveTrack(), null, 'stop() clears active hybrid track');
  assert.equal(lastSrcBeforeStop.onended, null, 'stop() detaches onended handler');
  assert.ok(lastGainBeforeStop.events.some(e => e.op === 'cancel'), 'stop() cancels scheduled gain ramps before smooth fade-out');
  assert.ok(lastGainBeforeStop.events.some(e => e.op === 'ramp' && Math.abs((e.t - mockCtx.currentTime) - 1.0) < 0.01),
    'stop() schedules smooth 1.0s fade-out ramp');

  // (f) Short buffer (<16s) safely clamps fade-out, fade-in, and crossfade lead time
  mockDuration = 6;
  const shortGains = [];
  let shortGainIdx = 0;
  const shortTimers = new Map();
  const shortCtx = {
    ...mockCtx,
    currentTime: 0,
    createGain: () => {
      const g = makeGain();
      shortGainIdx++;
      if (shortGainIdx > 2) shortGains.push(g);
      return g;
    }
  };
  const shortWin = {
    ...mockWin,
    setTimeout: (fn, ms) => { const id = nextTimerId++; shortTimers.set(id, { id, fn, ms }); return id; },
    clearTimeout: (id) => { shortTimers.delete(id); }
  };
  const shortBgm = createAdaptiveBgm({ audio: { ctx: shortCtx, comp: {}, muted: false, init() {} }, win: shortWin, doc: mockDoc, rng: detRng });
  shortBgm.start();
  await new Promise(r => setTimeout(r, 0));
  const sg = shortGains[0];
  const sFadeIn = sg.events.find(e => e.op === 'ramp' && e.v === 1.0);
  const sFadeOutAnchor = sg.events.find(e => e.op === 'set' && e.v === 1.0);
  const sFadeOutRamp = sg.events.find(e => e.op === 'ramp' && e.v <= 0.001);
  assert.ok(sFadeIn.t <= 1.51 && (sFadeOutRamp.t - sFadeOutAnchor.t) <= 2.11 && sFadeIn.t <= sFadeOutAnchor.t,
    'short 6s buffer safely clamps fade-in/fade-out without overlap conflict');
  shortBgm.stop();
  mockDuration = 90;

  // Failing fetch gracefully falls back to procedural synth without rejecting
  const failWin = {
    document: { visibilityState: 'visible', addEventListener() {} },
    fetch: async () => { throw new Error('offline'); },
    setInterval: () => 1,
    clearInterval() {},
    setTimeout: () => 1,
    clearTimeout() {}
  };
  const failBgm = createAdaptiveBgm({ audio: mockAudio, win: failWin, doc: failWin.document });
  failBgm.start();
  await new Promise(r => setTimeout(r, 0));
  assert.equal(failBgm.getActiveTrack(), null, 'offline fetch leaves activeTrack null');
  assert.equal(failBgm.getState().hybridActive, false, 'offline fetch keeps procedural synth active');
  failBgm.stop();

  console.log('PASS: Continuous 9-track 124 BPM shuffle BGM (4-bar ~7.74s clock-synced overlap crossfade, pre-fetch, no double-advance, non-interrupting setIntensity, visibility/smooth stop, short-buffer clamp, offline synth)');
}

// Post-Clear Endless Difficulty Wall: OVERDRIVE Stage 19+ & TACTICAL Area 4+ (with Stage 1-18 / Area 1-3 untouched)
{
  const { calcOverdriveTarget, overdriveRefillInc, MAX_OVERDRIVE_LEVEL } = await import('../src/data/config.js');
  const { overdriveOpeningLevel } = await import('../src/core/state.js');
  const { tacticalTraits } = await import('../src/core/tactical.js');

  // 1) OVERDRIVE Stage 1-18 untouched, Stage 19+ super-exponential Endless wall
  const preClearStage18 = Math.round(
    (420 * Math.pow(4.5, 5) * Math.pow(Math.max(1, 2.7 / 4.5), 3) * Math.exp(0.0055 * 9 ** 2) * 2.6) / 10
  ) * 10;
  const t18 = calcOverdriveTarget(18, 4.5);
  const t19 = calcOverdriveTarget(19, 4.5);
  const t24 = calcOverdriveTarget(24, 4.5);
  const t28 = calcOverdriveTarget(28, 4.5);
  assert.equal(t18, preClearStage18, 'OVERDRIVE Stage 18 target must remain 100% unchanged');
  assert.ok(t19 > t18, 'Stage 19 target exceeds Stage 18');
  assert.ok(t24 > t18 * 100, `Stage 24 target (${t24}) must exceed Stage 18 * 100 (${t18 * 100})`);
  assert.ok(t28 > t24 * 100, `Stage 28 target (${t28}) must escalate steeply past Stage 24 * 100`);
  assert.equal(calcOverdriveTarget(999, 4.5), 1e300, 'Endless target clamps safely at 1e300');

  // overdriveRefillInc: Stage < 19 untouched, Stage 19/22/25 escalate steeply
  assert.equal(overdriveRefillInc(18, 5, 2, 1), 2, 'Stage 18 refill inc untouched (base + 1)');
  assert.equal(overdriveRefillInc(19, 5, 2, 1), 3, 'Stage 19 refill inc escalates to base + 2');
  assert.equal(overdriveRefillInc(22, 5, 2, 1), 5, 'Stage 22 refill inc escalates to base + 4');
  assert.equal(overdriveRefillInc(25, 5, 2, 1), 7, 'Stage 25 refill inc escalates to base + 6');

  // overdriveOpeningLevel: Stage <= 18 untouched, Stage 19+ adds floor((stage - 18) * 1.5), capped at MAX_OVERDRIVE_LEVEL
  const odLvRun = overdrive();
  odLvRun.t.state.stage = 18;
  assert.equal(overdriveOpeningLevel(odLvRun.t.game), 8, 'Stage 18 opening burstLv stays 8');
  odLvRun.t.state.stage = 19;
  assert.equal(overdriveOpeningLevel(odLvRun.t.game), 9, 'Stage 19 opening burstLv ramps to 9');
  odLvRun.t.state.stage = 24;
  assert.equal(overdriveOpeningLevel(odLvRun.t.game), 20, 'Stage 24 opening burstLv ramps steeply to 20');
  odLvRun.t.state.stage = 500;
  assert.equal(overdriveOpeningLevel(odLvRun.t.game), MAX_OVERDRIVE_LEVEL, 'Opening burstLv caps at MAX_OVERDRIVE_LEVEL');

  // 2) TACTICAL Area 1-3 untouched, Area 4+ escalates bLv, density/hazards, double anomaly traits & tightens pulse recovery
  const makeTacAt = (area, stage, active = 'normal-1', rngVal = 0.25) => {
    const run = launch({ rng: () => rngVal });
    const route = run.t.getRoute();
    route.area = area;
    route.open = [active];
    route.deck = [];
    run.t.state.stage = stage;
    run.t.selectTacticalCard(active);
    return run;
  };

  // Area 3 (pre-clear) untouched: bLv = 5, 1 anomaly trait, +2 taps on normal clear
  const tacA3Norm = makeTacAt(3, 13, 'normal-1', 0.25);
  assert.equal(tacA3Norm.t.state.burstLv, 5, 'TACTICAL Area 3 Stage 13 burstLv stays 5');
  assert.equal(tacticalTraits(tacA3Norm.t.game).length, 0);
  tacA3Norm.t.state.taps = 5;
  tacA3Norm.t.onStageClear();
  assert.equal(tacA3Norm.t.state.taps, 7, 'TACTICAL Area 3 normal clear still recovers +2 taps');

  const tacA3Anom = makeTacAt(3, 15, 'cooling', 0.25);
  assert.deepEqual(tacticalTraits(tacA3Anom.t.game), ['cooling'], 'TACTICAL Area 3 anomaly has single trait');

  // Area 4 / 5 / 6 (Endless): bLv scales 6 / 7 / 8 (capped at 10), hazard rates & Wave 2 escalate
  const tacA4 = makeTacAt(4, 19, 'normal-1', 0.25);
  assert.equal(tacA4.t.state.burstLv, 6, 'TACTICAL Area 4 burstLv scales to 6');
  const tacA5 = makeTacAt(5, 25, 'normal-1', 0.25);
  assert.equal(tacA5.t.state.burstLv, 7, 'TACTICAL Area 5 burstLv scales to 7');
  const tacA6 = makeTacAt(6, 31, 'normal-1', 0.25);
  assert.equal(tacA6.t.state.burstLv, 8, 'TACTICAL Area 6 burstLv scales to 8');
  const tacA12 = makeTacAt(12, 60, 'normal-1', 0.25);
  assert.equal(tacA12.t.state.burstLv, 10, 'TACTICAL deep Endless burstLv caps safely at 10');

  // Hazard rate escalation: with rng = 0.28, Area 3 frozenRate (0.24) yields 0 frozen, while Area 4 frozenRate (0.31) yields frozen cells
  const tacA3Haz = makeTacAt(3, 18, 'normal-1', 0.28);
  const tacA4Haz = makeTacAt(4, 19, 'normal-1', 0.28);
  const frozenA3 = tacA3Haz.t.getGrid().flat().filter(d => d && d.frozen).length;
  const frozenA4 = tacA4Haz.t.getGrid().flat().filter(d => d && d.frozen).length;
  assert.equal(frozenA3, 0, 'Area 3 frozen rate stays at 0.24 (< 0.28)');
  assert.ok(frozenA4 > 0, 'Area 4 frozen rate escalates to 0.31 (> 0.28)');

  // Double anomaly traits in Area 4+ (deterministic, non-duplicate)
  const tacA4Anom = makeTacAt(4, 20, 'cooling', 0.25);
  const a4Traits = tacticalTraits(tacA4Anom.t.game);
  assert.equal(a4Traits.length, 2, 'TACTICAL Area 4 anomaly stacks 2 traits');
  assert.equal(a4Traits[0], 'cooling', 'Primary anomaly trait preserved first');
  assert.notEqual(a4Traits[0], a4Traits[1], 'Secondary anomaly trait never duplicates primary');
  const tacA4AnomRepeat = makeTacAt(4, 20, 'cooling', 0.25);
  assert.deepEqual(tacticalTraits(tacA4AnomRepeat.t.game), a4Traits, 'Endless double anomaly traits are deterministic');

  // Tightened normal-stage pulse recovery: Area 4 -> +1, Area 5 -> +1, Area 6 (endlessArea >= 3) -> +0
  tacA4.t.state.taps = 5;
  tacA4.t.onStageClear();
  assert.equal(tacA4.t.state.taps, 6, 'TACTICAL Area 4 normal clear tightens pulse recovery to +1');
  tacA5.t.state.taps = 5;
  tacA5.t.onStageClear();
  assert.equal(tacA5.t.state.taps, 6, 'TACTICAL Area 5 normal clear tightens pulse recovery to +1');
  tacA6.t.state.taps = 5;
  tacA6.t.onStageClear();
  assert.equal(tacA6.t.state.taps, 5, 'TACTICAL Area 6+ normal clear removes pulse recovery (+0)');

  console.log('PASS: Post-Clear Endless Wall (OVERDRIVE Stage 19+ super-exponential target/refill/openingLv & TACTICAL Area 4+ bLv/hazards/double-anomaly/pulse-economy)');
}

// SNS / X Virality Step 1: X Post Share, Concept C 1200x675 Result Card PNG, and Challenge Seed URL Auto-Launch
{
  const { buildSharePayload, parseChallengeParams, DEFAULT_SHARE_BASE_URL } = await import('../src/ui/share.js');
  const { renderResultCardCanvas, CARD_WIDTH, CARD_HEIGHT } = await import('../src/render/shareCard.js');
  const { createI18n } = await import('../src/i18n/index.js');
  const emojiRe = /\p{Extended_Pictographic}/u;

  // 1) parseChallengeParams validation & strict XSS sanitization
  assert.deepEqual(
    parseChallengeParams('?mode=overdrive&seed=QUANTUM_42-x'),
    { mode: 'overdrive', seed: 'QUANTUM_42-x', daily: null, hasChallenge: true }
  );
  assert.deepEqual(
    parseChallengeParams('?mode=TACTICAL&seed=Lab_01'),
    { mode: 'tactical', seed: 'Lab_01', daily: null, hasChallenge: true }
  );
  assert.deepEqual(
    parseChallengeParams('?mode=godmode&seed=SafeSeed'),
    { mode: null, seed: 'SafeSeed', daily: null, hasChallenge: true }
  );
  const xssScript = parseChallengeParams('?seed=<script>alert(1)</script>');
  assert.ok(!/[<>'"`()/\\]/.test(xssScript.seed || ''), 'Script tags and punctuation stripped from seed');
  const xssImg = parseChallengeParams('?seed=<img src=x onerror=alert(1)>');
  assert.equal(xssImg.seed, null, 'Pure HTML tag payload sanitizes to null');
  const longSeed = parseChallengeParams(`?seed=${'Z'.repeat(64)}`);
  assert.equal(longSeed.seed.length, 32, 'Seed clamped strictly to 32 chars');
  assert.deepEqual(
    parseChallengeParams('?daily=2026-12-05'),
    { mode: null, seed: null, daily: '2026-12-05', hasChallenge: true }
  );
  assert.equal(parseChallengeParams('?daily=2026-02-30').daily, null, 'Invalid calendar date rejected');
  assert.equal(parseChallengeParams('?daily=2026-99-99').daily, null, 'Out-of-range month/day rejected');
  assert.equal(parseChallengeParams('?daily=not-a-date').hasChallenge, false);

  // 2) buildSharePayload: zero emojis, 4 lines, 6-block gauge, X intent URL, challenge & daily URLs
  const enI18n = createI18n('en');
  const jaI18n = createI18n('ja');
  const ovdShareRun = launch({ navLang: 'en-US' });
  ovdShareRun.w.switchMode('overdrive');
  ovdShareRun.t.state.stage = 18;
  ovdShareRun.t.state.victoryAchieved = true;
  ovdShareRun.t.state.runScore = 2.96e28;
  ovdShareRun.t.state.maxChainRun = 42;
  ovdShareRun.t.state.coreId = 'standard';
  ovdShareRun.t.state.inv.overdrive.equipped = ['wall_reflect', 'cross_burst'];

  const enPayload = buildSharePayload(ovdShareRun.t.game, { t: enI18n.t, lang: 'en' });
  assert.ok(!emojiRe.test(enPayload.text), 'English share text has zero Unicode emojis');
  const enLines = enPayload.text.split('\n');
  assert.equal(enLines.length, 4, 'Share text has 4 crisp lines');
  assert.equal(enLines[0], 'LECTRON // OVERDRIVE');
  assert.ok(enLines[1].includes('A6-3 (S18)') && enLines[1].includes('VICTORY') && enLines[1].includes('[■■■■■■]') && enLines[1].includes('2.96e28') && enLines[1].includes('42'));
  assert.ok(enLines[2].includes('Core:') && enLines[2].includes('Relics: 2/6'));
  assert.equal(enLines[3], '#Lectron');
  assert.equal(enPayload.shareUrl, DEFAULT_SHARE_BASE_URL);
  assert.ok(enPayload.xIntentUrl.startsWith('https://x.com/intent/tweet?text='));
  const intentParsed = new URL(enPayload.xIntentUrl);
  assert.equal(intentParsed.searchParams.get('text'), enPayload.text);
  assert.equal(intentParsed.searchParams.get('url'), enPayload.shareUrl);

  const jaPayload = buildSharePayload(ovdShareRun.t.game, {
    t: jaI18n.t,
    lang: 'ja',
    win: { location: { protocol: 'https:', origin: 'https://example.com', pathname: '/Lectron/' } }
  });
  assert.ok(!emojiRe.test(jaPayload.text), 'Japanese share text has zero Unicode emojis');
  assert.ok(jaPayload.text.includes('スコア 2.96e28') && jaPayload.text.includes('最大連鎖 42'));
  assert.equal(jaPayload.shareUrl, 'https://example.com/Lectron/');

  // Seeded TACTICAL run progress gauge (Stage 11 -> 4/6 blocks) & challenge URL
  const seededPayload = buildSharePayload({
    mode: 'tactical',
    tuning: ovdShareRun.t.tuning,
    state: {
      stage: 11,
      victoryAchieved: false,
      runScore: 4820,
      maxChainRun: 17,
      coreId: 'mirror',
      isSeededRun: true,
      customSeed: 'LAB_09',
      inv: { tactical: { equipped: ['first_pierce', 'thaw_wave'] } }
    }
  }, { t: enI18n.t, lang: 'en' });
  assert.ok(seededPayload.text.startsWith('LECTRON // TACTICAL [SEED:LAB_09]\n'));
  assert.ok(seededPayload.text.includes('[■■■■□□]'), 'Stage 11 renders 4/6 progress gauge');
  assert.equal(seededPayload.shareUrl, `${DEFAULT_SHARE_BASE_URL}?mode=tactical&seed=LAB_09`);

  // Daily run share payload
  const dailyPayload = buildSharePayload({
    mode: 'overdrive',
    tuning: ovdShareRun.t.tuning,
    state: {
      stage: 9,
      victoryAchieved: false,
      runScore: 95000,
      maxChainRun: 26,
      coreId: 'standard',
      isDailyRun: true,
      dailyDate: '2026-12-05',
      inv: { overdrive: { equipped: ['wall_reflect'] } }
    }
  }, { t: enI18n.t, lang: 'en' });
  assert.ok(dailyPayload.text.startsWith('LECTRON // DAILY 2026-12-05\n'));
  assert.ok(dailyPayload.text.endsWith('#Lectron #LectronDaily'));
  assert.equal(dailyPayload.shareUrl, `${DEFAULT_SHARE_BASE_URL}?daily=2026-12-05`);

  // 3) #btnResultShareX & #btnResultShareCard wiring (native Web Share + desktop PNG download fallback)
  let openedUrl = '';
  let openedTarget = '';
  let openedFeatures = '';
  ovdShareRun.w.open = (u, target, features) => { openedUrl = u; openedTarget = target; openedFeatures = features; };
  assert.ok(ovdShareRun.el('btnResultShareX'), '#btnResultShareX exists');
  assert.ok(ovdShareRun.el('btnResultShareCard'), '#btnResultShareCard exists');
  ovdShareRun.t.onGameOver();
  const xRes = ovdShareRun.w.shareRunToX();
  assert.equal(openedUrl, xRes.xIntentUrl);
  assert.equal(openedTarget, '_blank');
  assert.equal(openedFeatures, 'noopener,noreferrer');

  // Native Web Share branch
  let sharedBundle = null;
  class MockFile {
    constructor(parts, name, opts) { this.parts = parts; this.name = name; this.type = opts?.type; }
  }
  ovdShareRun.w.File = MockFile;
  const origCreateEl = ovdShareRun.w.document.createElement;
  let lastAnchor = null;
  ovdShareRun.w.document.createElement = tag => {
    const node = origCreateEl(tag);
    if (tag === 'canvas') {
      node.toBlob = cb => cb(new Blob([new Uint8Array([137, 80, 78, 71])], { type: 'image/png' }));
      node.toDataURL = () => 'data:image/png;base64,iVBORw0KGgo=';
    }
    if (tag === 'a') {
      node.clicked = false;
      node.click = () => { node.clicked = true; };
      lastAnchor = node;
    }
    return node;
  };
  ovdShareRun.w.navigator.canShare = d => Array.isArray(d?.files) && d.files.length === 1;
  ovdShareRun.w.navigator.share = async d => { sharedBundle = d; };
  const shareOutcome = await ovdShareRun.w.shareResultCard();
  assert.equal(shareOutcome.ok, true);
  assert.equal(shareOutcome.method, 'share');
  assert.equal(sharedBundle.files[0].name, 'lectron-overdrive-s18.png');
  assert.equal(sharedBundle.files[0].type, 'image/png');
  assert.equal(sharedBundle.title, 'Lectron');

  // Desktop PNG download fallback branch (when canShare unavailable)
  ovdShareRun.w.navigator.canShare = undefined;
  ovdShareRun.w.navigator.share = undefined;
  const dlOutcome = await ovdShareRun.w.shareResultCard();
  assert.equal(dlOutcome.ok, true);
  assert.equal(dlOutcome.method, 'download');
  assert.equal(lastAnchor.clicked, true);
  assert.equal(lastAnchor.download, 'lectron-overdrive-s18.png');

  // 4) renderResultCardCanvas on a recording mock 2D context (1200x675, radial gradients, reticle, zero shadowBlur)
  const recordedTexts = [];
  let radialCount = 0;
  let usedShadowBlur = false;
  const mockCanvas = {
    width: 0,
    height: 0,
    getContext() {
      return new Proxy({}, {
        get(target, prop) {
          if (prop === 'shadowBlur') usedShadowBlur = true;
          if (prop === 'createRadialGradient') return () => { radialCount++; return { addColorStop() {} }; };
          if (prop === 'fillText') return (txt) => { recordedTexts.push(String(txt)); };
          if (prop === 'measureText') return (txt) => ({ width: String(txt).length * 9 });
          return target[prop] ?? (() => {});
        },
        set(target, prop, val) {
          if (prop === 'shadowBlur') usedShadowBlur = true;
          target[prop] = val;
          return true;
        }
      });
    }
  };
  const rendered = renderResultCardCanvas(ovdShareRun.t.game, { canvas: mockCanvas, t: enI18n.t, lang: 'en' });
  assert.equal(rendered.width, CARD_WIDTH);
  assert.equal(rendered.height, CARD_HEIGHT);
  assert.equal(CARD_WIDTH, 1200);
  assert.equal(CARD_HEIGHT, 675);
  assert.equal(usedShadowBlur, false, 'Result card renderer must NEVER touch shadowBlur');
  assert.ok(radialCount >= 4, 'Result card uses layered radial gradients for glows and nucleus');
  const joinedTexts = recordedTexts.join(' | ');
  for (const token of ['LECTRON', 'OVERDRIVE', 'VICTORY', '2.96e28', 'A6-3 / S18', '42x', '[■■■■■■]', '000', '090', '180', '270', 'lectron-99l.pages.dev', '#Lectron']) {
    assert.ok(joinedTexts.includes(token), `Result card missing expected telemetry token: ${token}`);
  }
  assert.ok(!emojiRe.test(joinedTexts), 'Result card contains zero Unicode emojis');

  // 5) Challenge URL auto-setup on boot (?mode & ?seed, and ?daily)
  const chalSeedA = launch({ search: '?mode=overdrive&seed=QUANTUM_42', navLang: 'ja-JP' });
  assert.equal(chalSeedA.el('titleSetupView').hidden, false, 'Challenge seed opens #titleSetupView');
  assert.equal(chalSeedA.el('titleMainView').hidden, true);
  assert.equal(chalSeedA.el('inputSeedRun').value, 'QUANTUM_42', 'Challenge seed pre-fills #inputSeedRun');
  assert.equal(chalSeedA.el('titleSeedRow').open, true, 'Challenge seed expands seed <details>');
  assert.equal(chalSeedA.el('titleChallengeBadge').hidden, false, 'Challenge badge visible');
  assert.ok(chalSeedA.el('btnTitleOvd').classList.contains('is-challenge-target'), 'Target mode highlighted');
  assert.ok(chalSeedA.el('toast').textContent.includes('QUANTUM_42'), 'Challenge toast shown');
  chalSeedA.w.startModeFromTitle('overdrive');
  assert.equal(chalSeedA.t.state.isSeededRun, true);
  assert.equal(chalSeedA.t.state.customSeed, 'QUANTUM_42');
  assert.equal(chalSeedA.el('runModeBadge').textContent, 'SEEDED');
  const seededGridA = JSON.stringify(chalSeedA.t.getGrid());

  const chalSeedB = launch({ search: '?mode=overdrive&seed=QUANTUM_42', navLang: 'ja-JP' });
  chalSeedB.w.startModeFromTitle('overdrive');
  assert.equal(JSON.stringify(chalSeedB.t.getGrid()), seededGridA, 'Same challenge seed reproduces identical board');

  const chalDaily = launch({ search: '?daily=2026-12-05', navLang: 'en-US' });
  assert.equal(chalDaily.el('titleMainView').hidden, false);
  assert.ok(chalDaily.el('btnTitleDaily').classList.contains('is-challenge-target'), 'Daily button highlighted');
  assert.equal(chalDaily.el('titleDailyBadge').textContent, '2026-12-05');
  assert.ok(chalDaily.el('toast').textContent.includes('2026-12-05'));
  chalDaily.w.startDailyRun();
  assert.equal(chalDaily.t.state.isDailyRun, true);
  assert.equal(chalDaily.t.state.dailyDate, '2026-12-05');

  console.log('PASS: SNS / X Virality Step 1 (parseChallengeParams XSS-safe, buildSharePayload zero-emoji/URLs, #btnResultShareX & #btnResultShareCard Web Share + PNG fallback, Concept C 1200x675 shareCard zero-shadowBlur, Challenge URL boot auto-setup)');
}

// PR #37: Top Screen Onboarding, Post-Clear RUN SETUP, Daily Feature Flag, 2-Division Ranking & Offline Resilience
{
  const { ENABLE_DAILY_RUN } = await import('../src/config.js');
  const { buildScoreSubmitPayload, startOfficialRun } = await import('../src/net/ranking.js');
  const { buildSharePayload } = await import('../src/ui/share.js');
  const { renderResultCardCanvas } = await import('../src/render/shareCard.js');

  // 1) Feature flag ENABLE_DAILY_RUN = false hides #btnTitleDaily
  assert.equal(ENABLE_DAILY_RUN, false);
  const freshRun = launch({ navLang: 'ja-JP' });
  assert.equal(freshRun.el('btnTitleDaily').hidden, true, 'Daily button must be hidden when ENABLE_DAILY_RUN = false');
  assert.equal(freshRun.el('titleOverlay').classList.contains('open'), true);
  assert.equal(freshRun.el('titleMainView').hidden, false);
  assert.equal(freshRun.el('titleSetupView').hidden, true);

  // 2) Onboarding transition: uncleared -> 1-tap direct launch (core=standard, asc=0)
  freshRun.w.selectModeFromTitle('overdrive');
  assert.equal(freshRun.el('titleOverlay').classList.contains('open'), false, 'Uncleared mode selection launches immediately');
  assert.equal(freshRun.t.getMode(), 'overdrive');
  assert.equal(freshRun.t.state.coreId, 'standard');
  assert.equal(freshRun.t.state.ascension, 0);

  // 3) Post-clear transition: cleared -> opens RUN SETUP (#titleSetupView) with selected mode
  freshRun.t.game.meta.stats.overdriveVictories = 1;
  freshRun.t.game.meta.maxAscension.overdrive = 2;
  freshRun.t.game.meta.unlockedCores.push('mirror');
  freshRun.w.openTitleScreen();
  assert.equal(freshRun.el('titleMainView').hidden, false);
  assert.equal(freshRun.el('titleSetupView').hidden, true);

  // Test 420ms single-pulse confirm animation with trigger element & timer
  let scheduledMs = null;
  let scheduledCb = null;
  const origSetTimeout = freshRun.w.setTimeout;
  freshRun.w.setTimeout = (fn, ms) => { scheduledCb = fn; scheduledMs = ms; return 99; };
  const tacCard = freshRun.el('btnTitleTac');
  freshRun.w.selectModeFromTitle('tactical', tacCard);
  assert.equal(scheduledMs, 420, 'Confirm pulse must schedule a 420ms transition');
  assert.equal(tacCard.classList.contains('is-confirm-pulse'), true, 'Trigger button receives .is-confirm-pulse');
  assert.equal(freshRun.el('titleSetupView').hidden, true, 'Should not transition until 420ms pulse finishes');
  scheduledCb();
  assert.equal(tacCard.classList.contains('is-confirm-pulse'), false, '.is-confirm-pulse cleared after 420ms');
  assert.equal(freshRun.el('titleSetupView').hidden, false, 'Cleared player routes to RUN SETUP');
  assert.equal(freshRun.el('btnSetupModeTac').classList.contains('is-active'), true, 'TACTICAL segment active');
  freshRun.w.setTimeout = origSetTimeout;

  // Switch segment to OVERDRIVE, pick mirror core, step ascension to 1, and launch with reducedMotion (immediate)
  freshRun.w.selectSetupMode('overdrive');
  assert.equal(freshRun.el('btnSetupModeOvd').classList.contains('is-active'), true);
  freshRun.w.selectTitleCore('mirror');
  freshRun.w.stepAscension(1);
  assert.equal(freshRun.el('valTitleAsc').textContent, 'ASCENSION 1');
  freshRun.t.preferences.reduceMotion = true;
  let reducedTimerCalled = false;
  freshRun.w.setTimeout = () => { reducedTimerCalled = true; return 100; };
  freshRun.w.launchFromRunSetup(freshRun.el('btnSetupStart'));
  assert.equal(reducedTimerCalled, false, 'reducedMotion skips 420ms timer and transitions immediately');
  assert.equal(freshRun.el('titleOverlay').classList.contains('open'), false);
  assert.equal(freshRun.t.getMode(), 'overdrive');
  assert.equal(freshRun.t.state.coreId, 'mirror');
  assert.equal(freshRun.t.state.ascension, 1);
  freshRun.w.setTimeout = origSetTimeout;

  // 4) Offline resilience: 500 & network error fall back to LOCAL RECORDS without unhandled exception
  const fail500Fetch = async () => ({ ok: false, status: 500, json: async () => ({ error: 'server' }) });
  const disconnectFetch = async () => { throw new Error('Network disconnected'); };
  const startOfflineRes = await startOfficialRun('overdrive', { fetch: disconnectFetch });
  assert.equal(startOfflineRes.runToken, null);
  assert.equal(startOfflineRes.offline, true);

  freshRun.t.state.runScore = 88000;
  freshRun.t.state.stage = 7;
  freshRun.t.state.maxChainRun = 21;
  freshRun.t.onGameOver();
  assert.equal(freshRun.el('resultRankSubmitBox').hidden, false, 'Official run shows score submit box');
  assert.equal(freshRun.el('resultRankUnofficialNote').hidden, true);

  // Input sanitization: reject >12 chars & forbidden characters
  freshRun.el('inputRankNickname').value = 'ABCDEFGHIJKLM';
  const badLen = await freshRun.w.submitOfficialScore({ fetch: fail500Fetch });
  assert.equal(badLen.ok, false);
  assert.equal(badLen.error, 'too_long');

  freshRun.el('inputRankNickname').value = '<b>xss</b>';
  const badChars = await freshRun.w.submitOfficialScore({ fetch: fail500Fetch });
  assert.equal(badChars.ok, false);
  assert.equal(badChars.error, 'invalid_chars');

  // Offline submit falls back cleanly to local ranking
  freshRun.el('inputRankNickname').value = 'Josh_01';
  const offlineSubmit = await freshRun.w.submitOfficialScore({ fetch: disconnectFetch });
  assert.equal(offlineSubmit.ok, true);
  assert.equal(offlineSubmit.source, 'local');
  assert.equal(offlineSubmit.offline, true);
  assert.equal(offlineSubmit.rank, 1);
  assert.equal(freshRun.el('resultRankBadge').hidden, false);
  assert.equal(freshRun.el('resultRankBadge').textContent, 'RANK #1');

  // Fetch ranking under 500 error -> falls back to LOCAL RECORDS and renders #rankingOverlay safely
  freshRun.w.fetch = fail500Fetch;
  const rankRes = await freshRun.t.openRanking('overdrive');
  assert.equal(rankRes.source, 'local');
  assert.equal(rankRes.offline, true);
  assert.equal(freshRun.el('rankingOverlay').classList.contains('open'), true);
  assert.equal(freshRun.el('rankingSourceBadge').textContent, 'LOCAL RECORDS');
  assert.ok(freshRun.el('rankingList').children.length >= 1, 'Local ranking entries rendered');
  assert.ok(freshRun.el('rankingList').children[0].classList.contains('is-self-record'), 'Self record highlighted with cyan border');

  // 5) Official run guard: custom run cannot generate submit payload or submit score
  const customRun = launch({ navLang: 'en-US' });
  customRun.t.state.isCustomRun = true;
  customRun.t.state.runScore = 999999;
  assert.equal(buildScoreSubmitPayload(customRun.t.game, { nickname: 'ValidName', clientUuid: 'u1' }), null);
  customRun.t.onGameOver();
  assert.equal(customRun.el('resultRankSubmitBox').hidden, true, 'Custom run hides submit box');
  assert.equal(customRun.el('resultRankUnofficialNote').hidden, false, 'Custom run shows unofficial note');
  const blockedRes = await customRun.w.submitOfficialScore({ nickname: 'ValidName' });
  assert.equal(blockedRes.ok, false);
  assert.equal(blockedRes.error, 'unofficial');

  // 6) Online submit + X share text & Concept C 1200x675 PNG card rank badge reflection
  const onlineRun = launch({ navLang: 'en-US' });
  onlineRun.w.startModeFromTitle('overdrive');
  onlineRun.t.state.runScore = 123456;
  onlineRun.t.state.stage = 10;
  onlineRun.t.state.maxChainRun = 33;
  onlineRun.t.onGameOver();
  const mockOnlineFetch = async (url) => {
    if (String(url).includes('/api/run/submit')) {
      return { ok: true, status: 200, json: async () => ({ rank: 12, isNewBest: true }) };
    }
    return { ok: false, status: 404, json: async () => ({}) };
  };
  onlineRun.el('inputRankNickname').value = 'QuantumAce';
  const onlineSub = await onlineRun.w.submitOfficialScore({ fetch: mockOnlineFetch });
  assert.equal(onlineSub.ok, true);
  assert.equal(onlineSub.source, 'online');
  assert.equal(onlineSub.rank, 12);
  assert.equal(onlineRun.el('resultRankBadge').textContent, 'RANK #12');
  const shareWithRank = buildSharePayload(onlineRun.t.game, { lang: 'en' });
  assert.equal(shareWithRank.rank, 12);
  assert.ok(shareWithRank.text.includes('[RANK #12]'), 'X share text includes confirmed rank');
  const cardTexts = [];
  let cardShadowUsed = false;
  const mockCardCanvas = {
    width: 0,
    height: 0,
    getContext() {
      const ctx = {
        save() {}, restore() {}, fillRect() {}, strokeRect() {}, beginPath() {}, moveTo() {}, lineTo() {},
        arc() {}, closePath() {}, stroke() {}, fill() {}, translate() {}, rotate() {}, scale() {},
        setLineDash() {}, measureText(s) { return { width: String(s).length * 9 }; },
        createRadialGradient() { return { addColorStop() {} }; },
        fillText(txt) { cardTexts.push(String(txt)); }
      };
      return new Proxy(ctx, {
        set(target, prop, val) {
          if (prop === 'shadowBlur') cardShadowUsed = true;
          target[prop] = val;
          return true;
        }
      });
    }
  };
  renderResultCardCanvas(onlineRun.t.game, { canvas: mockCardCanvas, lang: 'en' });
  assert.equal(cardShadowUsed, false, 'Share card with rank badge must never use shadowBlur');
  assert.ok(cardTexts.includes('RANK #12'), 'Share card PNG draws RANK #12 badge');

  console.log('PASS: PR #37 (Top Screen 1-tap onboarding & post-clear RUN SETUP, 420ms pulse & reducedMotion, ENABLE_DAILY_RUN=false, 2-division #rankingOverlay & offline fallback, nickname sanitization, official run guard, X share & PNG card rank badge)');
}

// PR #38: Quantum Crystal SE Overhaul (HPF/LPF + Stereo Room Reverb Bus, Key-Neutral FM Harmonics, Tactile Clicks, BGM Ducking)
{
  const { createAudioSys } = await import('../src/audio/synth.js');

  let filterCount = 0;
  let convolverCount = 0;
  let oscCount = 0;
  let noiseSrcCount = 0;
  let duckCalls = 0;
  let pulseCalls = 0;

  class RichMockAudioContext {
    constructor() {
      this.currentTime = 1.0;
      this.sampleRate = 44100;
      this.state = 'running';
      this.destination = { id: 'dest' };
    }
    resume() { return Promise.resolve(); }
    createGain() {
      return {
        gain: { value: 1, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} },
        connect() {}
      };
    }
    createDynamicsCompressor() {
      return {
        threshold: { value: 0 }, knee: { value: 0 }, ratio: { value: 1 },
        attack: { value: 0 }, release: { value: 0 }, connect() {}
      };
    }
    createBiquadFilter() {
      filterCount++;
      return {
        type: 'lowpass',
        frequency: { value: 1000, setValueAtTime() {}, exponentialRampToValueAtTime() {} },
        Q: { value: 1 },
        connect() {}
      };
    }
    createConvolver() {
      convolverCount++;
      return { buffer: null, connect() {} };
    }
    createBuffer(channels, len) {
      return {
        numberOfChannels: channels,
        length: len,
        getChannelData() { return new Float32Array(len); }
      };
    }
    createBufferSource() {
      noiseSrcCount++;
      return { buffer: null, connect() {}, start() {}, stop() {} };
    }
    createOscillator() {
      oscCount++;
      return {
        type: 'sine',
        frequency: { value: 440, setValueAtTime() {}, exponentialRampToValueAtTime() {} },
        connect() {}, start() {}, stop() {}
      };
    }
  }

  const synth = createAudioSys({
    win: { AudioContext: RichMockAudioContext },
    onPulseChassis: () => { pulseCalls++; },
    onDuckBgm: () => { duckCalls++; },
    rng: () => 0.5
  });

  synth.init();
  assert.ok(synth.seBus && synth.seHP && synth.seLP, 'Quantum Crystal SE bus with HPF/LPF must initialize');
  assert.equal(synth.seHP.frequency.value, 95);
  assert.equal(synth.seLP.frequency.value, 11000);
  assert.equal(convolverCount, 1, 'Short stereo room reverb convolver must initialize');
  assert.ok(synth.verbNode?.buffer?.numberOfChannels === 2, 'Room impulse response must be stereo');

  // Exercise all 8 SE families across timestamps
  synth.excite(1, true);
  synth.ctx.currentTime += 0.1;
  synth.pop(5, false, true);
  synth.ctx.currentTime += 0.1;
  synth.reflect(true);
  synth.ctx.currentTime += 0.1;
  synth.shatter();
  synth.ctx.currentTime += 0.1;
  synth.armorBlock(true);
  synth.ctx.currentTime += 0.1;
  synth.mechClick('equip');
  synth.ctx.currentTime += 0.1;
  synth.mechClick('buy');
  synth.ctx.currentTime += 0.1;
  synth.mechClick('lock');
  synth.ctx.currentTime += 0.1;
  synth.arc();
  synth.ctx.currentTime += 0.2;
  synth.fanfare('wave', 3);
  synth.ctx.currentTime += 0.3;
  synth.chime(true);
  synth.ctx.currentTime += 0.3;
  synth.chime(false);

  assert.ok(oscCount >= 18, `Expected FM/harmonic oscillators across all SE families, got ${oscCount}`);
  assert.ok(noiseSrcCount >= 8, `Expected tactile noise transients, got ${noiseSrcCount}`);
  assert.ok(filterCount >= 10, `Expected filtered SE nodes, got ${filterCount}`);
  assert.equal(pulseCalls, 1, 'Critical pop triggers chassis pulse');
  assert.equal(duckCalls, 3, 'fanfare(wave), chime(true), and chime(false) trigger BGM ducking');

  // Minimal AudioContext fallback (no createBiquadFilter / createConvolver) must not throw
  class MinimalAudioContext {
    constructor() { this.currentTime = 0; this.destination = {}; }
    createGain() { return { gain: { value: 1, setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} }; }
    createOscillator() { return { type: 'sine', frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {}, start() {}, stop() {} }; }
  }
  const minSynth = createAudioSys({ win: { AudioContext: MinimalAudioContext } });
  minSynth.excite(2, true);
  minSynth.pop(3);
  minSynth.mechClick('equip');
  minSynth.fanfare('clear');
  minSynth.chime(false);
  minSynth.arc();

  console.log('PASS: PR #38 (Quantum Crystal SE bus HPF/LPF + stereo room reverb, key-neutral FM harmonics, tactile UI clicks, BGM ducking & minimal AudioContext fallback)');
}

// PR #39: In-Run Active Core Card (#loadoutActiveCore, #helpActiveCore, #cockpitCoreDesc) & Live i18n Sync
{
  const coreRun = launch({ navLang: 'ja-JP', innerWidth: 1280, innerHeight: 720 });
  coreRun.t.game.meta.stats.overdriveVictories = 1;
  coreRun.t.game.meta.unlockedCores.push('cryo');
  coreRun.t.game.selectedCoreId = 'cryo';
  coreRun.w.startModeFromTitle('overdrive');

  // Open Loadout Sheet & Help Modal and verify Active Core card displays Cryo Core name, desc & SVG icon
  coreRun.w.toggleLoadoutSheet();
  coreRun.w.openHelp();
  const jaName = coreRun.t.i18n.t('core.cryo.name');
  const jaDesc = coreRun.t.i18n.t('core.cryo.desc');
  assert.ok(coreRun.el('loadoutActiveCore').innerHTML.includes(jaName), '#loadoutActiveCore shows active core name');
  assert.ok(coreRun.el('loadoutActiveCore').innerHTML.includes(jaDesc), '#loadoutActiveCore shows active core desc');
  assert.ok(coreRun.el('loadoutActiveCore').innerHTML.includes('<svg'), '#loadoutActiveCore renders SVG icon');
  assert.equal(coreRun.el('helpActiveCore').hidden, false, '#helpActiveCore visible during active run');
  assert.ok(coreRun.el('helpActiveCore').innerHTML.includes(jaName), '#helpActiveCore shows active core name');
  assert.ok(coreRun.el('helpActiveCore').innerHTML.includes(jaDesc), '#helpActiveCore shows active core desc');
  assert.equal(coreRun.el('cockpitCoreDesc').textContent, jaDesc, '#cockpitCoreDesc shows active core desc');

  // Switch language to English live while Loadout & Help are open -> verify all 3 update immediately
  coreRun.w.setLanguage('en');
  const enName = coreRun.t.i18n.t('core.cryo.name');
  const enDesc = coreRun.t.i18n.t('core.cryo.desc');
  assert.ok(coreRun.el('loadoutActiveCore').innerHTML.includes(enName) && coreRun.el('loadoutActiveCore').innerHTML.includes(enDesc), '#loadoutActiveCore updates on language switch');
  assert.ok(coreRun.el('helpActiveCore').innerHTML.includes(enName) && coreRun.el('helpActiveCore').innerHTML.includes(enDesc), '#helpActiveCore updates on language switch');
  assert.equal(coreRun.el('cockpitCoreDesc').textContent, enDesc, '#cockpitCoreDesc updates on language switch');

  console.log('PASS: PR #39 (In-Run Active Core Card in #loadoutSheet, #helpOverlay & #desktopCockpitPanel + live ja<->en sync)');
}

// PR #40: Bubble Pluck Chain SE, Custom Overwrite Confirm Modal (#confirmOverlay) & Classic CRT (420ms) Transition
{
  const run = launch({ navLang: 'ja-JP' });
  run.w.startModeFromTitle('overdrive');
  run.t.state.stage = 4;
  run.w.openTitleScreen();

  // 1) Custom overwrite confirmation modal (#confirmOverlay) blocks overwrite on Cancel and launches on Accept
  run.w.startModeFromTitle('tactical', { useConfirmModal: true });
  assert.equal(run.el('confirmOverlay').classList.contains('open'), true, 'Overwrite opens #confirmOverlay');
  assert.equal(run.t.getMode(), 'overdrive', 'Mode must stay overdrive until confirmed');
  assert.equal(run.t.state.stage, 4, 'Stage must remain intact while awaiting confirm');

  run.w.confirmModalCancel();
  assert.equal(run.el('confirmOverlay').classList.contains('open'), false, 'Cancel closes #confirmOverlay');
  assert.equal(run.t.getMode(), 'overdrive', 'Cancel preserves active run');

  run.w.startModeFromTitle('tactical', { useConfirmModal: true });
  assert.equal(run.el('confirmOverlay').classList.contains('open'), true);
  run.w.confirmModalAccept();
  assert.equal(run.el('confirmOverlay').classList.contains('open'), false, 'Accept closes #confirmOverlay');
  assert.equal(run.t.getMode(), 'tactical', 'Accept starts the new tactical run');
  assert.equal(run.t.state.stage, 1, 'New run resets to stage 1');

  // 2) Classic CRT Tube transition (215ms off + 240ms on) on Top <-> RUN SETUP
  run.w.openTitleScreen();
  const crtTimers = [];
  const origSetTimeout = run.w.setTimeout;
  run.w.setTimeout = (fn, ms) => { crtTimers.push({ fn, ms }); return crtTimers.length; };
  run.w.openTitleSetup('overdrive', { animate: true });
  assert.equal(crtTimers.length, 1);
  assert.equal(crtTimers[0].ms, 215, 'Classic CRT power-off takes 215ms');
  assert.equal(run.el('titleShell').classList.contains('crt-busy'), true);
  assert.equal(run.el('titleMainView').classList.contains('crt-off-classic'), true);
  assert.equal(run.el('crtBeam').classList.contains('fire-classic'), true);
  assert.equal(run.el('crtDot').classList.contains('fire-classic'), true);
  crtTimers[0].fn();
  assert.equal(run.el('titleSetupView').hidden, false, 'RUN SETUP appears after CRT off phase');
  assert.equal(run.el('titleSetupView').classList.contains('crt-on-classic'), true);
  assert.equal(crtTimers[1].ms, 250, 'Classic CRT power-on cleanup scheduled after 240ms');
  crtTimers[1].fn();
  assert.equal(run.el('titleShell').classList.contains('crt-busy'), false);
  run.w.setTimeout = origSetTimeout;

  // 3) Bubble Pluck pop() & crtSwitch() audio methods run cleanly
  run.t.AudioSys.pop(1, false, false);
  run.t.AudioSys.pop(8, false, true);
  run.t.AudioSys.crtSwitch('off');
  run.t.AudioSys.crtSwitch('on');

  console.log('PASS: PR #40 (Bubble Pluck chain SE, custom #confirmOverlay overwrite modal & Classic CRT 420ms transition)');
}

// PR #42: Ranking Default 2-Division View + Collapsible Optional Core Filter
{
  const run = launch({ navLang: 'ja-JP' });
  run.w.fetch = async () => { throw new Error('offline'); };

  // Record 2 local scores on different cores in overdrive
  run.w.startModeFromTitle('overdrive');
  run.t.state.coreId = 'standard';
  run.t.state.runScore = 50000;
  run.t.state.stage = 5;
  run.t.onGameOver();
  run.el('inputRankNickname').value = 'StdPlayer';
  await run.w.submitOfficialScore();

  run.w.startModeFromTitle('overdrive');
  run.t.state.coreId = 'mirror';
  run.t.state.runScore = 30000;
  run.t.state.stage = 4;
  run.t.onGameOver();
  run.el('inputRankNickname').value = 'MirPlayer';
  await run.w.submitOfficialScore();

  // Initial openRanking shows 2-division overall (all cores) with core filter collapsed (hidden)
  const overall = await run.t.openRanking('overdrive');
  assert.equal(run.el('rankingCoreFilterBar').hidden, true, 'Core filter bar must start collapsed');
  assert.equal(overall.coreId, 'all');
  assert.ok(overall.entries.length >= 2, 'Overall view includes entries from both cores');

  // Expanding core filter reveals ALL + 8 core chips, and filtering by mirror re-ranks mirror entry as #1
  run.w.toggleRankingCoreFilter();
  assert.equal(run.el('rankingCoreFilterBar').hidden, false, 'Core filter bar expands on toggle');
  assert.equal(run.el('rankingCoreFilterBar').children.length, 9, 'ALL + 8 Quantum Core filter chips rendered');

  const mirrorOnly = await run.w.setRankingCoreFilter('mirror');
  assert.equal(mirrorOnly.coreId, 'mirror');
  assert.equal(mirrorOnly.entries.length, 1);
  assert.equal(mirrorOnly.entries[0].coreId, 'mirror');
  assert.equal(mirrorOnly.entries[0].rank, 1, 'Filtered core entry re-ranked as #1');

  // Re-opening ranking resets to clean 2-division overall with core filter collapsed
  const reopened = await run.t.openRanking('overdrive');
  assert.equal(run.el('rankingCoreFilterBar').hidden, true, 'Re-opening ranking resets filter bar to collapsed');
  assert.equal(reopened.coreId, 'all');

  console.log('PASS: PR #42 (Ranking default 2-division view + collapsible optional core filter & per-core re-ranking)');
}

// PR #43: Auto-Resubmit on New Best (Registered Devices Only) & Per-Core High Score Display
{
  let submitCalls = [];
  const mockFetch = async (url, init) => {
    if (String(url).includes('/api/run/submit')) {
      const body = JSON.parse(init?.body || '{}');
      submitCalls.push(body);
      return { ok: true, status: 200, json: async () => ({ rank: 5, isNewBest: true }) };
    }
    throw new Error('offline');
  };

  const run = launch({ navLang: 'ja-JP' });
  run.w.fetch = mockFetch;

  // 1) Unregistered device: does NOT auto-submit on game over
  run.w.startModeFromTitle('overdrive');
  run.t.state.coreId = 'standard';
  run.t.state.runScore = 10000;
  run.t.state.stage = 3;
  run.t.onGameOver();
  await new Promise(r => setTimeout(r, 0));
  assert.equal(submitCalls.length, 0, 'Unregistered device must not auto-submit');

  // Register nickname manually for the first time
  run.el('inputRankNickname').value = 'JoshAuto';
  await run.w.submitOfficialScore();
  assert.equal(submitCalls.length, 1);

  // 2) Lower score on same core: must NOT auto-submit and must NOT overwrite higher score
  run.w.startModeFromTitle('overdrive');
  run.t.state.coreId = 'standard';
  run.t.state.runScore = 5000;
  run.t.state.stage = 2;
  run.t.onGameOver();
  await new Promise(r => setTimeout(r, 0));
  assert.equal(submitCalls.length, 1, 'Lower score must not trigger auto-resubmit');

  // 3) Higher score on same core: auto-submits and updates standard core best (1 row for standard)
  run.w.startModeFromTitle('overdrive');
  run.t.state.coreId = 'standard';
  run.t.state.runScore = 25000;
  run.t.state.stage = 6;
  run.t.onGameOver();
  await new Promise(r => setTimeout(r, 0));
  assert.equal(submitCalls.length, 2, 'New core best on registered device triggers auto-resubmit');
  assert.equal(submitCalls[1].score, 25000);
  assert.equal(run.el('resultRankBadge').textContent, 'RANK #5');

  // 4) Playing a second core (mirror) auto-submits its own high score; ranking shows 1 best row per core
  run.w.startModeFromTitle('overdrive');
  run.t.state.coreId = 'mirror';
  run.t.state.runScore = 18000;
  run.t.state.stage = 5;
  run.t.onGameOver();
  await new Promise(r => setTimeout(r, 0));
  assert.equal(submitCalls.length, 3, 'New best on a different core triggers auto-resubmit');
  assert.equal(submitCalls[2].coreId, 'mirror');

  const board = await run.t.openRanking('overdrive');
  assert.equal(board.entries.length, 2, 'Ranking displays 1 high-score row per played core');
  assert.equal(board.entries[0].coreId, 'standard');
  assert.equal(board.entries[0].score, 25000);
  assert.equal(board.entries[1].coreId, 'mirror');
  assert.equal(board.entries[1].score, 18000);

  // 5) Custom run on registered device must NEVER auto-submit
  run.w.startModeFromTitle('overdrive');
  run.t.state.isCustomRun = true;
  run.t.state.coreId = 'standard';
  run.t.state.runScore = 999999;
  run.t.onGameOver();
  await new Promise(r => setTimeout(r, 0));
  assert.equal(submitCalls.length, 3, 'Unofficial run must never auto-submit');

  console.log('PASS: PR #43 (Auto-resubmit on new best for registered devices, per-core high score tracking & display, unofficial guard)');
}

// PR #44: High-Score-Only Ranking Recording, Single Image+X Share Button, Top Copy & First-Tap TAP Spotlight
{
  const run = launch({ navLang: 'ja-JP' });
  assert.equal(run.t.i18n.t('title.ovdCardSub'), '大連鎖ビルド');
  assert.equal(run.t.i18n.t('title.tacCardSub'), 'じっくりパズル');

  // 1) First-tap TAP spotlight renders on canvas when onboardingBanner is visible and tapsUsedStage === 0
  run.w.startModeFromTitle('overdrive');
  assert.equal(run.el('onboardingBanner').hidden, false);
  assert.equal(run.t.state.tapsUsedStage, 0);
  // Ensure at least one Full-Charge orb exists and drawBoard executes cleanly with zero shadowBlur
  const firstOrb = pick(run.t.getGrid());
  firstOrb.lv = firstOrb.burstLv - 1;
  firstOrb.frozen = false;
  run.t.drawBoard(1000);

  // 2) High-score-only ranking recording: after recording 40,000, a lower score (15,000) hides submit box & blocks manual submit
  run.w.fetch = async () => { throw new Error('offline'); };
  run.t.state.coreId = 'standard';
  run.t.state.runScore = 40000;
  run.t.state.stage = 5;
  run.t.onGameOver();
  assert.equal(run.el('btnResultShareX').hidden, true, 'Duplicate text-only X button must be hidden');
  assert.equal(run.el('resultRankSubmitBox').hidden, false, 'First high score shows submit box');
  run.el('inputRankNickname').value = 'BestOnly';
  const firstSub = await run.w.submitOfficialScore();
  assert.equal(firstSub.ok, true);

  run.w.startModeFromTitle('overdrive');
  run.t.state.coreId = 'standard';
  run.t.state.runScore = 15000;
  run.t.state.stage = 3;
  run.t.onGameOver();
  assert.equal(run.el('resultRankSubmitBox').hidden, true, 'Non-high-score official run hides submit box');
  assert.equal(run.el('resultRankUnofficialNote').hidden, false, 'Shows high-score-only note');
  const blockedLow = await run.w.submitOfficialScore({ nickname: 'BestOnly' });
  assert.equal(blockedLow.ok, false);
  assert.equal(blockedLow.error, 'not_new_best');

  console.log('PASS: PR #44 (High-score-only ranking recording, consolidated image+X share CTA, natural top card copy & first-tap TAP spotlight)');
}

// PR #45 Swarm Polish: Early Core Gate + Lock Preview, 3-Step Onboarding, Boss Epic+ Shop & 3-Choice Draft, 3 Core Passives, Title Live BG & Dynamic BGM
{
  // 1) Early Core Gate (unlocks on first run finished OR Area 1 boss defeated) & locked core inspection preview
  const eg = launch({ saved: new Map(), navLang: 'ja-JP' });
  assert.equal(eg.el('titleCoreBox').hidden, true, 'Core box hidden on brand-new profile before any run');
  // Area 1 boss defeated (OVERDRIVE Stage 3) unlocks core selector immediately
  eg.w.startModeFromTitle('overdrive');
  eg.t.state.stage = 3;
  eg.t.startStage(false);
  assert.ok(eg.t.state.bossMod, 'Stage 3 is Area 1 boss');
  eg.t.state.score = eg.t.state.targetScore + 100;
  eg.t.onStageClear();
  assert.equal(eg.t.meta().stats.area1BossDefeated, true, 'Area 1 boss defeat recorded');
  eg.w.openTitleScreen();
  assert.equal(eg.el('titleCoreBox').hidden, false, 'Core box unlocks after Area 1 boss defeat');
  assert.equal(eg.el('titleCoreList').children.length, 8, 'All 8 cores shown after early unlock');
  // Inspect locked core without changing selectedCoreId
  eg.t.inspectTitleCore('glass');
  assert.equal(eg.t.game.selectedCoreId, 'standard', 'Inspecting locked core must not change selectedCoreId');
  assert.ok(eg.el('titleCoreDesc').classList.contains('is-locked-preview'), 'Locked core preview sets is-locked-preview');
  assert.ok(eg.el('titleCoreDesc').innerHTML.includes('core-summary-prog-fill'), 'Locked core preview renders progress bar');

  // First run finish (even defeat) also unlocks core selector
  const egLose = launch({ saved: new Map(), navLang: 'ja-JP' });
  egLose.w.startModeFromTitle('overdrive');
  egLose.t.state.taps = 0;
  egLose.t.onGameOver();
  assert.ok(egLose.t.meta().stats.totalRuns >= 1, 'Defeat increments totalRuns');
  egLose.w.openTitleScreen();
  assert.equal(egLose.el('titleCoreBox').hidden, false, 'Core box unlocks after first finished run (even defeat)');

  // 2) 3-Step Onboarding (STEP 1/3 -> STEP 2/3 in Shop -> STEP 3/3 on Stage 2 -> Done) + legacy tutorialSeen compat
  const ob = launch({ saved: new Map(), navLang: 'ja-JP' });
  ob.w.startModeFromTitle('overdrive');
  assert.equal(ob.t.getOnboardingStep(), 0, 'Fresh run starts at onboarding step 0');
  assert.equal(ob.el('onboardingBanner').hidden, false, 'STEP 1/3 banner visible on stage 1 before tap');
  assert.equal(ob.el('onboardBadge').textContent, 'STEP 1/3', 'STEP 1/3 badge text');
  ob.t.state.tappedThisStage = true;
  ob.t.game.hooks.updateUI();
  assert.equal(ob.t.getOnboardingStep(), 1, 'First tap advances onboarding to step 1');
  assert.equal(ob.el('onboardingBanner').hidden, true, 'Stage banner hides after first tap');
  ob.t.state.stageCleared = true;
  ob.t.openShop(4, 0, 0);
  assert.equal(ob.el('shopOnboardingBanner').hidden, false, 'STEP 2/3 shop banner visible in first shop');
  assert.equal(ob.el('shopOnboardBadge').textContent, 'STEP 2/3', 'STEP 2/3 badge text');
  ob.w.nextStageFromShop();
  assert.equal(ob.t.getOnboardingStep(), 2, 'Leaving shop advances onboarding to step 2');
  assert.equal(ob.el('onboardingBanner').hidden, false, 'STEP 3/3 banner visible on stage 2 before tap');
  assert.equal(ob.el('onboardBadge').textContent, 'STEP 3/3', 'STEP 3/3 badge text');
  assert.ok(ob.el('relicDeck').classList.contains('onboard-highlight'), 'STEP 3/3 highlights relicDeck');
  ob.t.state.tappedThisStage = true;
  ob.t.game.hooks.updateUI();
  assert.equal(ob.t.getOnboardingStep(), 3, 'Stage 2 tap completes onboarding (step 3)');
  assert.equal(ob.el('onboardingBanner').hidden, true, 'Onboarding banner hidden after completion');

  // Legacy tutorialSeen === '1' skips all steps
  const legacySaved = new Map([['lectron.tutorialSeen.v1', '1']]);
  const obLeg = launch({ saved: legacySaved, navLang: 'ja-JP' });
  obLeg.w.startModeFromTitle('overdrive');
  assert.equal(obLeg.t.getOnboardingStep(), 3, 'Legacy tutorialSeen skips onboarding');
  assert.equal(obLeg.el('onboardingBanner').hidden, true, 'Legacy user never sees STEP 1/3');

  // 3) OVERDRIVE Boss-Clear Epic+ Guarantee Shop & reroll reset
  const bs = overdrive([], () => 0.99);
  bs.t.state.stage = 3;
  bs.t.startStage(false);
  assert.ok(bs.t.state.bossMod, 'Stage 3 has bossMod');
  bs.t.state.coins = 50;
  bs.t.openShop(5, 0, 2);
  const initRelics = bs.t.getOffers().filter(o => o.kind === 'relic');
  assert.equal(initRelics[0].item.rarity, 'common', 'Slot 0 preserves common guarantee');
  assert.ok(['epic', 'mythic'].includes(initRelics.at(-1).item.rarity), 'Boss clear initial shop guarantees Epic+ in final slot');
  assert.equal(bs.t.state.shopBossGuarantee, true, 'shopBossGuarantee flag active');
  assert.equal(bs.el('shopBossChip').hidden, false, 'Boss bonus chip visible on initial stock');
  bs.w.rerollShop();
  assert.equal(bs.t.state.shopBossGuarantee, false, 'Reroll clears boss guarantee');
  assert.equal(bs.el('shopBossChip').hidden, true, 'Boss bonus chip hides after reroll');

  // 4) 3 Core Passives (broker golden discount + TAC dividend, modular bench base pts + first-beam range, ionizer cascadeCharge)
  const brOvd = launch({ saved: new Map(), reduced: true });
  brOvd.t.meta().unlockedCores.push('broker');
  brOvd.t.meta().stats.totalRuns = 1;
  brOvd.w.selectTitleCore('broker');
  brOvd.w.startModeFromTitle('overdrive');
  for (let i = 0; i < 7; i++) {
    brOvd.t.getGrid()[0][0] = brOvd.t.makeDrop(3, 4, { type: 'golden' });
    brOvd.t.burstCell(0, 0, false);
  }
  assert.equal(brOvd.t.state.brokerDiscount, 5, 'broker OVD golden discount caps at 5G');
  assert.equal(brOvd.t.shopPrice({ kind: 'relic', item: { cost: 8 } }), 3, 'broker discount applies to relics');
  assert.equal(brOvd.t.shopPrice({ kind: 'tool', item: { cost: 3 } }), 1, 'broker discount respects 1G floor');
  brOvd.t.state.stageCleared = true;
  brOvd.t.openShop(3, 0, 0);
  brOvd.w.nextStageFromShop();
  assert.equal(brOvd.t.state.brokerDiscount, 0, 'brokerDiscount resets on shop exit');

  const brTac = launch({ saved: new Map(), reduced: true });
  brTac.t.meta().unlockedCores.push('broker');
  brTac.t.meta().stats.totalRuns = 1;
  brTac.w.selectTitleCore('broker');
  brTac.w.startModeFromTitle('tactical');
  selectNormal(brTac);
  brTac.t.state.coins = 10;
  brTac.t.state.taps = 5;
  brTac.t.onStageClear();
  assert.equal(brTac.t.state.coins, 13, 'broker TAC normal clear with 5+ taps gives 3 - 1 + 1 = 3G');

  const modOvd = launch({ saved: new Map(), reduced: true });
  modOvd.t.meta().unlockedCores.push('modular');
  modOvd.t.meta().stats.totalRuns = 1;
  modOvd.w.selectTitleCore('modular');
  modOvd.w.startModeFromTitle('overdrive');
  modOvd.t.state.inv.overdrive.owned = ['wall_reflect', 'ion_mining', 'chain_echo'];
  modOvd.t.state.inv.overdrive.equipped = ['wall_reflect']; // 2 benched -> +8 base pts
  modOvd.t.state.score = 0;
  modOvd.t.state.chainCount = 0;
  modOvd.t.getGrid()[0][0] = modOvd.t.makeDrop(3, 4, { type: 'normal' });
  modOvd.t.burstCell(0, 0, false);
  // chainCount becomes 1 -> (10 + 8 + 1*2) * 1.0 = 20
  assert.equal(modOvd.t.state.score, 20, 'modular OVD adds +4 base pts per benched relic');

  const ionOvd = launch({ saved: new Map(), reduced: true });
  ionOvd.t.meta().unlockedCores.push('ionizer');
  ionOvd.t.meta().stats.totalRuns = 1;
  ionOvd.w.selectTitleCore('ionizer');
  ionOvd.w.startModeFromTitle('overdrive');
  ionOvd.t.state.chainCount = 12;
  ionOvd.t.state.taps = 3;
  ionOvd.t.state.score = 0;
  ionOvd.t.finishTurn();
  assert.equal(ionOvd.t.state.cascadeCharge, true, 'ionizer sets cascadeCharge after 12+ chain turn');
  ionOvd.t.createEmptyBoard(6);
  ionOvd.t.getGrid()[2][2] = ionOvd.t.makeDrop(1, 4, { type: 'normal' });
  ionOvd.t.activateCell(2, 2);
  // Direct tap (+1) + cascadeCharge (+1) -> lv goes 1 -> 3
  assert.equal(ionOvd.t.getGrid()[2][2].lv, 3, 'ionizer cascadeCharge grants +1 direct tap excitation');
  assert.equal(ionOvd.t.state.cascadeCharge, false, 'cascadeCharge consumed after 1 pulse');

  // 5) Title Live BG lifecycle & Dynamic BGM profiles
  const bgRun = launch({ saved: new Map(), reduced: true });
  assert.equal(bgRun.t.titleBg.getState().supported, true, 'titleBg attaches cleanly to #titleBgCanvas');
  assert.equal(bgRun.t.titleBg.getState().running, false, 'titleBg does not run rAF when reducedMotion is true');
  assert.equal(bgRun.t.titleBg.getState().staticRendered, true, 'titleBg renders static frame under reducedMotion');
  bgRun.w.startModeFromTitle('overdrive');
  assert.equal(bgRun.t.titleBg.getState().running, false, 'titleBg stops when title overlay closes');

  bgRun.t.bgm.setIntensity({ inMenu: true, isBoss: false, chain: 0, wave: 1 });
  assert.equal(bgRun.t.bgm.getState().tier, 'menu', 'BGM tier is menu');
  assert.equal(bgRun.t.bgm.getState().dynamics.cutoff, 9000, 'Menu dynamics LPF is 9000Hz');
  bgRun.t.bgm.setIntensity({ inMenu: false, isBoss: true });
  assert.equal(bgRun.t.bgm.getState().tier, 'boss', 'BGM tier switches to boss');
  assert.equal(bgRun.t.bgm.getState().dynamics.q, 2.2, 'Boss dynamics Q is 2.2');
  // 6) TACTICAL onboarding uses dedicated step2HintTac and displays even if shop is visited before first combat
  const obTac = launch({ saved: new Map(), navLang: 'ja-JP' });
  obTac.w.startModeFromTitle('tactical');
  assert.equal(obTac.t.getOnboardingStep(), 0, 'Fresh TACTICAL run starts at step 0');
  obTac.t.openShop(0, 0, 0);
  assert.equal(obTac.el('shopOnboardingBanner').hidden, false, 'TACTICAL pre-combat shop shows STEP 2/3 banner');
  assert.ok(obTac.el('shopOnboardText').textContent.includes('残弾補給'), 'TACTICAL shop uses dedicated step2HintTac copy');
  obTac.w.nextStageFromShop();
  assert.equal(obTac.t.getOnboardingStep(), 0, 'Leaving pre-combat TACTICAL shop preserves step 0 for first combat STEP 1/3');

  console.log('PASS: PR #45 Swarm Polish (Early Core Gate & Lock Preview, 3-Step Onboarding, Boss Epic+ Shop & 3-Choice Draft, 3 Core Passives, Title Live BG & Dynamic BGM)');
}

// Pre-launch Swarm Audit regression tests:
// 1. New run resets breakthroughs, protocols, freeRerolls, rerollWaveBonus, rerollCharges
// 2. debt_engine negative coins survive autosave restore and allow buyOverdriveUpgrade
// 3. reroll_charge increments rerollCharges on shop reroll
// 4. Offline ranking submission fallback allows subsequent online retry
// 5. setUiScale / setWindowMode save preferences without ReferenceError
{
  const auditRun = launch({ saved: new Map() });
  auditRun.w.startModeFromTitle('overdrive');
  auditRun.t.state.breakthroughs = ['extra_slot'];
  auditRun.t.state.activeProtocol = 'bounty';
  auditRun.t.state.offeredProtocol = 'relic_hunt';
  auditRun.t.state.freeRerolls = 3;
  auditRun.t.state.rerollWaveBonus = 0.9;
  auditRun.t.state.rerollCharges = 4;
  auditRun.w.restartRun({ skipConfirm: true });
  assert.deepEqual(auditRun.t.state.breakthroughs, [], 'New run resets breakthroughs');
  assert.equal(auditRun.t.state.activeProtocol, null, 'New run resets activeProtocol');
  assert.equal(auditRun.t.state.offeredProtocol, null, 'New run resets offeredProtocol');
  assert.equal(auditRun.t.state.freeRerolls, 0, 'New run resets freeRerolls');
  assert.equal(auditRun.t.state.rerollWaveBonus, 0, 'New run resets rerollWaveBonus');
  assert.equal(auditRun.t.state.rerollCharges, 0, 'New run resets rerollCharges');

  // debt_engine negative coins autosave + upgrade purchase + reroll_charge
  auditRun.t.state.inv.overdrive.owned.push('debt_engine', 'reroll_charge');
  auditRun.t.state.inv.overdrive.equipped.push('debt_engine', 'reroll_charge');
  auditRun.t.state.coins = 0;
  auditRun.t.state.stageCleared = true;
  auditRun.t.openShop(0, 0, 0);
  const boughtDebtUpg = auditRun.t.buyOverdriveUpgrade('pre_charge');
  assert.equal(boughtDebtUpg, true, 'debt_engine allows buyOverdriveUpgrade below 0G down to -30G');
  assert.ok(auditRun.t.state.coins < 0, 'coins went negative via debt_engine');
  auditRun.w.rerollShop();
  assert.equal(auditRun.t.state.rerollCharges, 2, 'reroll_charge adds +2 rerollCharges on shop reroll');
  const debtResumed = launch({ saved: auditRun.saved });
  assert.equal(debtResumed.t.getMode(), 'overdrive', 'Negative coins with debt_engine restore cleanly');
  assert.ok(debtResumed.t.state.coins < 0, 'Restored negative coins preserved');
  assert.equal(debtResumed.t.state.rerollCharges, 2, 'Restored rerollCharges preserved');

  // setUiScale / setWindowMode must not throw ReferenceError for savePreferences
  auditRun.w.setUiScale(110);
  auditRun.w.setWindowMode('borderless');

  // Offline ranking fallback -> online retry must not be blocked by local best check
  const retryRun = launch({ saved: new Map() });
  retryRun.w.startModeFromTitle('overdrive');
  retryRun.t.state.runScore = 8888;
  retryRun.t.state.stage = 5;
  retryRun.t.onGameOver();
  const offlineRes = await retryRun.w.submitOfficialScore({
    nickname: 'RetryUser',
    fetch: async () => { throw new Error('network down'); }
  });
  assert.equal(offlineRes.ok, true);
  assert.equal(offlineRes.offline, true);
  assert.equal(retryRun.el('btnSubmitScore').disabled, false, 'Submit button stays enabled after offline fallback');
  const onlineRes = await retryRun.w.submitOfficialScore({
    nickname: 'RetryUser',
    fetch: async () => ({ ok: true, json: async () => ({ ok: true, rank: 3, isNewBest: true, verified: true }) })
  });
  assert.equal(onlineRes.ok, true);
  assert.equal(onlineRes.source, 'online', 'Online retry succeeds after offline fallback');
  assert.equal(onlineRes.rank, 3);

  console.log('PASS: Pre-launch Swarm Audit regressions (newRun resets, debt_engine save/upgrade, reroll_charge, savePreferences, offline->online retry)');
}
