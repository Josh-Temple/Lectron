import { renderGamepadHintHtml } from './icons.js';
import { activateCell } from '../core/simulation.js';
import { curInv } from '../core/state.js';

const DEADZONE = 0.35;
const REPEAT_INITIAL_MS = 280;
const REPEAT_STEP_MS = 110;

export function createGamepad({
  game,
  doc,
  win,
  input,
  modals,
  loadout,
  shop,
  audio,
  t,
  onUserInteraction = () => {}
}) {
  const prevButtons = new Map();
  let lastDir = null;
  let nextRepeatAt = 0;
  let turboActive = false;

  function setInputMode(mode) {
    if (!doc?.body?.dataset) return;
    if (doc.body.dataset.inputMode !== mode) {
      doc.body.dataset.inputMode = mode;
      updateHintBar();
    }
  }

  function activeOverlayId() {
    for (const id of ['confirmOverlay', 'relicDraftOverlay', 'breakthroughOverlay', 'victoryOverlay', 'tutorialOverlay', 'rankingOverlay', 'codexOverlay', 'helpOverlay', 'customOverlay', 'tuneOverlay', 'shopOverlay', 'resultOverlay', 'titleOverlay']) {
      if (doc.getElementById(id)?.classList.contains('open')) return id;
    }
    return null;
  }

  function updateHintBar() {
    const hint = doc.getElementById('gamepadHint');
    if (!hint) return;
    const isPad = doc.body?.dataset?.inputMode === 'gamepad';
    hint.hidden = !isPad;
    if (!isPad) return;
    const ov = activeOverlayId();
    const raw = ov ? t('gamepad.hintModal') : (game.mode === 'overdrive' ? t('gamepad.hintOverdrive') : t('gamepad.hintTactical'));
    hint.innerHTML = renderGamepadHintHtml(raw);
  }

  function focusablesIn(root) {
    if (!root || typeof root.querySelectorAll !== 'function') return [];
    const list = Array.from(root.querySelectorAll('button:not([disabled]), [tabindex="0"], input:not([disabled])'));
    return list.filter(el => !el.hidden);
  }

  function moveFocusInContainer(container, delta) {
    const items = focusablesIn(container);
    if (!items.length) return;
    const idx = items.indexOf(doc.activeElement);
    const nextIdx = idx < 0 ? (delta > 0 ? 0 : items.length - 1) : (idx + delta + items.length) % items.length;
    items[nextIdx]?.focus?.();
  }

  function moveCombatCursor(dr, dc) {
    input.clampKeyboardCell();
    const max = Math.max(0, game.state.gridSize - 1);
    input.keyboardCell.r = Math.max(0, Math.min(max, input.keyboardCell.r + dr));
    input.keyboardCell.c = Math.max(0, Math.min(max, input.keyboardCell.c + dc));
    input.describeKeyboardCell();
  }

  function cycleTool(dir = 1) {
    const tools = curInv(game).tools;
    if (!tools.length || game.state.busy) return;
    const bar = doc.getElementById('toolBar');
    const buttons = bar?.children || [];
    if (!buttons.length) return;
    const curIdx = tools.indexOf(game.state.activeTool);
    const nextIdx = curIdx < 0 ? (dir > 0 ? 0 : buttons.length - 1) : (curIdx + dir + buttons.length) % buttons.length;
    buttons[nextIdx]?.click?.();
  }

  function handleDirection(dr, dc) {
    const ov = activeOverlayId();
    if (ov) {
      moveFocusInContainer(doc.getElementById(ov), dr + dc >= 0 ? 1 : -1);
      return;
    }
    if (game.mode === 'tactical' && game.tacticalRoute && game.tacticalRoute.phase !== 'stage') {
      moveFocusInContainer(doc.getElementById('routePanel'), dr + dc >= 0 ? 1 : -1);
      return;
    }
    moveCombatCursor(dr, dc);
  }

  function handleButtonPress(idx) {
    onUserInteraction();
    setInputMode('gamepad');
    const ov = activeOverlayId();
    const onRoute = !ov && game.mode === 'tactical' && game.tacticalRoute && game.tacticalRoute.phase !== 'stage';

    // A (0): Confirm / Activate cell
    if (idx === 0) {
      if (ov || onRoute) {
        const container = doc.getElementById(ov || 'routePanel');
        const active = doc.activeElement;
        if (active && typeof active.click === 'function' && (!container || container.contains?.(active))) {
          active.click();
        } else {
          const items = focusablesIn(container);
          items[0]?.click?.();
        }
      } else {
        input.clampKeyboardCell();
        activateCell(game, input.keyboardCell.r, input.keyboardCell.c);
      }
      return;
    }

    // B (1): Cancel tool / Close modal
    if (idx === 1) {
      if (ov && ov !== 'titleOverlay' && ov !== 'breakthroughOverlay' && ov !== 'relicDraftOverlay' && ov !== 'victoryOverlay') {
        if (ov === 'shopOverlay') {
          doc.getElementById('shopExit')?.click?.();
        } else if (ov === 'resultOverlay') {
          doc.getElementById('btnResultTitle')?.click?.();
        } else if (ov === 'confirmOverlay') {
          modals.confirmModalCancel?.();
        } else {
          modals.closeModal(ov);
        }
      } else if (!ov) {
        if (game.state.activeTool) input.cancelArmedTool();
        else loadout.closeLoadoutSheet();
      }
      return;
    }

    // X (2): Cycle tool / Shop reroll / Copy result share
    if (idx === 2) {
      if (ov === 'shopOverlay') shop.rerollShop();
      else if (ov === 'resultOverlay') modals.copyRunShare();
      else if (!ov && !onRoute) cycleTool(1);
      return;
    }

    // Y (3): Toggle loadout
    if (idx === 3) {
      if (!ov) loadout.toggleLoadoutSheet();
      return;
    }

    // LB (4) / RB (5): Tool prev/next or focus prev/next
    if (idx === 4 || idx === 5) {
      const dir = idx === 4 ? -1 : 1;
      if (ov || onRoute) {
        moveFocusInContainer(doc.getElementById(ov || 'routePanel'), dir);
      } else {
        cycleTool(dir);
      }
      return;
    }

    // Select / View (8): Help toggle
    if (idx === 8) {
      if (ov === 'helpOverlay') modals.closeModal('helpOverlay');
      else modals.openHelp();
      return;
    }

    // Start / Menu (9): Settings toggle
    if (idx === 9) {
      if (ov === 'tuneOverlay') modals.closeModal('tuneOverlay');
      else modals.openTuning();
    }
  }

  function readPad() {
    const getPads = win?.navigator?.getGamepads;
    if (typeof getPads !== 'function') return null;
    let pads;
    try {
      pads = getPads.call(win.navigator);
    } catch (_) {
      return null;
    }
    if (!pads) return null;
    for (let i = 0; i < pads.length; i++) {
      if (pads[i]) return pads[i];
    }
    return null;
  }

  function poll(ts = 0) {
    const pad = readPad();
    if (!pad) {
      if (turboActive) {
        turboActive = false;
        input.setGamepadTurbo?.(false);
      }
      return;
    }

    const btns = pad.buttons || [];
    const axes = pad.axes || [];
    const isPressed = i => {
      const b = btns[i];
      if (!b) return false;
      return typeof b === 'object' ? Boolean(b.pressed || b.value > 0.5) : Boolean(b);
    };

    // Edge-triggered buttons
    for (const idx of [0, 1, 2, 3, 4, 5, 8, 9]) {
      const down = isPressed(idx);
      const wasDown = prevButtons.get(idx) || false;
      prevButtons.set(idx, down);
      if (down && !wasDown) handleButtonPress(idx);
    }

    // RT (7): Hold for OVERDRIVE 3x turbo
    const rt = isPressed(7);
    if (rt !== turboActive) {
      turboActive = rt;
      if (rt) {
        onUserInteraction();
        setInputMode('gamepad');
      }
      input.setGamepadTurbo?.(rt);
    }

    // D-pad (12..15) + Left Stick (axes[0], axes[1])
    let dr = 0;
    let dc = 0;
    if (isPressed(12) || (axes[1] ?? 0) < -DEADZONE) dr = -1;
    else if (isPressed(13) || (axes[1] ?? 0) > DEADZONE) dr = 1;
    else if (isPressed(14) || (axes[0] ?? 0) < -DEADZONE) dc = -1;
    else if (isPressed(15) || (axes[0] ?? 0) > DEADZONE) dc = 1;

    const dirKey = dr || dc ? `${dr},${dc}` : null;
    if (!dirKey) {
      lastDir = null;
      nextRepeatAt = 0;
    } else if (dirKey !== lastDir) {
      onUserInteraction();
      setInputMode('gamepad');
      lastDir = dirKey;
      nextRepeatAt = ts + REPEAT_INITIAL_MS;
      handleDirection(dr, dc);
    } else if (ts >= nextRepeatAt) {
      nextRepeatAt = ts + REPEAT_STEP_MS;
      handleDirection(dr, dc);
    }
  }

  return {
    poll,
    setInputMode,
    updateHintBar,
    isTurboActive: () => turboActive
  };
}
