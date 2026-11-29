export const QUANTUM_CORES = [
  {
    id: 'standard',
    icon: '⚛',
    defaultUnlocked: true,
    progress: () => ({ current: 1, target: 1 })
  },
  {
    id: 'mirror',
    icon: '🪞',
    defaultUnlocked: false,
    progress: meta => ({ current: Math.min(100, meta.stats.totalReflections || 0), target: 100 })
  },
  {
    id: 'cryo',
    icon: '❄',
    defaultUnlocked: false,
    progress: meta => ({ current: meta.stats.freezeBossDefeated ? 1 : 0, target: 1 })
  },
  {
    id: 'broker',
    icon: '🪙',
    defaultUnlocked: false,
    progress: meta => ({ current: Math.min(60, meta.stats.maxGold || 0), target: 60 })
  },
  {
    id: 'ionizer',
    icon: '⚡',
    defaultUnlocked: false,
    progress: meta => ({ current: Math.min(30, meta.stats.maxChain || 0), target: 30 })
  },
  {
    id: 'modular',
    icon: '🧩',
    defaultUnlocked: false,
    progress: meta => ({ current: Math.min(6, meta.stats.maxRelicsInRun || 0), target: 6 })
  },
  {
    id: 'glass',
    icon: '💎',
    defaultUnlocked: false,
    progress: meta => ({ current: meta.stats.area3BossDefeated ? 1 : 0, target: 1 })
  },
  {
    id: 'chaos',
    icon: '🌀',
    defaultUnlocked: false,
    progress: meta => {
      const others = (meta.unlockedCores || []).filter(id => id !== 'standard' && id !== 'chaos').length;
      return { current: Math.min(5, others), target: 5 };
    }
  }
];

export const CORE_MAP = Object.fromEntries(QUANTUM_CORES.map(c => [c.id, c]));

export function normalizeCoreId(id) {
  return typeof id === 'string' && CORE_MAP[id] ? id : 'standard';
}
