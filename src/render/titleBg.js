import { bakeCloudSprites, getCloudHex, getCloudKey, stampCloud } from './sprites.js';

const MAX_BG_DROPLETS = 32;
const MAX_BG_RINGS = 16;
const ORTHO_DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const DIAG_DIRS = [[1, 1], [-1, 1], [1, -1], [-1, -1]];

export function createTitleBg({
  win = globalThis.window,
  doc = win?.document,
  canvas = null,
  overlay = null,
  sprites = null,
  reducedMotion = () => false,
  rng = () => Math.random()
} = {}) {
  const noop = () => {};
  const ctx = (canvas && typeof canvas.getContext === 'function') ? canvas.getContext('2d') : null;
  if (!canvas || !ctx) {
    return {
      sync: noop,
      resize: noop,
      start: noop,
      stop: noop,
      renderStatic: noop,
      destroy: noop,
      getState: () => ({
        supported: false,
        running: false,
        staticRendered: false,
        width: 0,
        height: 0,
        cols: 0,
        rows: 0,
        droplets: 0
      })
    };
  }

  let spriteSheet = sprites;
  let width = 0;
  let height = 0;
  let cols = 6;
  let rows = 9;
  let cellSize = 64;
  let offsetX = 0;
  let offsetY = 0;

  let grid = [];
  let respawnTimers = [];
  let droplets = [];
  let rings = [];
  let pulseCooldown = 1.1;

  let running = false;
  let rafId = null;
  let lastTs = 0;
  let staticRendered = false;
  let destroyed = false;

  function ensureSprites() {
    if (!spriteSheet && doc && typeof doc.createElement === 'function') {
      spriteSheet = bakeCloudSprites(doc);
    }
    return spriteSheet;
  }

  function isOverlayOpen() {
    return Boolean(overlay?.classList?.contains?.('open'));
  }

  function isVisible() {
    return doc?.visibilityState !== 'hidden';
  }

  function isActive() {
    return !destroyed && isOverlayOpen() && isVisible();
  }

  function makeCell(lv, type) {
    return {
      lv,
      burstLv: 4,
      type: type || (rng() < 0.16 ? 'cross' : 'normal'),
      phase: rng() * Math.PI * 2,
      scale: 1,
      qJump: 0
    };
  }

  function initField() {
    grid = Array.from({ length: rows }, () => Array(cols).fill(null));
    respawnTimers = Array.from({ length: rows }, () => Array(cols).fill(0));
    droplets = [];
    rings = [];

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (rng() < 0.62) {
          const roll = rng();
          const lv = roll < 0.28 ? 3 : (roll < 0.64 ? 2 : 1);
          grid[r][c] = makeCell(lv);
        } else {
          respawnTimers[r][c] = 1.2 + rng() * 3.5;
        }
      }
    }
  }

  function resize() {
    const rectW = overlay?.clientWidth || win?.innerWidth || 390;
    const rectH = overlay?.clientHeight || win?.innerHeight || 800;
    const nextW = Math.max(240, Math.floor(rectW));
    const nextH = Math.max(320, Math.floor(rectH));
    if (nextW === width && nextH === height && grid.length > 0) return;

    width = nextW;
    height = nextH;
    const dpr = Math.min(win?.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    if (canvas.style) {
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
    }
    ctx.setTransform?.(dpr, 0, 0, dpr, 0, 0);

    cellSize = Math.max(54, Math.min(82, Math.floor(Math.min(width, height) / 7)));
    cols = Math.max(5, Math.min(11, Math.ceil(width / cellSize) + 1));
    rows = Math.max(6, Math.min(12, Math.ceil(height / cellSize) + 1));
    offsetX = (width - cols * cellSize) * 0.5;
    offsetY = (height - rows * cellSize) * 0.5;

    initField();
    staticRendered = false;
  }

  function cellCenter(r, c) {
    return {
      x: offsetX + (c + 0.5) * cellSize,
      y: offsetY + (r + 0.5) * cellSize
    };
  }

  function burstAt(r, c) {
    const cell = grid[r]?.[c];
    if (!cell) return;
    const { x, y } = cellCenter(r, c);
    const key = getCloudKey(1, cell.type);
    const col = getCloudHex(key);

    grid[r][c] = null;
    respawnTimers[r][c] = 2.8 + rng() * 2.6;

    if (rings.length < MAX_BG_RINGS) {
      rings.push({ x, y, r: cellSize * 0.16, maxR: cellSize * 0.85, life: 1, color: col });
    }

    const dirs = cell.type === 'cross' ? DIAG_DIRS : ORTHO_DIRS;
    const speed = cellSize * 2.55;
    for (const [dx, dy] of dirs) {
      if (droplets.length >= MAX_BG_DROPLETS) break;
      const mag = Math.hypot(dx, dy) || 1;
      droplets.push({
        x,
        y,
        vx: (dx / mag) * speed,
        vy: (dy / mag) * speed,
        rangeLeft: cellSize * 3.4,
        color: cell.type === 'cross' ? '#00e5ff' : '#ff2e7e',
        spKey: cell.type === 'cross' ? 'cyan' : 'pink',
        originR: r,
        originC: c
      });
    }
  }

  function triggerAutonomousPulse() {
    const candidates = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const d = grid[r]?.[c];
        if (!d || d.scale < 0.9) continue;
        candidates.push({ r, c, w: d.lv >= 3 ? 4 : (d.lv === 2 ? 2 : 1) });
      }
    }
    if (!candidates.length) return;
    let total = 0;
    for (const item of candidates) total += item.w;
    let pick = rng() * total;
    let chosen = candidates[0];
    for (const item of candidates) {
      pick -= item.w;
      if (pick <= 0) {
        chosen = item;
        break;
      }
    }
    const target = grid[chosen.r][chosen.c];
    if (!target) return;
    target.lv += 1;
    target.qJump = 1;
    if (target.lv >= target.burstLv) {
      burstAt(chosen.r, chosen.c);
    }
  }

  function stepSim(dt) {
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const d = grid[r][c];
        if (d) {
          if (d.scale < 1) d.scale = Math.min(1, d.scale + dt * 1.4);
          if (d.qJump > 0) d.qJump = Math.max(0, d.qJump - dt * 3.2);
        } else {
          respawnTimers[r][c] -= dt;
          if (respawnTimers[r][c] <= 0) {
            const spawned = makeCell(rng() < 0.4 ? 2 : 1);
            spawned.scale = 0.08;
            grid[r][c] = spawned;
          }
        }
      }
    }

    for (let i = droplets.length - 1; i >= 0; i--) {
      const b = droplets[i];
      const stepDist = Math.hypot(b.vx * dt, b.vy * dt);
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.rangeLeft -= stepDist;

      if (b.rangeLeft <= 0 || b.x < -cellSize || b.x > width + cellSize || b.y < -cellSize || b.y > height + cellSize) {
        droplets.splice(i, 1);
        continue;
      }

      const c = Math.floor((b.x - offsetX) / cellSize);
      const r = Math.floor((b.y - offsetY) / cellSize);
      if (r >= 0 && r < rows && c >= 0 && c < cols) {
        if (r === b.originR && c === b.originC) continue;
        const target = grid[r]?.[c];
        if (target && target.scale > 0.6) {
          const { x: cx, y: cy } = cellCenter(r, c);
          if (Math.hypot(b.x - cx, b.y - cy) <= cellSize * 0.34) {
            droplets.splice(i, 1);
            target.lv += 1;
            target.qJump = 1;
            if (target.lv >= target.burstLv) {
              burstAt(r, c);
            }
          }
        }
      }
    }

    for (let i = rings.length - 1; i >= 0; i--) {
      const rg = rings[i];
      rg.life -= dt * 1.55;
      rg.r += (rg.maxR - rg.r) * Math.min(1, dt * 6.5);
      if (rg.life <= 0) rings.splice(i, 1);
    }

    pulseCooldown -= dt;
    if (pulseCooldown <= 0) {
      if (droplets.length < 6) {
        triggerAutonomousPulse();
        pulseCooldown = 1.7 + rng() * 1.1;
      } else {
        pulseCooldown = 0.5;
      }
    }
  }

  function renderFrame(ts, isStatic = false) {
    const sp = ensureSprites();
    if (!sp) return;
    const tSec = isStatic ? 0 : (ts || 0) * 0.001;

    ctx.save();
    ctx.clearRect(0, 0, width, height);

    ctx.fillStyle = 'rgba(0, 229, 255, 0.08)';
    for (let r = 0; r < rows; r++) {
      const y = offsetY + (r + 0.5) * cellSize;
      for (let c = 0; c < cols; c++) {
        const x = offsetX + (c + 0.5) * cellSize;
        ctx.fillRect(x - 1, y - 1, 2, 2);
      }
    }

    ctx.globalCompositeOperation = 'lighter';

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const d = grid[r]?.[c];
        if (!d) continue;
        const { x, y } = cellCenter(r, c);
        const rem = Math.max(1, d.burstLv - d.lv);
        const key = getCloudKey(rem, d.type);
        const breathe = isStatic ? 0 : Math.sin(tSec * (rem === 1 ? 3.6 : 1.6) + d.phase) * 0.04;
        const jumpMul = isStatic ? 1 : (1 + d.qJump * 0.14);
        const baseScale = rem >= 3 ? 0.28 : (rem === 2 ? 0.35 : 0.43);
        const radius = cellSize * (baseScale + breathe) * jumpMul * d.scale;
        const alpha = (rem === 1 ? 0.58 : (rem === 2 ? 0.44 : 0.34)) * d.scale;

        if (d.type === 'cross') {
          const lobeDist = radius * 0.38;
          const lobeR = radius * 0.54;
          stampCloud(ctx, sp, key, x - lobeDist, y - lobeDist, lobeR, alpha * 0.85);
          stampCloud(ctx, sp, key, x + lobeDist, y - lobeDist, lobeR, alpha * 0.85);
          stampCloud(ctx, sp, key, x - lobeDist, y + lobeDist, lobeR, alpha * 0.85);
          stampCloud(ctx, sp, key, x + lobeDist, y + lobeDist, lobeR, alpha * 0.85);
        } else {
          stampCloud(ctx, sp, key, x, y, radius, alpha);
          if (rem === 1) {
            stampCloud(ctx, sp, 'white', x, y, radius * 0.36, 0.42 * d.scale);
          }
        }
      }
    }

    for (const rg of rings) {
      ctx.globalAlpha = Math.max(0, rg.life * 0.42);
      ctx.strokeStyle = rg.color;
      ctx.lineWidth = Math.max(0.8, 1.8 * rg.life);
      ctx.beginPath();
      ctx.arc(rg.x, rg.y, rg.r, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.lineCap = 'round';
    for (const b of droplets) {
      const fade = b.rangeLeft < cellSize ? Math.max(0.15, b.rangeLeft / cellSize) : 1;
      const mag = Math.hypot(b.vx, b.vy) || 1;
      const ux = b.vx / mag;
      const uy = b.vy / mag;
      ctx.globalAlpha = 0.48 * fade;
      ctx.strokeStyle = b.color;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(b.x - ux * 18, b.y - uy * 18);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      ctx.globalAlpha = 1;
      stampCloud(ctx, sp, b.spKey, b.x, b.y, Math.max(5, cellSize * 0.16), 0.56 * fade);
    }

    ctx.restore();
  }

  function stop() {
    running = false;
    lastTs = 0;
    if (rafId !== null && typeof win?.cancelAnimationFrame === 'function') {
      win.cancelAnimationFrame(rafId);
    }
    rafId = null;
  }

  function tick(ts) {
    rafId = null;
    if (!running || !isActive()) {
      stop();
      return;
    }
    if (reducedMotion()) {
      stop();
      renderStatic();
      return;
    }
    const dt = lastTs ? Math.min(0.05, Math.max(0.004, (ts - lastTs) / 1000)) : 0.016;
    lastTs = ts;
    stepSim(dt);
    renderFrame(ts, false);
    if (typeof win?.requestAnimationFrame === 'function') {
      rafId = win.requestAnimationFrame(tick);
    }
  }

  function renderStatic() {
    if (!isActive()) return;
    resize();
    renderFrame(0, true);
    staticRendered = true;
  }

  function start() {
    if (running || !isActive()) return;
    resize();
    if (reducedMotion()) {
      renderStatic();
      return;
    }
    running = true;
    lastTs = 0;
    if (typeof win?.requestAnimationFrame === 'function') {
      rafId = win.requestAnimationFrame(tick);
    }
  }

  function sync() {
    if (!isActive()) {
      stop();
      return;
    }
    if (reducedMotion()) {
      stop();
      if (!staticRendered) renderStatic();
      return;
    }
    start();
  }

  function handleResize() {
    if (!isActive()) return;
    resize();
    if (reducedMotion()) renderStatic();
  }

  if (doc && typeof doc.addEventListener === 'function') {
    doc.addEventListener('visibilitychange', sync);
  }
  if (win && typeof win.addEventListener === 'function') {
    win.addEventListener('resize', handleResize);
  }

  function destroy() {
    destroyed = true;
    stop();
    if (doc && typeof doc.removeEventListener === 'function') {
      doc.removeEventListener('visibilitychange', sync);
    }
    if (win && typeof win.removeEventListener === 'function') {
      win.removeEventListener('resize', handleResize);
    }
  }

  return {
    sync,
    resize,
    start,
    stop,
    renderStatic,
    destroy,
    getState: () => ({
      supported: true,
      running,
      staticRendered,
      rafId,
      width,
      height,
      cols,
      rows,
      droplets: droplets.length,
      rings: rings.length
    })
  };
}
