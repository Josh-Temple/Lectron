import { OVERDRIVE_RELICS, RELIC_SVG, TACTICAL_RELICS } from '../src/data/relics.js';
import { OVERDRIVE_STAGE_TRAITS } from '../src/data/anomalies.js';
import { ACHIEVEMENT_IDS, DEMO_LIMITS, STEAM_ACHIEVEMENTS, evaluateSteamAchievements, isCoreAllowedInBuild, isDemoCapReached } from '../src/data/achievements.js';
import { isDesktopEnv, mergeMetaUnion, mergeRecordsBest, normalizeUiScale, normalizeWindowMode } from '../src/platform/bridge.js';
import { MAX_ASCENSION, ascensionEffects, clampAscension } from '../src/data/ascension.js';
import { createSeededRng, getDailyConfig } from '../src/core/daily.js';
import { QUANTUM_CORES, normalizeCoreId } from '../src/data/cores.js';
import { AREA_THEMES, getAreaTheme } from '../src/data/config.js';
import { formatScore } from '../src/core/state.js';
import { ENABLE_DAILY_RUN } from '../src/config.js';
import { buildScoreSubmitPayload, fetchRanking, startOfficialRun, validateNickname } from '../src/net/ranking.js';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import {
  MAX_BUMPER_BOUNCES,
  MAX_DROPLETS,
  TUNING_SCHEMA,
  calcOverdriveTarget,
  defaultTuning,
  isTuningCustom,
  shuffle,
  validateTuning
} from '../src/data/config.js';
import {
  OVERDRIVE_UPGRADES,
  OVERDRIVE_UPGRADE_MAX_LV,
  calcUpgradeCost,
  calcUpgradeStats,
  defaultUpgrades,
  formatUpgradeDelta
} from '../src/data/upgrades.js';
import { DICTS, createI18n, detectInitialLang } from '../src/i18n/index.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, '..');
const srcDir = path.join(root, 'src');

function collectJsFiles(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...collectJsFiles(full));
    else if (entry.isFile() && entry.name.endsWith('.js')) out.push(full);
  }
  return out.sort();
}

function stripComments(code) {
  return code
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:\\])\/\/[^\n]*/g, '$1');
}

const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const allJsFiles = collectJsFiles(srcDir);
const allSources = Object.fromEntries(allJsFiles.map(f => [path.relative(root, f), fs.readFileSync(f, 'utf8')]));

// 1. Tuning schema & validation
assert.deepEqual(defaultTuning(), {
  tacSlots: 4, tacRange: 4, odSlots: 6, odCurve: 4.5, probMult: 1,
  speedMult: 1, assistRate: 65, initBurstLv: 4, refillLvInc: 1
});
assert.equal(isTuningCustom(defaultTuning()), false);
assert.equal(isTuningCustom({ ...defaultTuning(), odCurve: 5 }), true);
const bad = validateTuning(JSON.parse('{"probMult":"oops","tacSlots":99,"odCurve":"4.7","assistRate":-1,"refillLvInc":null,"speedMult":true,"initBurstLv":[],"__proto__":{"x":1},"unknown":3}'));
assert.deepEqual(bad.values, { tacSlots: 12, odCurve: 4.5, assistRate: 0 });
assert.equal(bad.ignored.length, 6);
assert.equal(bad.adjusted.length, 3);
assert.equal(validateTuning([]).invalidRoot, true);
assert.equal(validateTuning(null).invalidRoot, true);
assert.deepEqual(validateTuning({ speedMult: '1.2', probMult: '2e0' }).values, { speedMult: 1.2, probMult: 2 });
assert.equal(validateTuning({ probMult: ' ', speedMult: Infinity, odSlots: '0x10' }).ignored.length, 3);


