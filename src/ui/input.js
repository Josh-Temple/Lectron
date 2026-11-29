import { waveTempo } from '../data/config.js';
import { activateCell } from '../core/simulation.js';

export function createInput({
  game,
  doc,
  win,
  canvas,
  audio,
  updateUI,
  closeModal,
  closeLoadoutSheet
}) {
  const keyboardCell = { r: 0, c: 0 };
  let pointerTap = null;
  let turboHold = null;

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
    const content = d
      ? '残耐久 ' + Math.max(1, d.burstLv - d.lv) + '、' + d.type + (d.frozen ? '、凍結' : '') + (d.armor ? '、装甲 ' + d.armor : '')
      : game.bumpers[r]?.[c] ? '偏向板 ' + game.bumpers[r][c] : '空き';
    doc.getElementById('boardCell').textContent = (r + 1) + '行 ' + (c + 1) + '列、' + content + (game.state.busy ? '、連鎖中' : '');
  }

  function playbackTempo() {
    if (game.mode !== 'overdrive' || !game.state.busy) return 1;
    const manual = turboHold && nowMs() >= turboHold.readyAt ? 3 : 1;
    return waveTempo(1 + game.state.refillsThisTap) * manual;
  }

  function clearPointers() {
    pointerTap = null;
    turboHold = null;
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
    });
    canvas.addEventListener('pointermove', e => {
      if (pointerTap?.id === e.pointerId && Math.hypot(e.clientX - pointerTap.x, e.clientY - pointerTap.y) > 12) {
        pointerTap = null;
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

    for (const modalId of ['tuneOverlay', 'helpOverlay']) {
      const ov = doc.getElementById(modalId);
      ov.addEventListener('keydown', e => {
        if (e.key === 'Escape') { e.preventDefault(); closeModal(modalId); }
      });
      ov.addEventListener('click', e => {
        if (e.target === ov && !(modalId === 'tuneOverlay' && game.state.peekMode)) closeModal(modalId);
      });
    }

    doc.addEventListener('keydown', e => {
      if (e.key !== 'Escape') return;
      if (doc.getElementById('helpOverlay').classList.contains('open')) {
        e.preventDefault(); closeModal('helpOverlay');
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
    clampKeyboardCell,
    describeKeyboardCell,
    playbackTempo,
    clearPointers,
    cancelArmedTool,
    bindEvents
  };
}
