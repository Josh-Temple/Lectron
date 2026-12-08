import { CORE_MAP, normalizeCoreId } from '../data/cores.js';
import { relicIcon, roleBadgeHtml } from '../data/relics.js';
import { renderIcon } from './icons.js';

export function buildActiveCoreCardHtml(coreId, t) {
  const cid = normalizeCoreId(coreId);
  const coreCfg = CORE_MAP[cid];
  return (
    `<span class="core-summary-icon">${renderIcon(coreCfg.icon, { size: 22 })}</span>` +
    `<span class="core-summary-bar" aria-hidden="true"></span>` +
    `<span class="core-summary-text">` +
      `<span class="active-core-kicker">${t('core.activeLabel')}</span>` +
      `<strong class="core-summary-name">${t(`core.${cid}.name`)}</strong>` +
      `<span class="core-summary-desc">${t(`core.${cid}.desc`)}</span>` +
    `</span>`
  );
}
import {
  curInv,
  maxSlots,
  overdriveStartingTaps,
  relicCatalog,
  saveRunState,
  shouldAutosaveStage
} from '../core/state.js';
import { syncOpeningEconomy } from '../core/economy.js';

export function createLoadout({
  game,
  doc,
  audio,
  t,
  renderMutationStatus,
  renderTacticalRoute,
  updateUI,
  isWideCockpit = () => false
}) {
  function closeLoadoutSheet() {
    if (isWideCockpit()) return;
    if (game.mode === 'tactical' && game.tacticalRoute && game.tacticalRoute.phase !== 'stage') return;
    const sheet = doc.getElementById('loadoutSheet');
    if (sheet.contains(doc.activeElement)) doc.getElementById('relicDeck').focus();
    sheet.classList.remove('open');
    sheet.inert = true;
    doc.getElementById('relicDeck').setAttribute('aria-expanded', 'false');
  }

  function renderLoadout() {
    const { state } = game;
    const canEdit = !state.tappedThisStage && !state.busy && !state.runOver && !state.stageCleared;
    const inv = curInv(game);
    const cat = relicCatalog(game);
    const sheet = doc.getElementById('loadoutSheet');
    sheet.classList.toggle('locked-sheet', !canEdit);
    doc.getElementById('eqCount').textContent = `${inv.equipped.length}/${maxSlots(game)}`;
    doc.getElementById('loadoutNote').textContent = canEdit
      ? t('loadout.noteUnlocked')
      : t('loadout.noteLocked');
    renderMutationStatus();
    const coreCard = doc.getElementById('loadoutActiveCore');
    if (coreCard) {
      coreCard.innerHTML = buildActiveCoreCardHtml(state.coreId, t);
    }

    const eqBox = doc.getElementById('equippedList');
    const bnBox = doc.getElementById('benchList');
    eqBox.innerHTML = '';
    bnBox.innerHTML = '';

    inv.equipped.forEach(id => {
      const r = cat.find(x => x.id === id);
      if (!r) return;
      const div = doc.createElement('div');
      div.className = 'card equipped' + (game.mode === 'overdrive' && r.rarity ? ' rarity-' + r.rarity : '');
      div.innerHTML = `<div class="card-icon">${relicIcon(r.id)}</div>
        <div class="card-info"><div class="card-title-row"><span class="card-name">${t(`relic.${r.id}.name`)}</span>${roleBadgeHtml('relic', r, t)}</div><div class="card-desc">${t(`relic.${r.id}.desc`)}</div></div>
        <button class="btn-ghost" ${!canEdit ? 'disabled' : ''}>${t('loadout.unequip')}</button>`;
      div.querySelector('button').onclick = () => {
        if (!canEdit) return;
        inv.equipped = inv.equipped.filter(x => x !== id);
        if (id === 'one_shot_pulse' || id === 'glass_accelerator' || id === 'pulse_compress') state.taps = overdriveStartingTaps(game);
        if (id === 'risk_fund' || id === 'gold_compression') syncOpeningEconomy(game);
        audio.mechClick('equip');
        renderLoadout();
        updateUI();
        if (game.mode === 'tactical' && game.tacticalRoute.phase !== 'stage') {
          if (game.tacticalRoute.phase === 'lab') renderTacticalRoute();
          saveRunState(game, 'route');
        } else if (shouldAutosaveStage(game)) saveRunState(game, 'stage');
      };
      eqBox.appendChild(div);
    });
    if (inv.equipped.length === 0) eqBox.innerHTML = `<div style="font-size:11px;color:var(--mute)">${t('loadout.emptyEquipped')}</div>`;

    const bench = inv.owned.filter(id => !inv.equipped.includes(id));
    bench.forEach(id => {
      const r = cat.find(x => x.id === id);
      if (!r) return;
      const div = doc.createElement('div');
      div.className = 'card' + (game.mode === 'overdrive' && r.rarity ? ' rarity-' + r.rarity : '');
      div.innerHTML = `<div class="card-icon">${relicIcon(r.id)}</div>
        <div class="card-info"><div class="card-title-row"><span class="card-name">${t(`relic.${r.id}.name`)}</span>${roleBadgeHtml('relic', r, t)}</div><div class="card-desc">${t(`relic.${r.id}.desc`)}</div></div>
        <button class="btn-primary" ${(!canEdit || inv.equipped.length >= maxSlots(game)) ? 'disabled' : ''}>${t('loadout.equip')}</button>`;
      div.querySelector('button').onclick = () => {
        if (!canEdit || inv.equipped.length >= maxSlots(game)) return;
        inv.equipped.push(id);
        if (id === 'one_shot_pulse' || id === 'glass_accelerator' || id === 'pulse_compress') state.taps = overdriveStartingTaps(game);
        if (id === 'risk_fund' || id === 'gold_compression') syncOpeningEconomy(game);
        audio.mechClick('equip');
        renderLoadout();
        updateUI();
        if (game.mode === 'tactical' && game.tacticalRoute.phase !== 'stage') {
          if (game.tacticalRoute.phase === 'lab') renderTacticalRoute();
          saveRunState(game, 'route');
        } else if (shouldAutosaveStage(game)) saveRunState(game, 'stage');
      };
      bnBox.appendChild(div);
    });
    if (bench.length === 0) bnBox.innerHTML = `<div style="font-size:11px;color:var(--mute)">${t('loadout.emptyBench')}</div>`;
  }

  function toggleLoadoutSheet() {
    const sheet = doc.getElementById('loadoutSheet');
    if (sheet.classList.contains('open')) {
      closeLoadoutSheet();
    } else {
      audio.mechClick('equip');
      renderLoadout();
      sheet.classList.add('open');
      sheet.inert = false;
      doc.getElementById('relicDeck').setAttribute('aria-expanded', 'true');
    }
  }

  function syncDesktopDock() {
    const sheet = doc.getElementById('loadoutSheet');
    const wide = isWideCockpit();
    const onRoute = game.mode === 'tactical' && game.tacticalRoute && game.tacticalRoute.phase !== 'stage';
    const targetParent = doc.getElementById(!wide && onRoute ? 'routeTray' : 'loadoutHome');
    if (targetParent && sheet.parentNode !== targetParent) targetParent.appendChild(sheet);
    if (wide) {
      sheet.classList.add('open');
      sheet.inert = false;
      doc.getElementById('btnCloseLoadout').hidden = true;
      doc.getElementById('relicDeck').setAttribute('aria-expanded', 'true');
      renderLoadout();
    } else if (!onRoute) {
      doc.getElementById('btnCloseLoadout').hidden = false;
      if (sheet.classList.contains('open')) {
        sheet.classList.remove('open');
        sheet.inert = true;
        doc.getElementById('relicDeck').setAttribute('aria-expanded', 'false');
      }
    }
  }

  return {
    toggleLoadoutSheet,
    syncDesktopDock,
    closeLoadoutSheet,
    renderLoadout
  };
}
