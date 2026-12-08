import {
  MAX_GOLD_PRICE,
  MUTATIONS,
  OVERDRIVE_POOL_LIMIT,
  TOOLS,
  shuffle
} from '../data/config.js';
import { OVERDRIVE_RELICS } from '../data/relics.js';
import {
  OVERDRIVE_UPGRADE_MAP,
  OVERDRIVE_UPGRADE_MAX_LV,
  calcUpgradeCost
} from '../data/upgrades.js';
import {
  curInv,
  hasRelic,
  maxSlots,
  relicCatalog,
  saveRunState
} from './state.js';
import { blessingRank } from './tactical.js';
import { ascensionEffects } from '../data/ascension.js';
import { CORE_PASSIVES } from '../data/cores.js';
import { recordRelicDiscovery } from './meta.js';

export function upgradePrice(game, id) {
  return shopPrice(game, { kind: 'upgrade', item: { cost: calcUpgradeCost(id, game.state.inv.overdrive.upgrades[id] || 0) } });
}

export function shopPrice(game, offer) {
  const ascMult = offer.kind === 'relic' ? ascensionEffects(game.state.ascension).relicPriceMult : 1;
  const modMult = (game.state.coreId === 'modular' && offer.kind === 'relic' ? 1.2 : 1) * ascMult;
  if (game.mode === 'tactical') {
    const raw = offer.item.cost * (0.8 ** blessingRank(game, 'discount')) * modMult;
    return Math.max(1, modMult > 1 ? Math.ceil(raw) : Math.round(raw));
  }
  const base = game.state.shopMarkup ? Math.ceil(offer.item.cost * 1.25) : offer.item.cost;
  const priced = modMult > 1 ? Math.ceil(base * modMult) : base;
  const brokerDisc = game.state.coreId === 'broker'
    ? Math.min(CORE_PASSIVES.broker.maxShopDiscount, Math.max(0, Math.floor(Number(game.state.brokerDiscount) || 0)))
    : 0;
  return brokerDisc > 0 ? Math.max(1, priced - brokerDisc) : priced;
}

export function initializeOverdrivePool(game, visible = []) {
  const economy = game.state.odEconomy;
  if (economy.pool) return;
  const selected = new Set([...curInv(game).owned, ...visible]);
  const quotas = { common: 6, rare: 8, epic: 6, mythic: 4 };
  for (const [tier, quota] of Object.entries(quotas)) {
    const group = OVERDRIVE_RELICS.filter(relic => relic.rarity === tier);
    let count = group.filter(relic => selected.has(relic.id)).length;
    for (const relic of shuffle(group.filter(relic => !selected.has(relic.id)), game.rng)) {
      if (count >= quota || selected.size >= OVERDRIVE_POOL_LIMIT) break;
      selected.add(relic.id);
      count++;
    }
  }
  for (const relic of shuffle(OVERDRIVE_RELICS.filter(r => !selected.has(r.id)), game.rng)) {
    if (selected.size >= OVERDRIVE_POOL_LIMIT) break;
    selected.add(relic.id);
  }
  economy.pool = [...selected].slice(0, OVERDRIVE_POOL_LIMIT);
}

export function rollOverdriveRelics(game, catalog, rng = game.rng, opts = {}) {
  const result = [];
  const buckets = Object.fromEntries(['common', 'rare', 'epic', 'mythic'].map(tier =>
    [tier, shuffle(catalog.filter(relic => relic.rarity === tier), rng)]));
  const area = Math.floor((game.state.stage - 1) / 3) + 1;
  const mythic = game.state.shopMarkup ? 0.024 : 0.012;
  const epic = area >= 3 ? 0.12 : 0.045;
  const count = (game.state.coreId === 'chaos' ? 2 : 3) + (hasRelic(game, 'quantum_wholesaler') ? 1 : 0);
  const guaranteeEpicPlus = Boolean(opts?.guaranteeEpicPlus);

  for (let i = 0; i < count; i++) {
    const roll = rng();
    const hasMythic = result.some(relic => relic.rarity === 'mythic');
    const isGuaranteedSlot = guaranteeEpicPlus && i === count - 1 && (buckets.epic.length > 0 || (buckets.mythic.length > 0 && !hasMythic));
    let tier;
    if (i === 0 && buckets.common.length) {
      tier = 'common';
    } else if (isGuaranteedSlot) {
      const canMythic = buckets.mythic.length > 0 && !hasMythic;
      if (canMythic && (roll < mythic || buckets.epic.length === 0)) {
        tier = 'mythic';
      } else {
        tier = 'epic';
      }
    } else {
      tier = roll < mythic && !hasMythic ? 'mythic'
        : roll < mythic + epic ? 'epic'
        : roll < mythic + epic + 0.30 ? 'rare' : 'common';
    }
    const item = buckets[tier].pop()
      || (isGuaranteedSlot ? (buckets.epic.pop() || (!hasMythic ? buckets.mythic.pop() : null)) : null)
      || buckets.common.pop()
      || buckets.rare.pop();
    if (item) result.push(item);
  }
  return result;
}

