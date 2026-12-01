import { waveTempo } from '../data/config.js';
import { activateCell } from '../core/simulation.js';

export function createInput({
  game,
  doc,
  win,
  canvas,
  audio,
  t,
  updateUI,
  closeModal,
  closeLoadoutSheet
}) {
  const keyboardCell = { r: 0, c: 0 };
  let pointerTap = null;
  let turboHold = null;
  let gamepadTurbo = false;
  let hoverCell = null;
  let pressCell = null;

  function nowMs() {
    return (win.performance || globalThis.performance).now();
  }

  function clampKeyboardCell() {
    keyboardCell.r = Math.max(0, Math.min(game.state.gridSize - 1, keyboardCell.r));
    keyboardCell.c = Math.max(0, Math.min(game.state.gridSize - 1, keyboardCell.c));
  }

  function describeKeyboardCell() {
    clampKeyboardCell();
    const { r, c } = keyboardCell;
    const d = game.grid[r]?.[c];
    const coords = t('a11y.cellCoords', { row: r + 1, col: c + 1 });
    const content = d
      ? t('a11y.cellDrop', { rem: Math.max(1, d.burstLv - d.lv), type: d.type }) +
        (d.frozen ? t('a11y.cellFrozen') : '') +
        (d.armor ? t('a11y.cellArmor', { armor: d.armor }) : '')
      : game.bumpers[r]?.[c] ? t('a11y.cellBumper', { bumper: game.bumpers[r][c] }) : t('a11y.cellEmpty');
    doc.getElementById('boardCell').textContent = `${coords}, ${content}${game.state.busy ? t('a11y.cellBusy') : ''}`;
  }

  function playbackTempo() {
    if (game.mode !== 'overdrive' || !game.state.busy) return 1;
    const manual = (gamepadTurbo || (turboHold && nowMs() >= turboHold.readyAt)) ? 3 : 1;
    return waveTempo(1 + game.state.refillsThisTap) * manual;
  }

  function clearPointers() {
    pointerTap = null;
    turboHold = null;
    pressCell = null;
    hoverCell = null;
  }

  function cancelArmedTool() {
    if (game.state.activeTool) {
      game.state.activeTool = null;
      game.state.swapFirst = null;
      audio.mechClick('equip');
      updateUI();
    }
  }

  function bindEvents() {
    canvas.addEventListener('focus', describeKeyboardCell);
    canvas.addEventListener('keydown', e => {
      const directions = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
      if (Object.hasOwn(directions, e.key)) {
        e.preventDefault();
        keyboardCell.r += directions[e.key][0];
        keyboardCell.c += directions[e.key][1];
        describeKeyboardCell();
      } else if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        if (!e.repeat) {
          activateCell(game, keyboardCell.r, keyboardCell.c);
          describeKeyboardCell();
        }
      } else if (e.key === 'Escape') {
        e.preventDefault();
        cancelArmedTool();
        describeKeyboardCell();
      }
    });

    win.addEventListener('blur', clearPointers);
    canvas.addEventListener('contextmenu', e => {
      if (turboHold) e.preventDefault();
    });
    canvas.addEventListener('pointerdown', e => {
      if (doc.body?.dataset) doc.body.dataset.inputMode = 'pointer';
      if (!e.isPrimary || e.button !== 0) {
        clearPointers();
        return;
      }
      if (game.mode === 'overdrive' && game.state.busy) {
        turboHold = { id: e.pointerId, readyAt: nowMs() + (e.pointerType === 'touch' ? 180 : 0) };
        canvas.setPointerCapture?.(e.pointerId);
        return;
      }
      pointerTap = { id: e.pointerId, x: e.clientX, y: e.clientY };
      const pRect = canvas.getBoundingClientRect();
      if (pRect.width > 0 && pRect.height > 0) {
        const pc = Math.floor((e.clientX - pRect.left) / pRect.width * game.state.gridSize);
        const pr = Math.floor((e.clientY - pRect.top) / pRect.height * game.state.gridSize);
        if (pr >= 0 && pr < game.state.gridSize && pc >= 0 && pc < game.state.gridSize) pressCell = { r: pr, c: pc };
      }
    });
    canvas.addEventListener('pointermove', e => {
      if (pointerTap?.id === e.pointerId && Math.hypot(e.clientX - pointerTap.x, e.clientY - pointerTap.y) > 12) {
        pointerTap = null;
      pressCell = null;
        pressCell = null;
      }
      if (e.pointerType !== 'touch') {
        const rect = canvas.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          const c = Math.floor((e.clientX - rect.left) / rect.width * game.state.gridSize);
          const r = Math.floor((e.clientY - rect.top) / rect.height * game.state.gridSize);
          hoverCell = (r >= 0 && r < game.state.gridSize && c >= 0 && c < game.state.gridSize) ? { r, c } : null;
        }
      }
    });
    canvas.addEventListener('pointercancel', clearPointers);
    canvas.addEventListener('pointerleave', clearPointers);
    canvas.addEventListener('lostpointercapture', clearPointers);
    canvas.addEventListener('pointerup', e => {
      if (turboHold?.id === e.pointerId) {
        turboHold = null;
        return;
      }
      if (!pointerTap || pointerTap.id !== e.pointerId) return;
      pointerTap = null;
      const rect = canvas.getBoundingClientRect();
      const c = Math.floor((e.clientX - rect.left) / rect.width * game.state.gridSize);
      const r = Math.floor((e.clientY - rect.top) / rect.height * game.state.gridSize);
      activateCell(game, r, c);
    });

    for (const modalId of ['tuneOverlay', 'customOverlay', 'helpOverlay', 'codexOverlay']) {
      const ov = doc.getElementById(modalId);
      ov.addEventListener('keydown', e => {
        if (e.key === 'Escape') { e.preventDefault(); closeModal(modalId); }
      });
      ov.addEventListener('click', e => {
        if (e.target === ov && !(modalId === 'customOverlay' && game.state.peekMode)) closeModal(modalId);
      });
    }

    doc.addEventListener('keydown', e => {
      if (e.key !== 'Escape') return;
      if (doc.getElementById('codexOverlay')?.classList.contains('open')) {
        e.preventDefault(); closeModal('codexOverlay');
      } else if (doc.getElementById('helpOverlay').classList.contains('open')) {
        e.preventDefault(); closeModal('helpOverlay');
      } else if (doc.getElementById('customOverlay').classList.contains('open')) {
        e.preventDefault(); closeModal('customOverlay');
      } else if (doc.getElementById('tuneOverlay').classList.contains('open')) {
        e.preventDefault(); closeModal('tuneOverlay');
      } else if (doc.getElementById('loadoutSheet').classList.contains('open') &&
          (game.mode !== 'tactical' || game.tacticalRoute.phase === 'stage')) {
        e.preventDefault(); closeLoadoutSheet();
      }
    });

    for (const id of ['statusStrip', 'relicDeck']) {
      const el = doc.getElementById(id);
      el.addEventListener('keydown', e => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (!e.repeat) el.click(); }
      });
    }
  }

  return {
    keyboardCell,
    getPreviewCell: () => pressCell || hoverCell,
    clampKeyboardCell,
    describeKeyboardCell,
    playbackTempo,
    setGamepadTurbo: active => { gamepadTurbo = Boolean(active); },
    clearPointers,
    cancelArmedTool,
    bindEvents
  };
}
