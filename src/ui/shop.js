import { MAX_GOLD_PRICE, formatGold } from '../data/config.js';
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
  showToast,
  pulseCoin,
  renderMutationStatus,
  updateUI,
  closeModal
}) {
  function updateShopHeading() {
    const { state } = game;
    const tactical = game.mode === 'tactical';
    doc.getElementById('shopExit').textContent = tactical ? '立ち去る' : '次のステージへ ▶';
    doc.getElementById('shopTitle').textContent = tactical
      ? '◈ 量子ショップ' : `STAGE ${String(state.stage).padStart(2, '0')} CLEAR · SHOP`;
    doc.getElementById('shopSummary').textContent = tactical
      ? (blessingRank(game, 'discount') ? `量子優待 ×${blessingRank(game, 'discount')} 適用中` : '購入・リロール後も「立ち去る」で進行に戻れます。')
      : `クリア報酬 +${state.shopBaseReward}🪙` + (state.shopTapBonus ? ` / 残タップボーナス +${state.shopTapBonus}🪙` : '') +
        ' · 獲得レリックは控えにも保存され次ステージ前に自由に付け替え可能';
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
      const deltaText = maxed ? `Lv.${lv} (MAX)` : formatUpgradeDelta(u.id, lv, tuning.probMult);
      card.innerHTML = `<div class="card-icon" style="font-size:13px;font-weight:900;color:var(--cyan);">${u.icon}</div>
        <div class="card-info">
          <div class="card-title-row"><span class="card-name">${u.name}</span>${roleBadgeHtml('upgrade', u)}</div>
          <div class="upg-delta">${deltaText}</div>
          <div class="card-desc">${u.desc}</div>
        </div>
        <button class="btn-amber" data-upg-id="${u.id}" aria-label="${u.name} ${maxed ? '上限' : formatGold(price) + ' GOLD'}" ${maxed || state.coins < price ? 'disabled' : ''}>${maxed ? 'MAX' : formatGold(price) + '🪙'}</button>`;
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
    if (game.mode === 'overdrive') {
      const rewards = [`クリア報酬 +${state.shopBaseReward}🪙`, `累計支出 ${formatGold(state.odEconomy.spent)}🪙`];
      rewards.push(`利子 +${state.shopInterest}🪙`);
      if (state.shopTapBonus) rewards.push(`残パルス換金 +${state.shopTapBonus}🪙`);
      if (state.odEconomy.fundReturn) rewards.push(`投資返還 +${formatGold(state.odEconomy.fundReturn)}🪙`);
      if (state.shopMarkup) rewards.push('ブラックマーケット 価格+25%');
      doc.getElementById('shopSummary').textContent = rewards.join(' / ');
      const saving = !state.shopSpent ? `（倹約 +${state.shopSavingBonus}🪙）` : '';
      doc.getElementById('shopExit').textContent = `次のステージへ${saving} ▶`;
    }
    renderMutationStatus();
    const rrBtn = doc.getElementById('btnReroll');
    rrBtn.textContent = `🎲 リロール (${formatGold(state.rerollCost)}🪙)`;
    rrBtn.disabled = state.coins < state.rerollCost;
    const list = doc.getElementById('shopItems');
    list.innerHTML = '';
    game.shopOffers.forEach((o) => {
      const div = doc.createElement('div');
      div.className = `card kind-${o.kind}` + (game.mode === 'overdrive' && o.item.rarity ? ' rarity-' + o.item.rarity : '');
      const price = shopPrice(game, o);
      const iconHtml = o.kind === 'relic'
        ? relicIcon(o.item.id)
        : (o.kind === 'tool' ? o.item.icon : (o.kind === 'mutation' ? '✦' : '+3'));
      div.innerHTML = `<div class="card-icon" style="font-size:13px;font-weight:900;">${iconHtml}</div>
        <div class="card-info"><div class="card-title-row"><span class="card-name">${o.item.name}</span>${roleBadgeHtml(o.kind, o.item)}</div><div class="card-desc">${o.item.desc}</div></div>
        <button class="btn-amber" ${o.bought || state.coins < price ? 'disabled' : ''}>${o.bought ? '済' : price + '🪙'}</button>`;
      div.querySelector('button').onclick = () => {
        if (o.bought || state.coins < price) return;
        if (o.kind === 'tool' && curInv(game).tools.length >= 3) {
          showToast('ツール枠（最大3枠）がいっぱいです', '#ff2e7e');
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
    state.shopBaseReward = baseReward;
    state.shopTapBonus = tapBonus;
    state.shopInterest = interest;
    state.shopSpent = false;
    state.shopSavingBonus = game.mode === 'overdrive' ? 3 + (hasRelic(game, 'saver_wallet') ? 4 : 0) : 0;
    generateShopOffers(game);
    updateShopHeading();
    renderShop();
    doc.getElementById('shopOverlay').classList.add('open');
    saveRunState(game, 'shop');
  }

  function rerollShop() {
    const { state } = game;
    if (!doc.getElementById('shopOverlay').classList.contains('open') || state.coins < state.rerollCost) return;
    spendShopGold(game, state.rerollCost);
    state.rerollCost = game.mode === 'overdrive' ? Math.min(MAX_GOLD_PRICE, state.rerollCost * 2) : state.rerollCost + 1;
    audio.mechClick('buy');
    generateShopOffers(game);
    renderShop();
    updateUI();
    saveRunState(game, 'shop');
  }

  function nextStageFromShop() {
    const { state } = game;
    if (!doc.getElementById('shopOverlay').classList.contains('open')) return;
    if (game.mode === 'overdrive' && !state.shopSpent) {
      state.coins += state.shopSavingBonus;
      showToast(`倹約ボーナス +${state.shopSavingBonus}🪙`, '#ffb020');
      pulseCoin();
    }
    audio.mechClick('equip');
    closeModal('shopOverlay');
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