export function rollRelicDraftChoices(game, count = 3, rng = game.rng) {
  if (game.mode !== 'overdrive') return [];
  initializeOverdrivePool(game);
  const owned = new Set(curInv(game).owned);
  const poolIds = new Set(game.state.odEconomy.pool || []);
  const unownedPool = OVERDRIVE_RELICS.filter(r => !owned.has(r.id) && poolIds.has(r.id));
  const unownedOutside = OVERDRIVE_RELICS.filter(r => !owned.has(r.id) && !poolIds.has(r.id));

  const orderByRarityPriority = list => [
    ...shuffle(list.filter(r => r.rarity !== 'common'), rng),
    ...shuffle(list.filter(r => r.rarity === 'common'), rng)
  ];

  const chosen = [];
  const seen = new Set();
  for (const relic of [...orderByRarityPriority(unownedPool), ...orderByRarityPriority(unownedOutside)]) {
    if (chosen.length >= count) break;
    if (seen.has(relic.id)) continue;
    seen.add(relic.id);
    chosen.push(relic.id);
  }
  return chosen;
}

export function generateShopOffers(game, opts = {}) {
  game.shopOffers = [];
  const cat = relicCatalog(game).filter(r => !curInv(game).owned.includes(r.id));
  game.state.shopMarkup = game.mode === 'overdrive' && hasRelic(game, 'black_market');
  if (game.mode === 'overdrive') initializeOverdrivePool(game);
  const poolCatalog = game.mode === 'overdrive'
    ? cat.filter(relic => game.state.odEconomy.pool.includes(relic.id))
    : cat;
  const applyBossGuarantee = game.mode === 'overdrive'
    && Boolean(opts?.guaranteeEpicPlus)
    && poolCatalog.some(relic => relic.rarity === 'epic' || relic.rarity === 'mythic');
  game.state.shopBossGuarantee = applyBossGuarantee;

  const relics = game.mode === 'overdrive'
    ? rollOverdriveRelics(game, poolCatalog, game.rng, { guaranteeEpicPlus: applyBossGuarantee })
    : shuffle(cat, game.rng).slice(0, game.state.coreId === 'chaos' ? 2 : 3);
  relics.forEach(r => game.shopOffers.push({ kind: 'relic', item: r, bought: false }));

  if (game.mode === 'overdrive') {
    const m = MUTATIONS[Math.floor(game.rng() * MUTATIONS.length)];
    game.shopOffers.push({ kind: 'mutation', item: m, bought: false });
  } else {
    game.shopOffers.push({ kind: 'taps', item: { id: 'buy_taps', cost: 3 }, bought: false });
  }
  const t = TOOLS[Math.floor(game.rng() * TOOLS.length)];
  game.shopOffers.push({ kind: 'tool', item: t, bought: false });
}

export function acquireRelic(game, relic) {
  const t = game.hooks.t;
  const inv = curInv(game);
  inv.owned.push(relic.id);
  recordRelicDiscovery(game, relic.id);
  const name = t(`relic.${relic.id}.name`);
  if (inv.equipped.length < maxSlots(game)) {
    inv.equipped.push(relic.id);
    game.hooks.toast(t('toast.relicEquipped', { name }), '#00e58b');
  } else {
    game.hooks.toast(t('toast.relicBenched', { name }), '#00e5ff');
  }
}

export function spendShopGold(game, price) {
  game.state.coins -= price;
  game.state.shopSpent = true;
  if (game.mode === 'overdrive') game.state.odEconomy.spent = Math.min(MAX_GOLD_PRICE, game.state.odEconomy.spent + price);
}

export function buyOverdriveUpgrade(game, id) {
  if (game.mode !== 'overdrive') return false;
  const u = OVERDRIVE_UPGRADE_MAP[id];
  if (!u) return false;
  const upgs = game.state.inv.overdrive.upgrades;
  const lv = upgs[id] || 0;
  if (lv >= OVERDRIVE_UPGRADE_MAX_LV) return false;
  const price = shopPrice(game, { item: { cost: calcUpgradeCost(id, lv) } });
  const minCoins = hasRelic(game, 'debt_engine') ? -30 : 0;
  if (game.state.coins - price < minCoins) return false;
  spendShopGold(game, price);
  upgs[id] = lv + 1;
  game.state.odEconomy.upgrades[id] = lv + 1;
  game.hooks.audio('mechClick', 'buy');
  game.hooks.renderShop();
  game.hooks.updateUI();
  saveRunState(game, 'shop');
  return true;
}

export function syncOpeningEconomy(game) {
  if (game.mode !== 'overdrive') return;
  const economy = game.state.odEconomy;
  if (economy.fundStage !== game.state.stage) {
    economy.fundStage = game.state.stage;
    economy.fundPrincipal = 0;
    economy.fundReturn = 0;
  }
  if (hasRelic(game, 'risk_fund') && !economy.fundPrincipal) {
    economy.fundPrincipal = Math.floor(game.state.coins / 5);
    game.state.coins -= economy.fundPrincipal;
    if (economy.fundPrincipal) {
      game.hooks.toast(game.hooks.t('toast.riskFundInvest', { amount: economy.fundPrincipal }), '#ffb020');
    }
  } else if (!hasRelic(game, 'risk_fund') && economy.fundPrincipal) {
    game.state.coins += economy.fundPrincipal;
    economy.fundPrincipal = 0;
  }
  if (hasRelic(game, 'gold_compression')) economy.compression = true;
}

export function awardGold(game, relic, amount) {
  game.state.coins += amount;
  game.hooks.relicProc(relic);
  game.hooks.pulseCoin();
}
