export const QUANTUM_CORES = [
  {
    id: 'standard',
    icon: 'core_standard',
    defaultUnlocked: true,
    progress: () => ({ current: 1, target: 1 })
  },
  {
    id: 'mirror',
    icon: 'core_mirror',
    defaultUnlocked: false,
    progress: meta => ({ current: Math.min(100, meta.stats.totalReflections || 0), target: 100 })
  },
  {
    id: 'cryo',
    icon: 'core_cryo',
    defaultUnlocked: false,
    progress: meta => ({ current: meta.stats.freezeBossDefeated ? 1 : 0, target: 1 })
  },
  {
    id: 'broker',
    icon: 'core_broker',
    defaultUnlocked: false,
    progress: meta => ({ current: Math.min(60, meta.stats.maxGold || 0), target: 60 })
  },
  {
    id: 'ionizer',
    icon: 'core_ionizer',
    defaultUnlocked: false,
    progress: meta => ({ current: Math.min(30, meta.stats.maxChain || 0), target: 30 })
  },
  {
    id: 'modular',
    icon: 'core_modular',
    defaultUnlocked: false,
    progress: meta => ({ current: Math.min(6, meta.stats.maxRelicsInRun || 0), target: 6 })
  },
  {
    id: 'glass',
    icon: 'core_glass',
    defaultUnlocked: false,
    progress: meta => ({ current: meta.stats.area3BossDefeated ? 1 : 0, target: 1 })
  },
  {
    id: 'chaos',
    icon: 'core_chaos',
    defaultUnlocked: false,
    progress: meta => {
      const others = (meta.unlockedCores || []).filter(id => id !== 'standard' && id !== 'chaos').length;
      return { current: Math.min(5, others), target: 5 };
    }
  }
];

export const CORE_PASSIVES = Object.freeze({
  broker: Object.freeze({ maxShopDiscount: 5, tacticalDividendMinTaps: 5, tacticalDividendGold: 1 }),
  modular: Object.freeze({ benchBasePtsPerRelic: 4, tacticalBenchMinRelics: 2, tacticalFirstBeamRangeBonus: 1 }),
  ionizer: Object.freeze({ cascadeMinChain: 12, cascadeTapBonus: 1 })
});

export const CORE_MAP = Object.fromEntries(QUANTUM_CORES.map(c => [c.id, c]));

export function normalizeCoreId(id) {
  return typeof id === 'string' && CORE_MAP[id] ? id : 'standard';
}
