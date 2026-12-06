import { getAreaTheme } from '../data/config.js';
import { hasRelic } from '../core/state.js';
import { traceTacticalRangePreview } from '../core/simulation.js';
import { CLOUD_SAMPLES, getCloudHex, getCloudKey, stampCloud } from './sprites.js';

export function drawRoundedRect(ctx, x, y, w, h, rad) {
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

export function traceOctagon(ctx, r) {
  const s = r * 0.42;
  ctx.beginPath();
  ctx.moveTo(-s, -r); ctx.lineTo(s, -r);
  ctx.lineTo(r, -s); ctx.lineTo(r, s);
  ctx.lineTo(s, r); ctx.lineTo(-s, r);
  ctx.lineTo(-r, s); ctx.lineTo(-r, -s);
  ctx.closePath();
}

export function drawBoard({ game, ctx, canvas, doc, sprites, ts, keyboardCell, previewCell = null, clampKeyboardCell, reducedMotion }) {
  const { state, grid, bumpers, droplets, particles, rings, arcs, floaters, preferences, boardPx } = game;
  ctx.save();
  ctx.clearRect(0, 0, boardPx, boardPx);
  if (state.shake > 0.2) {
    const dx = (game.rng() - 0.5) * state.shake, dy = (game.rng() - 0.5) * state.shake;
    if (!reducedMotion()) ctx.translate(dx, dy);
  }

  const size = state.gridSize;
  const cs = boardPx / size;
  const isOvd = game.mode === 'overdrive';
  const quiet = reducedMotion();
  const tSec = quiet ? 0 : ts * 0.001;

  // 1. Recessed Dark Accelerator Cell Floor (Area Theme)
  const theme = getAreaTheme(state.stage);
  ctx.fillStyle = theme.boardFloor;
  ctx.strokeStyle = theme.gridLine;
  ctx.lineWidth = 1;
  const pad = size >= 8 ? 1.5 : 2.2;
  const radCorner = size >= 8 ? 4 : 6;
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      drawRoundedRect(ctx, c * cs + pad, r * cs + pad, cs - pad * 2, cs - pad * 2, radCorner);
      ctx.fill();
      ctx.stroke();
    }
  }

  // Boss Environmental Effects
  if (isOvd && state.bossMod && state.bossMod.id === 'wind') {
    ctx.strokeStyle = 'rgba(255, 176, 32, 0.2)';
    ctx.lineWidth = 1.5;
    const offset = quiet ? 0 : (ts * 0.09) % 48;
    ctx.beginPath();
    for (let row = 0; row < size; row++) {
      const y = (row + 0.5) * cs;
      for (let x = -48 + offset; x < boardPx; x += 48) {
        ctx.moveTo(x, y); ctx.lineTo(x + 22, y);
      }
    }
    ctx.stroke();
    ctx.fillStyle = '#330815';
    ctx.fillRect(0, 0, 7, boardPx);
    ctx.strokeStyle = '#ff2e7e';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(7, 0); ctx.lineTo(7, boardPx); ctx.stroke();
  } else if (isOvd && state.bossMod && state.bossMod.id === 'freeze') {
    ctx.strokeStyle = 'rgba(0, 229, 255, 0.55)';
    ctx.lineWidth = 2;
    const m = 18;
    ctx.beginPath();
    ctx.moveTo(0, m); ctx.lineTo(m, 0);
    ctx.moveTo(boardPx - m, 0); ctx.lineTo(boardPx, m);
    ctx.moveTo(0, boardPx - m); ctx.lineTo(m, boardPx);
    ctx.moveTo(boardPx - m, boardPx); ctx.lineTo(boardPx, boardPx - m);
    ctx.stroke();
  }

  // Lightweight Edge Pulse (20+ chain / wave / boss)
  if (!quiet && state.edgePulse > 0.02) {
    ctx.save();
    ctx.globalAlpha = Math.min(0.85, state.edgePulse * 0.7);
    ctx.strokeStyle = state.edgePulseColor || theme.accent;
    ctx.lineWidth = 3;
    ctx.strokeRect(2, 2, boardPx - 4, boardPx - 4);
    ctx.globalAlpha = Math.min(0.45, state.edgePulse * 0.35);
    ctx.lineWidth = 1.5;
    ctx.strokeRect(7, 7, boardPx - 14, boardPx - 14);
    ctx.restore();
  }

  // Mirror shield / reflect edge glow
  if (state.mirrorShieldActive || (isOvd && hasRelic(game, 'wall_reflect')) || state.edgeReflectLeft > 0) {
    ctx.strokeStyle = state.mirrorShieldActive ? '#00e5ff' : 'rgba(167, 139, 250, 0.55)';
    ctx.lineWidth = state.mirrorShieldActive ? 3 : 2;
    ctx.strokeRect(2, 2, boardPx - 4, boardPx - 4);
  }

  // 1b. Boss Frame Perimeter Effect (flat stroke)
  const isBossStage = (game.mode === 'tactical' && game.tacticalRoute?.active === 'boss') || (isOvd && !!state.bossMod);
  if (isBossStage) {
    const bossPulse = quiet ? 0.45 : 0.32 + 0.22 * Math.sin(tSec * 3.2);
    const bossCol = (state.bossMod?.id === 'freeze' || game.tacticalRoute?.boss?.traits?.includes('freeze'))
      ? `rgba(56, 189, 248, ${bossPulse})`
      : `rgba(255, 46, 126, ${bossPulse})`;
    ctx.save();
    ctx.strokeStyle = bossCol;
    ctx.lineWidth = 2.5;
    ctx.strokeRect(2, 2, game.boardPx - 4, game.boardPx - 4);
    const kLen = Math.max(12, cs * 0.28);
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(2, kLen); ctx.lineTo(2, 2); ctx.lineTo(kLen, 2);
    ctx.moveTo(game.boardPx - kLen, 2); ctx.lineTo(game.boardPx - 2, 2); ctx.lineTo(game.boardPx - 2, kLen);
    ctx.moveTo(2, game.boardPx - kLen); ctx.lineTo(2, game.boardPx - 2); ctx.lineTo(kLen, game.boardPx - 2);
    ctx.moveTo(game.boardPx - kLen, game.boardPx - 2); ctx.lineTo(game.boardPx - 2, game.boardPx - 2); ctx.lineTo(game.boardPx - 2, game.boardPx - kLen);
    ctx.stroke();
    ctx.restore();
  }

  // 1c. TACTICAL Finite Range Preview (below atoms, flat stroke)
  if (!isOvd && !state.busy && !state.activeTool && !state.stageCleared && !state.runOver) {
    const focusActive = doc.activeElement === canvas || doc.body?.dataset?.inputMode === 'gamepad';
    const targetCell = previewCell || (focusActive ? keyboardCell : null);
    if (targetCell && grid[targetCell.r]?.[targetCell.c]) {
      const traces = traceTacticalRangePreview(game, targetCell.r, targetCell.c);
      if (traces.length) {
        ctx.save();
        ctx.strokeStyle = 'rgba(0, 229, 255, 0.55)';
        ctx.fillStyle = 'rgba(0, 229, 255, 0.85)';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([4, 4]);
        for (const tr of traces) {
          if (tr.points.length < 2) continue;
          ctx.beginPath();
          ctx.moveTo(tr.points[0][0] * cs, tr.points[0][1] * cs);
          for (let pi = 1; pi < tr.points.length; pi++) {
            ctx.lineTo(tr.points[pi][0] * cs, tr.points[pi][1] * cs);
          }
          ctx.stroke();
          if (tr.endedByRange) {
            const last = tr.points[tr.points.length - 1];
            ctx.beginPath();
            ctx.setLineDash([]);
            ctx.arc(last[0] * cs, last[1] * cs, 2.6, 0, Math.PI * 2);
            ctx.fill();
            ctx.setLineDash([4, 4]);
          }
        }
        ctx.restore();
      }
    }
  }

  // 2. Wave 2 Preview Ghosts (Tactical Stage 11+)
  if (state.wave2Preview) {
    for (const p of state.wave2Preview) {
      if (grid[p.r][p.c]) continue;
      const x0 = p.c * cs + 6, y0 = p.r * cs + 6, s = cs - 12, b = 6;
      ctx.strokeStyle = 'rgba(0, 229, 255, 0.35)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(x0, y0 + b); ctx.lineTo(x0, y0); ctx.lineTo(x0 + b, y0);
      ctx.moveTo(x0 + s - b, y0); ctx.lineTo(x0 + s, y0); ctx.lineTo(x0 + s, y0 + b);
      ctx.moveTo(x0, y0 + s - b); ctx.lineTo(x0, y0 + s); ctx.lineTo(x0 + b, y0 + s);
      ctx.moveTo(x0 + s - b, y0 + s); ctx.lineTo(x0 + s, y0 + s); ctx.lineTo(x0 + s, y0 + s - b);
      ctx.stroke();
      const pKey = getCloudKey(Math.max(1, state.burstLv - p.lv), p.type);
      stampCloud(ctx, sprites, pKey, (p.c + 0.5) * cs, (p.r + 0.5) * cs, cs * 0.28, 0.38);
    }
  }

  // 3. Magnetic Deflector Bumpers
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const b = bumpers[r][c];
      if (!b) continue;
      const x = (c + 0.5) * cs, y = (r + 0.5) * cs;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(b === '/' ? -Math.PI / 4 : Math.PI / 4);
      const bw = cs * 0.72, bh = Math.max(7, cs * 0.18);
      ctx.fillStyle = '#475978';
      drawRoundedRect(ctx, -bw / 2, -bh / 2, bw, bh, 2);
      ctx.fill();
      ctx.strokeStyle = '#00e5ff';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.restore();
    }
  }

  // 4. Quantum Electron Clouds (Additive Probability Density Pass — Ultra-Fast)
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const d = grid[r][c];
      if (!d) continue;
      const rem = Math.max(1, d.burstLv - d.lv);
      const key = getCloudKey(rem, d.type);
      const hex = getCloudHex(key);

      let jumpMul = 1;
      if (!quiet && d.qJump > 0) {
        const jt = 1 - d.qJump;
        if (jt < 0.30) jumpMul = 0.86 - 0.31 * Math.sin((jt / 0.30) * Math.PI * 0.5);
        else if (jt < 0.68) jumpMul = 0.55 + 0.65 * Math.sin(((jt - 0.30) / 0.38) * Math.PI * 0.5);
        else jumpMul = 1.0 + 0.20 * Math.cos(((jt - 0.68) / 0.32) * Math.PI * 0.5);
      }
      const breathe = d.frozen || quiet ? 0 : Math.sin(tSec * (rem <= 1 ? 7.5 : (rem === 2 ? 4.2 : 2.2)) + (d.phase || 0)) * (rem <= 1 ? 0.055 : 0.03);
      const baseScale = rem >= 5 ? 0.25 : (rem === 4 ? 0.30 : (rem === 3 ? 0.37 : (rem === 2 ? 0.44 : 0.52)));
      const cloudR = cs * (baseScale + breathe) * jumpMul * d.scale;

      let x = (c + 0.5) * cs;
      let y = (r + 0.5) * cs;
      if (rem === 1 && !d.frozen && !quiet) {
        x += Math.sin(ts * 0.042 + r * 3 + c) * 1.1;
        y += Math.cos(ts * 0.048 + c * 2) * 1.1;
      }

      if (d.type === 'cross') {
        const lobeDist = cloudR * 0.42;
        const lobeR = cloudR * 0.56;
        stampCloud(ctx, sprites, key, x - lobeDist, y - lobeDist, lobeR, 0.88);
        stampCloud(ctx, sprites, key, x + lobeDist, y - lobeDist, lobeR, 0.88);
        stampCloud(ctx, sprites, key, x - lobeDist, y + lobeDist, lobeR, 0.88);
        stampCloud(ctx, sprites, key, x + lobeDist, y + lobeDist, lobeR, 0.88);
        stampCloud(ctx, sprites, 'white', x, y, cloudR * 0.26, rem === 1 ? 0.85 : 0.55);
      } else {
        stampCloud(ctx, sprites, key, x, y, cloudR, rem <= 1 ? 1.0 : 0.92);

        if (rem === 3) {
          ctx.strokeStyle = 'rgba(0, 229, 139, 0.28)';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.arc(x, y, cloudR * 0.72, 0, Math.PI * 2);
          ctx.stroke();
        }

        if (rem <= 2) {
          const bulgeDist = cloudR * (rem === 1 ? 0.38 : 0.30);
          const bulgeR = cloudR * (rem === 1 ? 0.48 : 0.38);
          const alpha = rem === 1 ? 0.72 : 0.46;
          stampCloud(ctx, sprites, key, x, y - bulgeDist, bulgeR, alpha);
          stampCloud(ctx, sprites, key, x, y + bulgeDist, bulgeR, alpha);
          stampCloud(ctx, sprites, key, x - bulgeDist, y, bulgeR, alpha);
          stampCloud(ctx, sprites, key, x + bulgeDist, y, bulgeR, alpha);
        }

        if (rem === 1) {
          stampCloud(ctx, sprites, 'white', x, y, cloudR * 0.44, 0.9);
        }
      }

      if (!quiet && d.qJump > 0.45) {
        stampCloud(ctx, sprites, 'white', x, y, cloudR * 0.52, Math.min(0.85, (d.qJump - 0.45) * 1.4));
      }

      const dotCount = rem >= 5 ? 5 : (rem === 4 ? 7 : (rem === 3 ? 10 : (rem === 2 ? 14 : 18)));
      const spread = cloudR * 0.78;
      const speed = rem <= 1 ? 5.2 : (rem === 2 ? 3.2 : 1.8);
      const phaseBase = d.frozen ? 0 : tSec * speed;

      ctx.fillStyle = rem === 1 ? '#ffffff' : hex;
      for (let k = 0; k < dotCount; k++) {
        const sm = CLOUD_SAMPLES[k];
        const flicker = d.frozen || quiet ? 0.55 : (0.5 + 0.5 * Math.sin(phaseBase + sm.ph + (d.phase || 0)));
        if (flicker < 0.22) continue;
        const dr = sm.r * spread;
        const rot = d.frozen ? 0 : tSec * (rem <= 1 ? 0.9 : 0.35);
        const cr = Math.cos(rot), sr = Math.sin(rot);
        const dx = (sm.cos * cr - sm.sin * sr) * dr;
        const dy = (sm.cos * sr + sm.sin * cr) * dr;
        ctx.globalAlpha = flicker * (rem <= 1 ? 0.92 : 0.72);
        const dotSz = rem <= 1 ? 1.9 : 1.45;
        ctx.fillRect(x + dx - dotSz * 0.5, y + dy - dotSz * 0.5, dotSz, dotSz);
      }
      ctx.globalAlpha = 1;
    }
  }

  // 5. Ionization Shockwaves + Ejected Electron Wave Packets
  for (const rg of rings) {
    ctx.globalAlpha = Math.max(0, rg.life * 0.85);
    ctx.strokeStyle = rg.color;
    ctx.lineWidth = 2.4 * rg.life;
    ctx.beginPath();
    ctx.arc(rg.x, rg.y, rg.r, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (!quiet && arcs.length > 0) {
    ctx.lineCap = 'round';
    for (const a of arcs) {
      const mx = (a.x1 + a.x2) * 0.5 + (a.y2 - a.y1) * 0.12;
      const my = (a.y1 + a.y2) * 0.5 - (a.x2 - a.x1) * 0.12;
      ctx.globalAlpha = Math.max(0, a.life * 0.78);
      ctx.strokeStyle = '#00e5ff';
      ctx.lineWidth = 3.2 * a.life;
      ctx.beginPath();
      ctx.moveTo(a.x1, a.y1);
      ctx.lineTo(mx, my);
      ctx.lineTo(a.x2, a.y2);
      ctx.stroke();
      ctx.globalAlpha = Math.max(0, a.life * 0.95);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.3 * a.life;
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;

  for (const d of droplets) {
    const fade = (Number.isFinite(d.rangeLeft) && d.rangeLeft < cs * 0.9)
      ? Math.max(0.2, d.rangeLeft / (cs * 0.9))
      : 1;
    const scale = 0.55 + 0.45 * fade;
    const tailLen = (d.pierce ? 24 : 16) * scale;
    const mag = Math.hypot(d.vx, d.vy) || 1;
    const ux = d.vx / mag, uy = d.vy / mag;
    const col = d.pierce ? '#00e5ff' : (d.bounced ? '#ffb020' : d.color);
    const spKey = d.pierce ? 'cyan' : (d.bounced ? 'gold' : (game.mode === 'overdrive' ? 'orange' : 'pink'));

    ctx.strokeStyle = col;
    ctx.lineWidth = (d.pierce ? 3.2 : 2.4) * scale;
    ctx.lineCap = 'round';
    ctx.globalAlpha = 0.82 * fade;
    ctx.beginPath();
    ctx.moveTo(d.x - ux * tailLen, d.y - uy * tailLen);
    ctx.lineTo(d.x, d.y);
    ctx.stroke();
    ctx.globalAlpha = 1;

    stampCloud(ctx, sprites, spKey, d.x, d.y, Math.max(6, cs * 0.22 * scale), 0.95 * fade);
  }

  for (const p of particles) {
    ctx.globalAlpha = Math.max(0, p.life);
    ctx.fillStyle = p.color;
    const sz = Math.max(1.5, p.r * p.life * 1.4);
    ctx.fillRect(p.x - sz * 0.5, p.y - sz * 0.5, sz, sz);
  }
  ctx.restore();

  // 6. Crisp Structural Overlays
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const d = grid[r][c];
      if (!d) continue;
      const x = (c + 0.5) * cs;
      const y = (r + 0.5) * cs;
      const rem = Math.max(1, d.burstLv - d.lv);

      if (state.swapFirst && state.swapFirst.r === r && state.swapFirst.c === c) {
        ctx.strokeStyle = '#ffb020';
        ctx.lineWidth = 2.5;
        ctx.strokeRect(c * cs + 2, r * cs + 2, cs - 4, cs - 4);
      }

      if (rem === 1) {
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
        ctx.lineWidth = 1.4;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.arc(x, y, cs * 0.41 * d.scale, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      if (d.type === 'golden') {
        ctx.save();
        ctx.translate(x, y);
        traceOctagon(ctx, cs * 0.16 * d.scale);
        ctx.fillStyle = '#fff5bd';
        ctx.fill();
        ctx.strokeStyle = '#ffb800';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.restore();
      } else if (d.type === 'prism') {
        const pr = cs * 0.18 * d.scale;
        ctx.beginPath();
        ctx.moveTo(x, y - pr);
        ctx.lineTo(x + pr * 0.9, y + pr * 0.72);
        ctx.lineTo(x - pr * 0.9, y + pr * 0.72);
        ctx.closePath();
        ctx.fillStyle = '#ffffff';
        ctx.fill();
        ctx.strokeStyle = '#c084fc';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }

      if (d.frozen) {
        const fr = cs * 0.42;
        ctx.beginPath();
        ctx.moveTo(x, y - fr);
        ctx.lineTo(x + fr * 0.84, y - fr * 0.38);
        ctx.lineTo(x + fr * 0.92, y + fr * 0.48);
        ctx.lineTo(x, y + fr);
        ctx.lineTo(x - fr * 0.92, y + fr * 0.48);
        ctx.lineTo(x - fr * 0.84, y - fr * 0.38);
        ctx.closePath();
        ctx.fillStyle = 'rgba(130, 225, 255, 0.20)';
        ctx.fill();
        ctx.strokeStyle = '#c4f4ff';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }

      if (d.armor) {
        const a = cs * 0.42, w = a * 0.72;
        const drawPlate = () => {
          ctx.beginPath();
          if (d.armor === 'UD') {
            ctx.moveTo(x - w, y - a + 5); ctx.lineTo(x - w * 0.75, y - a); ctx.lineTo(x + w * 0.75, y - a); ctx.lineTo(x + w, y - a + 5);
            ctx.moveTo(x - w, y + a - 5); ctx.lineTo(x - w * 0.75, y + a); ctx.lineTo(x + w * 0.75, y + a); ctx.lineTo(x + w, y + a - 5);
          } else {
            ctx.moveTo(x - a + 5, y - w); ctx.lineTo(x - a, y - w * 0.75); ctx.lineTo(x - a, y + w * 0.75); ctx.lineTo(x - a + 5, y + w);
            ctx.moveTo(x + a - 5, y - w); ctx.lineTo(x + a, y - w * 0.75); ctx.lineTo(x + a, y + w * 0.75); ctx.lineTo(x + a - 5, y + w);
          }
          ctx.stroke();
        };
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.strokeStyle = '#1b2434';
        ctx.lineWidth = 5.5;
        drawPlate();
        ctx.strokeStyle = '#b4c6e0';
        ctx.lineWidth = 2.4;
        drawPlate();
      }
    }
  }

  if (preferences.numbers) {
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = 'bold ' + Math.max(11, Math.floor(cs * 0.29)) + 'px sans-serif';
    ctx.strokeStyle = '#07090e'; ctx.fillStyle = '#fff'; ctx.lineWidth = 4;
    for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) {
      const d = grid[r][c]; if (!d) continue;
      const label = String(Math.max(1, d.burstLv - d.lv));
      ctx.strokeText(label, (c + 0.5) * cs, (r + 0.5) * cs);
      ctx.fillText(label, (c + 0.5) * cs, (r + 0.5) * cs);
    }
    ctx.textBaseline = 'alphabetic';
  }
  if ((doc.activeElement === canvas || doc.body?.dataset?.inputMode === 'gamepad')) {
    clampKeyboardCell();
    ctx.strokeStyle = '#07090e'; ctx.lineWidth = 5;
    ctx.strokeRect(keyboardCell.c * cs + 4, keyboardCell.r * cs + 4, cs - 8, cs - 8);
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
    ctx.strokeRect(keyboardCell.c * cs + 4, keyboardCell.r * cs + 4, cs - 8, cs - 8);
  }

  // 6b. First-run 1-tap spotlight on a Full-Charge orb (flat stroke only, respects reducedMotion)
  const obBanner = doc.getElementById?.('onboardingBanner');
  const titleOpen = doc.getElementById?.('titleOverlay')?.classList?.contains?.('open');
  const obStep = obBanner?.getAttribute?.('data-step') || obBanner?.dataset?.step || '1';
  if (obBanner && !obBanner.hidden && obStep === '1' && !titleOpen && !state.busy && !state.runOver && (state.tapsUsedStage || 0) === 0) {
    let bestCell = null;
    let bestDist = Infinity;
    const mid = (size - 1) / 2;
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        const d = grid[r]?.[c];
        if (!d || d.frozen) continue;
        if (d.burstLv - d.lv <= 1) {
          const dist = Math.hypot(r - mid, c - mid);
          if (dist < bestDist) {
            bestDist = dist;
            bestCell = { r, c };
          }
        }
      }
    }
    if (bestCell) {
      const cx = (bestCell.c + 0.5) * cs;
      const cy = (bestCell.r + 0.5) * cs;
      const pulse = reducedMotion() ? 0.5 : (0.5 + 0.5 * Math.sin((ts || 0) * 0.0075));
      const ringR = cs * (0.43 + pulse * 0.07);
      ctx.save();
      ctx.strokeStyle = `rgba(0, 229, 255, ${(0.55 + pulse * 0.4).toFixed(2)})`;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(cx, cy, ringR, 0, Math.PI * 2);
      ctx.stroke();

      const pillW = Math.max(36, Math.round(cs * 0.68));
      const pillH = 18;
      const pillX = Math.max(4, Math.min(boardPx - pillW - 4, cx - pillW / 2));
      const pillY = bestCell.r === 0 ? cy + cs * 0.48 : cy - cs * 0.52 - pillH;
      ctx.fillStyle = '#050c18';
      ctx.fillRect(pillX, pillY, pillW, pillH);
      ctx.strokeStyle = '#00e5ff';
      ctx.lineWidth = 1.4;
      ctx.strokeRect(pillX + 0.5, pillY + 0.5, pillW - 1, pillH - 1);
      ctx.fillStyle = '#00e5ff';
      ctx.font = '800 10.5px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('TAP', pillX + pillW / 2, pillY + pillH / 2 + 0.5);
      ctx.restore();
    }
  }

  // 7. Floaters
  ctx.textAlign = 'center';
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#07090e';
  for (const f of floaters) {
    ctx.globalAlpha = Math.max(0, f.life);
    ctx.font = `900 ${f.size}px -apple-system, BlinkMacSystemFont, sans-serif`;
    ctx.strokeText(f.text, f.x, f.y);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y);
  }
  ctx.globalAlpha = 1;

  ctx.restore();
}