// 1b. formatScore boundary checks (Phase 3A)
assert.equal(formatScore(0), '0');
assert.equal(formatScore(420), '420');
assert.equal(formatScore(999999999), '999,999,999');
assert.equal(formatScore(1e9), '1.00e9');
assert.equal(formatScore(2.9579955157015765e28), '2.96e28');
assert.equal(formatScore(NaN), '0');
assert.equal(formatScore(Infinity), '0');


// 1c. AREA_THEMES & getAreaTheme cycling (Phase 3B)
assert.equal(AREA_THEMES.length, 5);
assert.equal(getAreaTheme(1).id, 'quantum_lab');
assert.equal(getAreaTheme(4).id, 'cryo_vault');
assert.equal(getAreaTheme(7).id, 'plasma_core');
assert.equal(getAreaTheme(10).id, 'void_rift');
assert.equal(getAreaTheme(13).id, 'solar_singularity');
assert.equal(getAreaTheme(16).id, 'quantum_lab');
for (const th of AREA_THEMES) {
  assert.ok(/^#[0-9a-f]{6}$/i.test(th.boardFloor), 'Invalid boardFloor hex');
  assert.ok(/^#[0-9a-f]{6}$/i.test(th.accent), 'Invalid accent hex');
}


// 1d. QUANTUM_CORES integrity (Phase 4A)
assert.equal(QUANTUM_CORES.length, 8);
assert.equal(normalizeCoreId('mirror'), 'mirror');
assert.equal(normalizeCoreId('unknown_core'), 'standard');
for (const c of QUANTUM_CORES) {
  assert.ok(DICTS.ja[`core.${c.id}.name`] && DICTS.en[`core.${c.id}.name`], `Missing i18n name for core ${c.id}`);
  assert.ok(DICTS.ja[`core.${c.id}.desc`] && DICTS.en[`core.${c.id}.desc`], `Missing i18n desc for core ${c.id}`);
  assert.ok(DICTS.ja[`core.${c.id}.unlock`] && DICTS.en[`core.${c.id}.unlock`], `Missing i18n unlock for core ${c.id}`);
}


// 1e. Ascension & Daily deterministic PRNG (Phase 4B)
assert.equal(MAX_ASCENSION, 10);
assert.equal(clampAscension(-3), 0);
assert.equal(clampAscension(99), 10);
assert.equal(ascensionEffects(0).coinPenalty, 0);
assert.equal(ascensionEffects(1).coinPenalty, 1);
assert.equal(ascensionEffects(3).rerollExtra, 1);
assert.equal(ascensionEffects(4).bossMult, 1.15);
assert.equal(ascensionEffects(5).slotPenalty, 1);
assert.equal(ascensionEffects(8).relicPriceMult, 1.1);
assert.equal(ascensionEffects(10).coinPenalty, 2);
const d1 = getDailyConfig('2026-11-30');
const d2 = getDailyConfig('2026-11-30');
assert.deepEqual(d1, d2, 'Daily config is deterministic for same UTC date');
const rngA = createSeededRng(d1.seed);
const rngB = createSeededRng(d2.seed);
for (let i = 0; i < 10; i++) assert.equal(rngA(), rngB(), 'Seeded PRNG sequence matches');

// 2. OVERDRIVE target formula (90 cases + late scaling + cap)
for (const curve of [2, 4.5, 8]) {
  for (let stage = 1; stage <= 30; stage++) {
    const oldTarget = Math.round(420 * curve ** Math.floor((stage - 1) / 3) * [1, 1.7, 2.6][(stage - 1) % 3] / 10) * 10;
    const actual = calcOverdriveTarget(stage, curve);
    if (stage <= 9) assert.equal(actual, oldTarget);
    else assert.ok(actual > oldTarget);
    if (stage > 9) assert.ok(actual > calcOverdriveTarget(stage - 1, curve));
  }
}
for (const curve of [2, 4.5, 8]) {
  const areaGrowth = (stage) => calcOverdriveTarget(stage + 3, curve) / calcOverdriveTarget(stage, curve);
  assert.ok(areaGrowth(18) > areaGrowth(9));
  assert.ok(areaGrowth(39) > areaGrowth(18) * 2);
  assert.ok(Number.isFinite(calcOverdriveTarget(100, curve)));
  assert.equal(calcOverdriveTarget(999, curve), 1e300);
}

// 3. OVERDRIVE infinite upgrade formulas, caps & Lv.0-50 boundary safety
assert.equal(OVERDRIVE_UPGRADE_MAX_LV, 99);
assert.deepEqual(defaultUpgrades(), { pre_charge: 0, over_excite: 0, pulse_recycle: 0, beam_range: 0 });
assert.deepEqual(OVERDRIVE_UPGRADES.map(u => u.id), ['pre_charge', 'over_excite', 'pulse_recycle', 'beam_range']);
const enI18n = createI18n('en');
for (const u of OVERDRIVE_UPGRADES) {
  let prevCost = 0;
  for (let lv = 0; lv <= 50; lv++) {
    const cost = calcUpgradeCost(u.id, lv);
    assert.ok(Number.isSafeInteger(cost) && cost > prevCost, `${u.id} cost at lv ${lv}: ${cost} <= ${prevCost}`);
    prevCost = cost;
    const deltaJa = formatUpgradeDelta(u.id, lv, 1);
    const deltaEn = formatUpgradeDelta(u.id, lv, 1, enI18n.t);
    assert.ok(deltaJa.includes(`Lv.${lv}`) && !deltaJa.includes('NaN'));
    assert.ok(deltaEn.includes(`Lv.${lv}`) && !deltaEn.includes('NaN'));
  }
}
assert.equal(calcUpgradeStats('pre_charge', 50).charges, 48);
for (const pm of [0.5, 1, 2]) {
  for (let lv = 0; lv <= 50; lv++) {
    const p = calcUpgradeStats('over_excite', lv, pm).prob;
    assert.ok(Number.isFinite(p) && p >= 0 && p <= 0.75);
  }
}
assert.ok(calcUpgradeStats('over_excite', 1, 1).prob > 0.15 && calcUpgradeStats('over_excite', 1, 1).prob < 0.20);
assert.deepEqual(calcUpgradeStats('resonance_arc', 50), { threshold: 2, bolts: 4, maxProcsPerTurn: 16 });
assert.equal(calcUpgradeStats('refill_surge', 50).pulses, 12);
assert.deepEqual(calcUpgradeStats('pulse_recycle', 50), { req: 8, stageCap: 4, stepInc: 4, maxTaps: 10 });

// 4. i18n dictionary 1:1 key parity, non-empty values, placeholder parity, fallback & detection
const jaKeys = Object.keys(DICTS.ja).sort();
const enKeys = Object.keys(DICTS.en).sort();
assert.deepEqual(jaKeys, enKeys, 'ja.js and en.js must have identical key sets');
assert.ok(jaKeys.length >= 200, `Expected comprehensive i18n dictionary, got ${jaKeys.length} keys`);
const placeholdersOf = str => [...new Set([...str.matchAll(/\{([a-zA-Z0-9_]+)\}/g)].map(m => m[1]))].sort();
for (const key of jaKeys) {
  const jv = DICTS.ja[key];
  const ev = DICTS.en[key];
  assert.ok(typeof jv === 'string' && jv.trim().length > 0, `Empty ja value for ${key}`);
  assert.ok(typeof ev === 'string' && ev.trim().length > 0, `Empty en value for ${key}`);
  assert.deepEqual(placeholdersOf(jv), placeholdersOf(ev), `Placeholder mismatch for ${key}`);
}
assert.equal(detectInitialLang('ja'), 'ja');
assert.equal(detectInitialLang('ja-JP'), 'ja');
assert.equal(detectInitialLang('en-US'), 'en');
assert.equal(detectInitialLang('zh-CN'), 'zh-CN');
assert.equal(detectInitialLang(''), 'en');
assert.equal(enI18n.t('missing.key.fallback'), 'missing.key.fallback');
assert.equal(enI18n.t('shop.reroll', { cost: 4 }), 'Reroll (4G)');

// 5. Fisher-Yates shuffle & HTML/UI invariants
const original = [1, 2, 3];
assert.deepEqual(shuffle(original, () => 0), [2, 3, 1]);
assert.deepEqual(original, [1, 2, 3]);
assert.deepEqual(shuffle(original, () => 0.999), original);
for (const key of Object.keys(TUNING_SCHEMA)) {
  const [initial, min, max, step, id] = TUNING_SCHEMA[key];
  assert.ok(initial >= min && initial <= max && step > 0);
  assert.ok(html.includes('id="' + id + '"'));
}

// 6. Debug guards & gameplay static invariants
const modalsSrc = allSources['src/ui/modals.js'];
for (const fn of ['debugUnlockAll', 'debugAddCoins', 'debugSkipStage', 'regenCurrentStage']) {
  assert.ok(modalsSrc.includes(`function ${fn}() {\n    if (!debugEnabled) return;`), `Missing debug guard in ${fn}`);
}
assert.ok(html.includes('id="debugBench" hidden'));
assert.ok(html.includes('id="customOverlay"'));
assert.ok(allSources['src/main.js'].includes("get('debug') === '1'"));
assert.equal(MAX_DROPLETS, 80);
assert.ok(allSources['src/core/simulation.js'].includes('if (game.droplets.length >= MAX_DROPLETS) return;'));
assert.ok(
  allSources['src/core/simulation.js'].includes('state.waveMult = 2.5;') &&
  allSources['src/core/simulation.js'].includes('state.waveMult = 5.0;') &&
  allSources['src/core/simulation.js'].includes('state.waveMult = 10.0;') &&
  allSources['src/core/simulation.js'].includes('state.waveMult = 20.0;')
);
assert.ok(
  allSources['src/ui/shop.js'].includes('state.rerollCost = 2;') &&
  allSources['src/ui/shop.js'].includes('state.rerollCost * 2')
);

// 7. Purity, hardcoded Japanese scan & shadowBlur checks
const domForbidden = /\b(window|document|localStorage|sessionStorage|CanvasRenderingContext2D|HTMLCanvasElement|HTMLElement|AudioContext|webkitAudioContext|requestAnimationFrame)\b/;
const japaneseRe = /[\u3040-\u30ff\u3400-\u9fff]/;
for (const [rel, code] of Object.entries(allSources)) {
  assert.ok(!code.includes('sort(() => Math.random() - 0.5)'), `Bad shuffle in ${rel}`);
  assert.ok(!/\bshadowBlur\b/.test(code), `Forbidden shadowBlur in ${rel}`);
  if (rel === 'src/config.js' || rel.startsWith('src/i18n/') || rel.startsWith('src/data/') || rel.startsWith('src/core/')) {
    const match = code.match(domForbidden);
    assert.equal(match, null, `DOM/Browser API "${match?.[0]}" found in pure module ${rel}`);
  }
  if (rel === 'src/config.js' || rel.startsWith('src/data/') || rel.startsWith('src/core/') || rel.startsWith('src/ui/') || rel.startsWith('src/net/')) {
    const stripped = stripComments(code);
    const jpMatch = stripped.match(japaneseRe);
    assert.equal(jpMatch, null, `Hardcoded Japanese "${jpMatch?.[0]}" found in ${rel}`);
  }
}

// 8. Dependency direction & cycle detection (i18n/data -> core -> render/audio/ui -> main)
const layerOf = rel => {
  if (rel === 'src/config.js' || rel.startsWith('src/i18n/') || rel.startsWith('src/data/')) return 0;
  if (rel.startsWith('src/core/')) return 1;
  if (rel.startsWith('src/render/') || rel.startsWith('src/audio/') || rel.startsWith('src/net/') || rel.startsWith('src/ui/') || rel.startsWith('src/platform/')) return 2;
  if (rel === 'src/main.js') return 3;
  throw Error('Unknown layer: ' + rel);
};
const graph = new Map();
for (const [rel, code] of Object.entries(allSources)) {
  const deps = [];
  for (const m of code.matchAll(/^\s*import\s+[\s\S]*?\s+from\s+['"]([^'"]+)['"]/gm)) {
    const spec = m[1];
    assert.ok(spec.startsWith('.'), `External runtime import "${spec}" forbidden in ${rel}`);
    const resolved = path.relative(root, path.resolve(path.dirname(path.join(root, rel)), spec));
    assert.ok(allSources[resolved], `Unresolved import "${spec}" in ${rel}`);
    assert.ok(layerOf(resolved) <= layerOf(rel), `Invalid dependency direction: ${rel} -> ${resolved}`);
    deps.push(resolved);
  }
  graph.set(rel, deps);
}
const visiting = new Set(), visited = new Set();
function checkCycle(node) {
  if (visiting.has(node)) throw Error('Circular dependency detected involving ' + node);
  if (visited.has(node)) return;
  visiting.add(node);
  for (const dep of graph.get(node) || []) checkCycle(dep);
  visiting.delete(node);
  visited.add(node);
}
for (const node of graph.keys()) checkCycle(node);

// 9. HTML & zero runtime dependencies checks
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
assert.equal(pkg.type, 'module');
assert.equal(Object.keys(pkg.dependencies || {}).length, 0, 'Runtime dependencies must be zero');
assert.ok(!html.includes('user-scalable=no'));
assert.ok(html.includes('aria-live="polite"'));
assert.equal((html.match(/<script(?:\s|>)/g) || []).length, 1);
assert.ok(!/<(?:script|img|link(?![^>]*\brel=["']canonical["']))\b[^>]*(?:src|href)=["']https?:/i.test(html));

// 9b. Zero Unicode emoji guard across index.html and src/
const emojiGuardRe = /\p{Extended_Pictographic}/u;
assert.ok(!emojiGuardRe.test(html), 'Unicode emoji found in index.html');
for (const [rel, code] of Object.entries(allSources)) {
  assert.ok(!emojiGuardRe.test(code), `Unicode emoji found in ${rel}`);
}

// 9c. Phase 4C Platform Bridge & Tauri v2 scaffold checks
assert.equal(isDesktopEnv({}), false);
assert.equal(isDesktopEnv({ __TAURI_INTERNALS__: { invoke: () => {} } }), true);
assert.equal(normalizeWindowMode('fullscreen'), 'fullscreen');
assert.equal(normalizeWindowMode('invalid'), 'windowed');
assert.equal(normalizeUiScale(112), 110);
const mergedRec = mergeRecordsBest(
  { tactical: { stage: 5, score: 100, chain: 12 }, overdrive: { stage: 3, score: 500, chain: 20 } },
  { tactical: { stage: 8, score: 90, chain: 15 }, overdrive: { stage: 2, score: 1200, chain: 10 } }
);
assert.deepEqual(mergedRec.tactical, { stage: 8, score: 100, chain: 15 });
assert.deepEqual(mergedRec.overdrive, { stage: 3, score: 1200, chain: 20 });
const mergedMeta = mergeMetaUnion(
  { unlockedCores: ['standard', 'mirror'], stats: { maxChain: 25 }, maxAscension: { tactical: 2, overdrive: 0 } },
  { unlockedCores: ['standard', 'cryo'], stats: { maxChain: 40 }, maxAscension: { tactical: 1, overdrive: 3 } }
);
assert.ok(mergedMeta.unlockedCores.includes('mirror') && mergedMeta.unlockedCores.includes('cryo'));
assert.equal(mergedMeta.stats.maxChain, 40);
assert.deepEqual(mergedMeta.maxAscension, { tactical: 2, overdrive: 3 });
const tauriConf = JSON.parse(fs.readFileSync(path.join(root, 'src-tauri', 'tauri.conf.json'), 'utf8'));
assert.equal(tauriConf.productName, 'Lectron');
assert.equal(tauriConf.build.frontendDist, '../dist');
assert.ok(fs.existsSync(path.join(root, 'src-tauri', 'Cargo.toml')));
assert.ok(fs.existsSync(path.join(root, 'src-tauri', 'src', 'lib.rs')));

// 9d. Phase 4C Part 2 Steamworks 24 achievements, Demo build gate & Rust steam feature checks
assert.equal(STEAM_ACHIEVEMENTS.length, 24);
assert.equal(new Set(ACHIEVEMENT_IDS).size, 24);
const unlockedSample = evaluateSteamAchievements({
  mode: 'overdrive',
  state: { victoryAchieved: true, maxChainRun: 35, wave: 6, runScore: 2e9 },
  records: { overdrive: { score: 2e9 } },
  meta: { unlockedCores: ['standard', 'mirror'], unlockedAchievements: [], maxAscension: { tactical: 0, overdrive: 1 }, stats: { totalIonizations: 10000 } }
});
for (const expected of ['ACH_WIN_OVERDRIVE', 'ACH_ASC_1', 'ACH_CORE_MIRROR', 'ACH_CHAIN_30', 'ACH_WAVE_5', 'ACH_SCORE_1E9', 'ACH_IONIZE_10000']) {
  assert.ok(unlockedSample.includes(expected), `Expected achievement ${expected}`);
}
assert.equal(isCoreAllowedInBuild('standard', 'demo'), true);
assert.equal(isCoreAllowedInBuild('mirror', 'demo'), true);
assert.equal(isCoreAllowedInBuild('chaos', 'demo'), false);
assert.equal(isCoreAllowedInBuild('chaos', 'full'), true);
assert.equal(isDemoCapReached({ mode: 'tactical', area: 3, buildTarget: 'demo' }), true);
assert.equal(isDemoCapReached({ mode: 'overdrive', stage: 7, buildTarget: 'demo' }), true);
assert.equal(isDemoCapReached({ mode: 'overdrive', stage: 7, buildTarget: 'full' }), false);
const rustLib = fs.readFileSync(path.join(root, 'src-tauri', 'src', 'lib.rs'), 'utf8');
assert.ok(rustLib.includes('#[cfg(feature = "steam")]'), 'Rust steamworks feature gate missing');
assert.ok(rustLib.includes('open_store_page'), 'Rust open_store_page IPC missing');

// 9e. Bumper loop guard & OVERDRIVE per-stage trait checks
assert.equal(MAX_BUMPER_BOUNCES, 12);
assert.equal(OVERDRIVE_STAGE_TRAITS.length, 6);

// 9f. Phase 5 checks (finite range, beam_range, 20 TACTICAL relics, 80 unique SVGs, zh-CN, Steamworks lib.rs)
assert.equal(TACTICAL_RELICS.length, 20);
assert.equal(OVERDRIVE_RELICS.length, 72);
const relicUsageCorpus = Object.entries(allSources)
  .filter(([rel]) => rel.startsWith('src/core/') || rel.startsWith('src/ui/'))
  .map(([, code]) => stripComments(code))
  .join('\n');
for (const r of [...TACTICAL_RELICS, ...OVERDRIVE_RELICS]) {
  assert.ok(typeof RELIC_SVG[r.id] === 'string' && RELIC_SVG[r.id].startsWith('<svg'), `Missing dedicated SVG for ${r.id}`);
  assert.ok(new RegExp(`['"\`]${r.id}['"\`]`).test(relicUsageCorpus), `Dead relic "${r.id}" is never referenced in src/core/ or src/ui/`);
}
assert.equal(calcUpgradeStats('beam_range', 0).cells, 4);
assert.equal(calcUpgradeStats('beam_range', 4).cells, 8);
assert.ok(Object.hasOwn(DICTS, 'zh-CN'), 'zh-CN dictionary missing');
assert.equal(Object.keys(DICTS['zh-CN']).length, Object.keys(DICTS.ja).length);
assert.equal(detectInitialLang('zh-CN'), 'zh-CN');
assert.ok(rustLib.includes('run_callbacks()'), 'Rust SingleClient run_callbacks loop missing');
assert.ok(rustLib.includes('upload_leaderboard_score'), 'Rust upload_leaderboard_score call missing');
assert.ok(rustLib.includes('encode_leaderboard_score'), 'Rust encode_leaderboard_score missing');

// 9g. PR #37 Feature Flag, Nickname Sanitization, Official Guard, Offline Fallback & D1 Schema
assert.equal(ENABLE_DAILY_RUN, false, 'ENABLE_DAILY_RUN must default to false');
assert.equal(validateNickname('').valid, false);
assert.equal(validateNickname('   ').reason, 'empty');
assert.equal(validateNickname('ABCDEFGHIJKLM').reason, 'too_long');
assert.equal(validateNickname('123456789012').valid, true);
assert.equal(validateNickname('<script>').reason, 'invalid_chars');
assert.equal(validateNickname('bad@name!').reason, 'invalid_chars');
assert.equal(validateNickname('カタカナ_ひらがな1').valid, true);
assert.equal(validateNickname('Josh-01.x').valid, true);

const customGameStub = { mode: 'overdrive', state: { isCustomRun: true, isDebugUsed: false, isSeededRun: false, runScore: 5000, stage: 4, maxChainRun: 10, coreId: 'standard' } };
assert.equal(buildScoreSubmitPayload(customGameStub, { nickname: 'ValidUser', clientUuid: 'u1' }), null, 'Custom run must not generate submit payload');
const devGameStub = { mode: 'overdrive', state: { isCustomRun: false, isDebugUsed: true, isSeededRun: false, runScore: 5000, stage: 4, maxChainRun: 10, coreId: 'standard' } };
assert.equal(buildScoreSubmitPayload(devGameStub, { nickname: 'ValidUser', clientUuid: 'u1' }), null, 'DEV run must not generate submit payload');
const officialGameStub = { mode: 'overdrive', state: { isCustomRun: false, isDebugUsed: false, isSeededRun: false, runScore: 5000, stage: 4, maxChainRun: 10, coreId: 'standard' } };
const validPayload = buildScoreSubmitPayload(officialGameStub, { nickname: 'ValidUser', clientUuid: 'u1', runToken: 'tok_1' });
assert.equal(validPayload?.score, 5000);
assert.equal(validPayload?.mode, 'overdrive');

const d1Sql = fs.readFileSync(path.join(root, 'docs', 'ranking_d1_schema.sql'), 'utf8');
assert.ok(d1Sql.includes('CREATE TABLE IF NOT EXISTS official_records'), 'D1 schema missing official_records');
assert.ok(d1Sql.includes('idx_records_mode_score'), 'D1 schema missing idx_records_mode_score');
assert.ok(d1Sql.includes('idx_client_best_record'), 'D1 schema missing idx_client_best_record');
assert.ok(html.includes('id="rankingOverlay"'), 'Missing #rankingOverlay in index.html');
assert.ok(html.includes('id="btnTitleRanking"'), 'Missing #btnTitleRanking in index.html');
assert.ok(html.includes('id="btnSetupStart"'), 'Missing #btnSetupStart in index.html');

// 9h. PR #39 PWA Icon Suite, Terminology Fixes & In-Run Active Core UI
assert.ok(fs.existsSync(path.join(root, 'public', 'icon.svg')), 'Missing public/icon.svg');
assert.ok(fs.existsSync(path.join(root, 'public', 'icon-192.png')), 'Missing public/icon-192.png');
assert.ok(fs.existsSync(path.join(root, 'public', 'icon-512.png')), 'Missing public/icon-512.png');
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'public', 'manifest.webmanifest'), 'utf8'));
assert.equal(manifest.theme_color, '#050c18');
assert.ok(manifest.icons.some(i => i.src === './icon-192.png' && i.purpose === 'maskable'), 'Manifest missing maskable 192 PNG');
assert.ok(manifest.icons.some(i => i.src === './icon-512.png' && i.purpose === 'any'), 'Manifest missing any 512 PNG');
assert.ok(html.includes('id="loadoutActiveCore"'), 'Missing #loadoutActiveCore in index.html');
assert.ok(html.includes('id="helpActiveCore"'), 'Missing #helpActiveCore in index.html');
assert.ok(html.includes('id="cockpitCoreDesc"'), 'Missing #cockpitCoreDesc in index.html');
assert.ok(DICTS.ja['demo.endDesc'].includes('92') && !DICTS.ja['demo.endDesc'].includes('60'), 'demo.endDesc must reflect 92 relics');
assert.ok(DICTS.en['demo.endDesc'].includes('92') && !DICTS.en['demo.endDesc'].includes('Daily'), 'demo.endDesc en must reflect 92 relics without Daily');
assert.ok(DICTS.ja['tut.s2.desc'].includes('/ \\'), 'tut.s2.desc must include escaped backslash deflector symbol');

// 9i. PR #40 Custom Confirm Modal & Classic CRT Elements
assert.ok(html.includes('id="confirmOverlay"'), 'Missing #confirmOverlay in index.html');
assert.ok(html.includes('id="crtBeam"') && html.includes('id="crtDot"'), 'Missing CRT beam/dot elements in index.html');
assert.ok(!allSources['src/main.js'].includes('win.confirm('), 'Browser default win.confirm must be replaced by #confirmOverlay');

// 9j. PR #42 Ranking Optional Core Filter & D1 Per-Core Index
assert.ok(html.includes('id="btnRankingCoreToggle"') && html.includes('id="rankingCoreFilterBar"'), 'Missing ranking core filter elements');
assert.ok(d1Sql.includes('idx_records_mode_core_score'), 'D1 schema missing idx_records_mode_core_score');
assert.ok(d1Sql.includes('(client_uuid, mode, core_id)'), 'D1 schema unique index must include core_id');

// 10. Vite production build verification
const buildOut = execFileSync('npx', ['vite', 'build'], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
assert.ok(buildOut.includes('built in'), 'Vite build did not complete');
const distHtml = fs.readFileSync(path.join(root, 'dist', 'index.html'), 'utf8');
assert.ok(!/<(?:script|img|link(?![^>]*\brel=["']canonical["']))\b[^>]*(?:src|href)=["']https?:/i.test(distHtml), 'External URL found in dist/index.html');
const jsMatch = distHtml.match(/src="(\.\/assets\/[^"]+\.js)"/);
const cssMatch = distHtml.match(/href="(\.\/assets\/[^"]+\.css)"/);
assert.ok(jsMatch, 'Bundled relative JS asset missing in dist/index.html');
assert.ok(cssMatch, 'Bundled relative CSS asset missing in dist/index.html');
const builtJs = fs.readFileSync(path.join(root, 'dist', jsMatch[1]), 'utf8');
const builtCss = fs.readFileSync(path.join(root, 'dist', cssMatch[1]), 'utf8');
assert.ok(builtJs.length > 1000 && !/\bshadowBlur\b/.test(builtJs), 'Built JS invalid or contains shadowBlur');
assert.ok(builtCss.length > 1000, 'Built CSS invalid');

console.log(`PASS: tuning validation, target formula (90 cases), infinite upgrades (Lv.0-50 caps), i18n parity (${jaKeys.length} keys), zero hardcoded JP in data/core/ui, DOM-free pure layers, zero cycles, zero shadowBlur, and Vite build output`);
