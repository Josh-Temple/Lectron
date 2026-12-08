import { renderIcon } from './icons.js';
import { ascensionEffects } from '../data/ascension.js';
import { MAX_GOLD_PRICE, formatGold } from '../data/config.js';
import { OVERDRIVE_PROTOCOLS, OVERDRIVE_PROTOCOL_MAP } from '../data/anomalies.js';
import { relicIcon, roleBadgeHtml } from '../data/relics.js';
import {
  OVERDRIVE_UPGRADES,
  OVERDRIVE_UPGRADE_MAX_LV,
  calcUpgradeCost,
  formatUpgradeDelta
} from '../data/upgrades.js';
import { curInv, hasRelic, saveRunState } from '../core/state.js';
import { blessingRank, completeTacticalCard } from '../core/tactical.js';
import {
  acquireRelic,
  buyOverdriveUpgrade,
  generateShopOffers,
  shopPrice,
  spendShopGold
} from '../core/economy.js';
import { startStage } from '../core/simulation.js';

export function createShop({
  game,
  doc,
  audio,
  t,
  showToast,
  pulseCoin,
  renderMutationStatus,
  updateUI,
  closeModal,
  syncOnboardingBanner,
  advanceOnboardingFromShop
}) {
  function offerName(o) {
    if (o.kind === 'relic') return t(`relic.${o.item.id}.name`);
    if (o.kind === 'mutation') return t(`mut.${o.item.id}.name`);
    if (o.kind === 'tool') return t(`tool.${o.item.id}.name`);
    return t('shop.buyTapsName');
  }

  function offerDesc(o) {
    if (o.kind === 'relic') return t(`relic.${o.item.id}.desc`);
    if (o.kind === 'mutation') return t(`mut.${o.item.id}.desc`);
    if (o.kind === 'tool') return t(`tool.${o.item.id}.desc`);
    return t('shop.buyTapsDesc');
  }

  function updateShopHeading() {
    const { state } = game;
    const tactical = game.mode === 'tactical';
    doc.getElementById('shopExit').textContent = tactical ? t('shop.exitTac') : t('shop.exitOvd', { saving: '' });
    const riskBtn = doc.getElementById('shopRiskExit');
    if (riskBtn) {
      if (tactical) {
        riskBtn.hidden = true;
      } else {
        if (!state.offeredProtocol || !OVERDRIVE_PROTOCOL_MAP[state.offeredProtocol]) {
          state.offeredProtocol = OVERDRIVE_PROTOCOLS[Math.floor(game.rng() * OVERDRIVE_PROTOCOLS.length)].id;
        }
        riskBtn.hidden = false;
        riskBtn.textContent = t(`shop.riskExit.${state.offeredProtocol}`);
      }
    }
    doc.getElementById('shopTitle').textContent = tactical
      ? t('shop.titleTac')
      : t('shop.titleOvd', { num: String(state.stage).padStart(2, '0') });
    doc.getElementById('shopSummary').textContent = tactical
      ? (blessingRank(game, 'discount') ? t('shop.summaryTacDiscount', { rank: blessingRank(game, 'discount') }) : t('shop.summaryTacDefault'))
      : t('shop.summaryOvdInit', {
        base: state.shopBaseReward,
        tapPart: state.shopTapBonus ? t('shop.summaryOvdInitTap', { bonus: state.shopTapBonus }) : ''
      });
  }

  function renderUpgrades() {
    const { state, tuning } = game;
    const section = doc.getElementById('shopUpgrades');
    section.hidden = game.mode !== 'overdrive';
    const list = doc.getElementById('upgradeItems');
    list.innerHTML = '';
    if (section.hidden) return;
    const upgs = state.inv.overdrive.upgrades;
    OVERDRIVE_UPGRADES.forEach((u, idx) => {
      const lv = upgs[u.id] || 0;
      const maxed = lv >= OVERDRIVE_UPGRADE_MAX_LV;
      const price = shopPrice(game, { item: { cost: calcUpgradeCost(u.id, lv) } });
      const card = doc.createElement('div');
      card.className = 'card kind-upgrade upgrade-card';
      const uName = t(`upg.${u.id}.name`);
      const uDesc = t(`upg.${u.id}.desc`);
      const deltaText = maxed ? t('upg.delta.max', { lv }) : formatUpgradeDelta(u.id, lv, tuning.probMult, t);
      card.innerHTML = `<div class="card-icon" style="color:var(--cyan);">${renderIcon(u.icon, { size: 16 })}</div>
        <div class="card-info">
          <div class="card-title-row"><span class="card-name">${uName}</span>${roleBadgeHtml('upgrade', u, t)}</div>
          <div class="upg-delta">${deltaText}</div>
          <div class="card-desc">${uDesc}</div>
        </div>
        <button class="btn-amber" data-upg-id="${u.id}" aria-label="${uName} ${maxed ? t('shop.maxAria') : formatGold(price) + ' GOLD'}" ${maxed || (state.coins - price) < (game.mode === 'overdrive' && hasRelic(game, 'debt_engine') ? -30 : 0) ? 'disabled' : ''}>${maxed ? t('shop.max') : formatGold(price) + 'G'}</button>`;
      card.querySelector('button').onclick = () => {
        if (!doc.getElementById('shopOverlay').classList.contains('open')) return;
        if (buyOverdriveUpgrade(game, u.id)) {
          doc.getElementById('upgradeItems').children[idx]?.querySelector('button')?.focus();
        }
      };
      list.appendChild(card);
    });
  }

  function renderShop() {
    const { state } = game;
    doc.getElementById('shopCoins').textContent = formatGold(state.coins);
    const bossChip = doc.getElementById('shopBossChip');
    if (bossChip) {
      const showBossBonus = game.mode === 'overdrive' && !!state.shopBossGuarantee;
      bossChip.hidden = !showBossBonus;
      bossChip.textContent = showBossBonus ? t('shop.bossGuaranteeChip') : '';
    }
    if (game.mode === 'overdrive') {
      const rewards = [
        t('shop.summaryOvdBase', { base: state.shopBaseReward }),
        t('shop.summaryOvdSpent', { spent: formatGold(state.odEconomy.spent) }),
        t('shop.summaryOvdInterest', { interest: state.shopInterest })
      ];
      if (state.shopTapBonus) rewards.push(t('shop.summaryOvdTapBonus', { bonus: state.shopTapBonus }));
      if (state.odEconomy.fundReturn) rewards.push(t('shop.summaryOvdFundReturn', { amount: formatGold(state.odEconomy.fundReturn) }));
      if (state.shopMarkup) rewards.push(t('shop.summaryOvdMarkup'));
      if (state.shopBossGuarantee) rewards.push(t('shop.summaryOvdBossGuarantee'));
      doc.getElementById('shopSummary').textContent = rewards.join(' / ');
      const saving = !state.shopSpent ? t('shop.savingTag', { amount: state.shopSavingBonus }) : '';
      doc.getElementById('shopExit').textContent = t('shop.exitOvd', { saving });
    }
    renderMutationStatus();
    const rrBtn = doc.getElementById('btnReroll');
    const hasFreeReroll = (state.freeRerolls || 0) > 0;
    const shownRerollCost = hasFreeReroll ? 0 : state.rerollCost;
    rrBtn.textContent = t('shop.reroll', { cost: formatGold(shownRerollCost) });
    const minCoins = game.mode === 'overdrive' && hasRelic(game, 'debt_engine') ? -30 : 0;
    rrBtn.disabled = !hasFreeReroll && (state.coins - state.rerollCost < minCoins);
    const list = doc.getElementById('shopItems');
    list.innerHTML = '';
    game.shopOffers.forEach((o) => {
      const div = doc.createElement('div');
      div.className = `card kind-${o.kind}` + (game.mode === 'overdrive' && o.item.rarity ? ' rarity-' + o.item.rarity : '');
      const price = shopPrice(game, o);
      const iconHtml = o.kind === 'relic'
        ? relicIcon(o.item.id)
        : (o.kind === 'tool' ? renderIcon(o.item.icon, { size: 16 }) : (o.kind === 'mutation' ? renderIcon('mut_star', { size: 16 }) : '+3'));
      div.innerHTML = `<div class="card-icon" style="font-size:13px;font-weight:900;">${iconHtml}</div>
        <div class="card-info"><div class="card-title-row"><span class="card-name">${offerName(o)}</span>${roleBadgeHtml(o.kind, o.item, t)}</div><div class="card-desc">${offerDesc(o)}</div></div>
        <button class="btn-amber" ${o.bought || (state.coins - price) < (game.mode === 'overdrive' && hasRelic(game, 'debt_engine') ? -30 : 0) ? 'disabled' : ''}>${o.bought ? t('shop.bought') : price + 'G'}</button>`;
      div.querySelector('button').onclick = () => {
        if (o.bought || (state.coins - price) < (game.mode === 'overdrive' && hasRelic(game, 'debt_engine') ? -30 : 0)) return;
        if (o.kind === 'tool' && curInv(game).tools.length >= 3) {
          showToast(t('toast.toolFull'), '#ff2e7e');
          return;
        }
        spendShopGold(game, price);
        o.bought = true;
        if (o.kind === 'relic') {
          acquireRelic(game, o.item);
        } else if (o.kind === 'mutation') {
          curInv(game).mutations[o.item.id]++;
        } else if (o.kind === 'tool') {
          curInv(game).tools.push(o.item.id);
        } else if (o.kind === 'taps') {
          state.taps = Math.min(state.maxTaps, state.taps + 3);
        }
        audio.mechClick('buy');
        renderShop();
        updateUI();
        saveRunState(game, 'shop');
      };
      list.appendChild(div);
    });
    renderUpgrades();
  }

  function openShop(baseReward = 0, tapBonus = 0, interest = 0) {
    const { state } = game;
    state.rerollCost = 2;
    const ascExtra = ascensionEffects(state.ascension).rerollExtra;
    if (ascExtra > 0) state.rerollCost += ascExtra;
    if (state.coreId === 'broker') state.freeRerolls = (state.freeRerolls || 0) + 1;
    state.shopBaseReward = baseReward;
    state.shopTapBonus = tapBonus;
    state.shopInterest = interest;
    state.shopSpent = false;
    state.shopSavingBonus = game.mode === 'overdrive' ? 3 + (hasRelic(game, 'saver_wallet') ? 4 : 0) : 0;
    const guaranteeEpicPlus = game.mode === 'overdrive' && Boolean(state.bossMod);
    generateShopOffers(game, { guaranteeEpicPlus });
    updateShopHeading();
    renderShop();
    doc.getElementById('shopOverlay').classList.add('open');
    syncOnboardingBanner?.();
    saveRunState(game, 'shop');
  }

  function rerollShop() {
    const { state } = game;
    const free = (state.freeRerolls || 0) > 0;
    const minCoins = game.mode === 'overdrive' && hasRelic(game, 'debt_engine') ? -30 : 0;
    if (!doc.getElementById('shopOverlay').classList.contains('open') || (!free && state.coins - state.rerollCost < minCoins)) return;
    if (free) {
      state.freeRerolls--;
    } else {
      spendShopGold(game, state.rerollCost);
      state.rerollCost = game.mode === 'overdrive' ? Math.min(MAX_GOLD_PRICE, state.rerollCost * 2) : state.rerollCost + 1;
    }
    if (game.mode === 'overdrive' && hasRelic(game, 'reroll_reactor')) {
      state.rerollWaveBonus = Math.min(3.0, Number(((state.rerollWaveBonus || 0) + 0.3).toFixed(2)));
      game.hooks.relicProc('reroll_reactor');
    }
    if (game.mode === 'overdrive' && hasRelic(game, 'reroll_charge')) {
      state.rerollCharges = Math.min(8, (state.rerollCharges || 0) + 2);
      game.hooks.relicProc('reroll_charge');
    }
    audio.mechClick('buy');
    generateShopOffers(game, { guaranteeEpicPlus: false });
    renderShop();
    updateUI();
    saveRunState(game, 'shop');
  }

  function nextStageFromShop(useRiskProtocol = false) {
    const { state } = game;
    if (!doc.getElementById('shopOverlay').classList.contains('open')) return;
    if (game.mode === 'overdrive') {
      state.activeProtocol = useRiskProtocol ? (state.offeredProtocol || 'bounty') : null;
      state.offeredProtocol = null;
      state.shopBossGuarantee = false;
      state.pendingRelicDraft = [];
      state.brokerDiscount = 0;
    }
    if (game.mode === 'overdrive' && !state.shopSpent) {
      state.coins += state.shopSavingBonus;
      showToast(t('toast.savingBonus', { amount: state.shopSavingBonus }), '#ffb020');
      pulseCoin();
    }
    audio.mechClick('equip');
    closeModal('shopOverlay');
    advanceOnboardingFromShop?.();
    if (game.mode === 'tactical') {
      if (game.tacticalRoute.active === 'legacy') state.stage++;
      completeTacticalCard(game);
    } else {
      state.stage++;
      startStage(game, false);
    }
  }

  return {
    updateShopHeading,
    renderUpgrades,
    renderShop,
    openShop,
    rerollShop,
    nextStageFromShop
  };
}
