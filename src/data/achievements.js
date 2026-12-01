import { OVERDRIVE_RELICS, TACTICAL_RELICS } from './relics.js';

// Pure DOM-free catalog of 24 Steam achievements & Demo build limits (Phase 4C Part 2).

export const DEMO_LIMITS = Object.freeze({
  tacMaxArea: 2,
  ovdMaxStage: 6,
  allowedCores: Object.freeze(['standard', 'mirror'])
});

export const STEAM_ACHIEVEMENTS = Object.freeze([
  // Progression & Victory (6)
  { id: 'ACH_WIN_TACTICAL', category: 'progress', check: ({ meta, state, mode }) => Boolean(meta?.stats?.tacticalVictories > 0 || (mode === 'tactical' && state?.victoryAchieved)) },
  { id: 'ACH_WIN_OVERDRIVE', category: 'progress', check: ({ meta, state, mode }) => Boolean(meta?.stats?.overdriveVictories > 0 || (mode === 'overdrive' && state?.victoryAchieved)) },
  { id: 'ACH_ASC_1', category: 'progress', check: ({ meta }) => Math.max(meta?.maxAscension?.tactical || 0, meta?.maxAscension?.overdrive || 0) >= 1 },
  { id: 'ACH_ASC_5', category: 'progress', check: ({ meta }) => Math.max(meta?.maxAscension?.tactical || 0, meta?.maxAscension?.overdrive || 0) >= 5 },
  { id: 'ACH_ASC_10', category: 'progress', check: ({ meta }) => Math.max(meta?.maxAscension?.tactical || 0, meta?.maxAscension?.overdrive || 0) >= 10 },
  { id: 'ACH_DAILY_CLEAR', category: 'progress', check: ({ meta }) => Object.values(meta?.dailyRecords || {}).some(r => r && r.victory) },

  // Quantum Core Unlocks (7)
  { id: 'ACH_CORE_MIRROR', category: 'core', check: ({ meta }) => Boolean(meta?.unlockedCores?.includes('mirror')) },
  { id: 'ACH_CORE_CRYO', category: 'core', check: ({ meta }) => Boolean(meta?.unlockedCores?.includes('cryo')) },
  { id: 'ACH_CORE_BROKER', category: 'core', check: ({ meta }) => Boolean(meta?.unlockedCores?.includes('broker')) },
  { id: 'ACH_CORE_IONIZER', category: 'core', check: ({ meta }) => Boolean(meta?.unlockedCores?.includes('ionizer')) },
  { id: 'ACH_CORE_MODULAR', category: 'core', check: ({ meta }) => Boolean(meta?.unlockedCores?.includes('modular')) },
  { id: 'ACH_CORE_GLASS', category: 'core', check: ({ meta }) => Boolean(meta?.unlockedCores?.includes('glass')) },
  { id: 'ACH_CORE_CHAOS', category: 'core', check: ({ meta }) => Boolean(meta?.unlockedCores?.includes('chaos')) },

  // Chains, Waves & Score Inflation (6)
  { id: 'ACH_CHAIN_30', category: 'combo', check: ({ meta, state }) => Math.max(meta?.stats?.maxChain || 0, state?.maxChainRun || 0) >= 30 },
  { id: 'ACH_CHAIN_100', category: 'combo', check: ({ meta, state }) => Math.max(meta?.stats?.maxChain || 0, state?.maxChainRun || 0) >= 100 },
  { id: 'ACH_WAVE_5', category: 'combo', check: ({ meta, state }) => Math.max(meta?.stats?.maxWave || 0, state?.wave || 0) >= 5 },
  { id: 'ACH_WAVE_10', category: 'combo', check: ({ meta, state }) => Math.max(meta?.stats?.maxWave || 0, state?.wave || 0) >= 10 },
  { id: 'ACH_SCORE_1E9', category: 'combo', check: ({ records, state }) => Math.max(records?.overdrive?.score || 0, state?.runScore || 0) >= 1e9 },
  { id: 'ACH_SCORE_1E18', category: 'combo', check: ({ records, state }) => Math.max(records?.overdrive?.score || 0, state?.runScore || 0) >= 1e18 },

  // Collection & Mastery (5)
  { id: 'ACH_RELICS_30', category: 'collection', check: ({ meta }) => Object.keys(meta?.discoveredRelics || {}).length >= 30 },
  { id: 'ACH_RELICS_ALL', category: 'collection', check: ({ meta }) => Object.keys(meta?.discoveredRelics || {}).length >= (TACTICAL_RELICS.length + OVERDRIVE_RELICS.length) },
  { id: 'ACH_ANOMALIES_ALL', category: 'collection', check: ({ meta }) => (meta?.seenAnomalies || []).length >= 6 },
  { id: 'ACH_BOSSES_ALL', category: 'collection', check: ({ meta }) => (meta?.seenBosses || []).length >= 6 },
  { id: 'ACH_IONIZE_10000', category: 'collection', check: ({ meta }) => (meta?.stats?.totalIonizations || 0) >= 10000 }
]);

export const ACHIEVEMENT_IDS = Object.freeze(STEAM_ACHIEVEMENTS.map(a => a.id));

export function evaluateSteamAchievements(ctx) {
  const already = new Set(ctx?.meta?.unlockedAchievements || []);
  const newlyUnlocked = [];
  for (const ach of STEAM_ACHIEVEMENTS) {
    if (already.has(ach.id)) continue;
    try {
      if (ach.check(ctx)) newlyUnlocked.push(ach.id);
    } catch (_) {}
  }
  return newlyUnlocked;
}

export function isCoreAllowedInBuild(coreId, buildTarget = 'full') {
  if (buildTarget !== 'demo') return true;
  return DEMO_LIMITS.allowedCores.includes(coreId);
}

export function isDemoCapReached({ mode, stage, area, buildTarget = 'full' }) {
  if (buildTarget !== 'demo') return false;
  if (mode === 'tactical') return Number(area || 1) > DEMO_LIMITS.tacMaxArea;
  return Number(stage || 1) > DEMO_LIMITS.ovdMaxStage;
}
