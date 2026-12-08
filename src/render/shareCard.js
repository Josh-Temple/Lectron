import { buildSharePayload } from '../ui/share.js';

export const CARD_WIDTH = 1200;
export const CARD_HEIGHT = 675;

const FONT_DISPLAY = '"Space Grotesk", system-ui, -apple-system, sans-serif';
const FONT_MONO = '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace';

function modeAccentFor(payload) {
  if (payload.isDaily) return { hex: '#00e58b', soft: 'rgba(0, 229, 139, 0.16)', border: 'rgba(0, 229, 139, 0.72)', label: 'DAILY' };
  if (payload.mode === 'overdrive') return { hex: '#ff2e7e', soft: 'rgba(255, 46, 126, 0.16)', border: 'rgba(255, 46, 126, 0.78)', label: 'OVERDRIVE' };
  return { hex: '#00e5ff', soft: 'rgba(0, 229, 255, 0.16)', border: 'rgba(0, 229, 255, 0.78)', label: 'TACTICAL' };
}

function drawCornerBrackets(ctx, x, y, w, h, len, color) {
  const corners = [
    [x, y + len, x, y, x + len, y],
    [x + w - len, y, x + w, y, x + w, y + len],
    [x, y + h - len, x, y + h, x + len, y + h],
    [x + w - len, y + h, x + w, y + h, x + w, y + h - len]
  ];
  // Outer soft glow pass + crisp inner pass (no blur filter used)
  const passes = [
    { width: 6, alpha: 0.18 },
    { width: 2.4, alpha: 0.95 }
  ];
  for (const pass of passes) {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.globalAlpha = pass.alpha;
    ctx.lineWidth = pass.width;
    ctx.lineCap = 'square';
    ctx.lineJoin = 'miter';
    for (const [x1, y1, x2, y2, x3, y3] of corners) {
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.lineTo(x3, y3);
      ctx.stroke();
    }
    ctx.restore();
  }
}

function drawPill(ctx, x, y, text, accent, bgColor) {
  ctx.save();
  ctx.font = `700 15px ${FONT_MONO}`;
  const measured = ctx.measureText ? ctx.measureText(text)?.width : null;
  const textW = Number.isFinite(measured) && measured > 0 ? measured : text.length * 9.5;
  const padX = 16;
  const w = Math.ceil(textW + padX * 2);
  const h = 34;
  ctx.fillStyle = bgColor;
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  // Subtle left edge indicator bar
  ctx.fillStyle = accent;
  ctx.fillRect(x, y, 4, h);
  ctx.fillStyle = accent;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x + padX + 1, y + h / 2 + 1);
  ctx.restore();
  return w;
}

function drawTelemetryCard(ctx, x, y, w, h, label, value, valueColor, accentBar) {
  ctx.save();
  ctx.fillStyle = 'rgba(8, 15, 26, 0.92)';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = 'rgba(0, 229, 255, 0.24)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  ctx.fillStyle = accentBar;
  ctx.fillRect(x, y, 3, h);

  ctx.fillStyle = 'rgba(154, 184, 214, 0.78)';
  ctx.font = `700 12px ${FONT_MONO}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(label, x + 18, y + 27);

  let displayVal = String(value ?? '');
  if (displayVal.length > 22) displayVal = `${displayVal.slice(0, 21)}...`;
  const fontSize = displayVal.length > 14 ? 22 : 27;
  ctx.fillStyle = valueColor;
  ctx.font = `700 ${fontSize}px ${FONT_MONO}`;
  ctx.fillText(displayVal, x + 18, y + 66, Math.max(40, w - 32));
  ctx.restore();
}

function drawGlowingNode(ctx, x, y, r, color, coreColor = '#ffffff') {
  ctx.save();
  const g = ctx.createRadialGradient(x, y, 0, x, y, r * 3.2);
  g.addColorStop(0, coreColor);
  g.addColorStop(0.35, color);
  g.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r * 3.2, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = coreColor;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawCalibrationReticle(ctx, cx, cy, accentHex) {
  ctx.save();

  // Ambient quantum field halo
  const halo = ctx.createRadialGradient(cx, cy, 8, cx, cy, 225);
  halo.addColorStop(0, 'rgba(0, 229, 255, 0.24)');
  halo.addColorStop(0.42, 'rgba(0, 229, 139, 0.09)');
  halo.addColorStop(0.76, 'rgba(0, 229, 255, 0.03)');
  halo.addColorStop(1, 'rgba(3, 6, 10, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(cx, cy, 225, 0, Math.PI * 2);
  ctx.fill();

  // Concentric hairline measurement rings
  const solidRings = [
    { r: 184, stroke: 'rgba(0, 229, 255, 0.26)', lw: 1.1 },
    { r: 164, stroke: 'rgba(0, 229, 255, 0.14)', lw: 0.9 },
    { r: 82, stroke: 'rgba(0, 229, 139, 0.30)', lw: 1.1 }
  ];
  for (const ring of solidRings) {
    ctx.strokeStyle = ring.stroke;
    ctx.lineWidth = ring.lw;
    ctx.beginPath();
    ctx.arc(cx, cy, ring.r, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Concentric dashed rings
  if (typeof ctx.setLineDash === 'function') {
    ctx.save();
    ctx.setLineDash([4, 7]);
    ctx.strokeStyle = 'rgba(0, 229, 255, 0.24)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.arc(cx, cy, 130, 0, Math.PI * 2);
    ctx.stroke();

    ctx.setLineDash([56, 20, 14, 20, 34, 26]);
    ctx.strokeStyle = 'rgba(0, 229, 255, 0.80)';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.arc(cx, cy, 148, 0, Math.PI * 2);
    ctx.stroke();

    ctx.setLineDash([28, 14, 8, 14]);
    ctx.strokeStyle = 'rgba(0, 229, 139, 0.78)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(cx, cy, 114, 0, Math.PI * 2);
    ctx.stroke();

    ctx.setLineDash([24, 74]);
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.arc(cx, cy, 92, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Diagonal crosshairs
  ctx.strokeStyle = 'rgba(0, 229, 255, 0.15)';
  ctx.lineWidth = 1;
  for (const deg of [45, 135, 225, 315]) {
    const rad = (deg * Math.PI) / 180;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(rad) * 86, cy + Math.sin(rad) * 86);
    ctx.lineTo(cx + Math.cos(rad) * 168, cy + Math.sin(rad) * 168);
    ctx.stroke();
  }

  // Radial calibration ticks (5 / 15 / 90 deg)
  for (let deg = 0; deg < 360; deg += 5) {
    const rad = ((deg - 90) * Math.PI) / 180;
    const isCardinal = deg % 90 === 0;
    const isMajor = deg % 15 === 0;
    const rInner = isCardinal ? 152 : isMajor ? 168 : 176;
    const rOuter = isCardinal ? 194 : isMajor ? 186 : 183;
    ctx.strokeStyle = isCardinal ? '#00e5ff' : isMajor ? 'rgba(0, 229, 255, 0.60)' : 'rgba(0, 229, 255, 0.28)';
    ctx.lineWidth = isCardinal ? 2.0 : isMajor ? 1.3 : 0.9;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(rad) * rInner, cy + Math.sin(rad) * rInner);
    ctx.lineTo(cx + Math.cos(rad) * rOuter, cy + Math.sin(rad) * rOuter);
    ctx.stroke();
  }

  // Cardinal degree markers: 000 / 090 / 180 / 270
  ctx.fillStyle = 'rgba(0, 229, 255, 0.86)';
  ctx.font = `700 13px ${FONT_MONO}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('000', cx, cy - 208);
  ctx.fillText('090', cx + 214, cy);
  ctx.fillText('180', cx, cy + 208);
  ctx.fillText('270', cx - 214, cy);

  // Tilted elliptical electron orbits + luminous orbiting nodes
  const orbits = [
    { rot: -32, rx: 108, ry: 38, color: 'rgba(0, 229, 255, 0.74)', nodeA: '#00e5ff', nodeB: '#00e58b' },
    { rot: 32, rx: 108, ry: 38, color: 'rgba(255, 46, 126, 0.72)', nodeA: '#ff2e7e', nodeB: '#ffb020' },
    { rot: 90, rx: 94, ry: 32, color: 'rgba(0, 229, 255, 0.50)', nodeA: '#00e58b', nodeB: null }
  ];
  for (const orb of orbits) {
    const rad = (orb.rot * Math.PI) / 180;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rad);
    ctx.scale(1, orb.ry / orb.rx);
    ctx.strokeStyle = orb.color;
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.arc(0, 0, orb.rx, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    const ax = cx + Math.cos(rad) * orb.rx;
    const ay = cy + Math.sin(rad) * orb.rx;
    drawGlowingNode(ctx, ax, ay, 3.6, orb.nodeA);
    if (orb.nodeB) {
      const bx = cx - Math.cos(rad) * orb.rx;
      const by = cy - Math.sin(rad) * orb.rx;
      drawGlowingNode(ctx, bx, by, 3.0, orb.nodeB);
    }
  }

  // Multi-layer glowing electron cloud nucleus (pure radial gradients)
  const nucOuter = ctx.createRadialGradient(cx, cy, 2, cx, cy, 62);
  nucOuter.addColorStop(0, 'rgba(255, 255, 255, 0.96)');
  nucOuter.addColorStop(0.24, 'rgba(255, 133, 179, 0.85)');
  nucOuter.addColorStop(0.54, 'rgba(255, 46, 126, 0.45)');
  nucOuter.addColorStop(0.82, 'rgba(0, 229, 255, 0.16)');
  nucOuter.addColorStop(1, 'rgba(0, 229, 255, 0)');
  ctx.fillStyle = nucOuter;
  ctx.beginPath();
  ctx.arc(cx, cy, 62, 0, Math.PI * 2);
  ctx.fill();

  // Hexagonal quantum containment ring
  ctx.strokeStyle = 'rgba(0, 229, 255, 0.65)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = ((i * 60 - 90) * Math.PI) / 180;
    const hx = cx + Math.cos(a) * 40;
    const hy = cy + Math.sin(a) * 40;
    if (i === 0) ctx.moveTo(hx, hy);
    else ctx.lineTo(hx, hy);
  }
  ctx.closePath();
  ctx.stroke();

  // Dashed critical inner ring
  if (typeof ctx.setLineDash === 'function') {
    ctx.save();
    ctx.setLineDash([7, 5]);
    ctx.strokeStyle = '#ff2e7e';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.arc(cx, cy, 26, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Incandescent inner core
  const nucCore = ctx.createRadialGradient(cx, cy, 0, cx, cy, 18);
  nucCore.addColorStop(0, '#ffffff');
  nucCore.addColorStop(0.5, '#c4fbff');
  nucCore.addColorStop(0.88, '#00e5ff');
  nucCore.addColorStop(1, 'rgba(0, 229, 255, 0)');
  ctx.fillStyle = nucCore;
  ctx.beginPath();
  ctx.arc(cx, cy, 18, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(cx, cy, 7.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

export function renderResultCardCanvas(game, opts = {}) {
  const doc = opts.doc || globalThis.document;
  const canvas = opts.canvas || doc?.createElement?.('canvas');
  if (!canvas) return null;
  canvas.width = CARD_WIDTH;
  canvas.height = CARD_HEIGHT;
  const ctx = canvas.getContext?.('2d');
  if (!ctx) return null;

  const payload = opts.payload || buildSharePayload(game, { t: opts.t, lang: opts.lang, win: opts.win });
  const accent = modeAccentFor(payload);
  const state = game?.state || {};

  // 1. Obsidian background + ambient radial glow washes
  ctx.fillStyle = '#03060a';
  ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);

  const bgGlowRight = ctx.createRadialGradient(938, 362, 20, 938, 362, 360);
  bgGlowRight.addColorStop(0, accent.soft);
  bgGlowRight.addColorStop(0.55, 'rgba(0, 229, 255, 0.045)');
  bgGlowRight.addColorStop(1, 'rgba(3, 6, 10, 0)');
  ctx.fillStyle = bgGlowRight;
  ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);

  const bgGlowLeft = ctx.createRadialGradient(180, 140, 10, 180, 140, 340);
  bgGlowLeft.addColorStop(0, 'rgba(0, 229, 255, 0.08)');
  bgGlowLeft.addColorStop(1, 'rgba(3, 6, 10, 0)');
  ctx.fillStyle = bgGlowLeft;
  ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);

  // 2. Dual-scale hairline cyan grid (24px minor / 120px major)
  ctx.save();
  ctx.strokeStyle = 'rgba(0, 229, 255, 0.045)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let gx = 24; gx < CARD_WIDTH; gx += 24) {
    ctx.moveTo(gx + 0.5, 0);
    ctx.lineTo(gx + 0.5, CARD_HEIGHT);
  }
  for (let gy = 24; gy < CARD_HEIGHT; gy += 24) {
    ctx.moveTo(0, gy + 0.5);
    ctx.lineTo(CARD_WIDTH, gy + 0.5);
  }
  ctx.stroke();

  ctx.strokeStyle = 'rgba(0, 229, 255, 0.10)';
  ctx.beginPath();
  for (let gx = 120; gx < CARD_WIDTH; gx += 120) {
    ctx.moveTo(gx + 0.5, 0);
    ctx.lineTo(gx + 0.5, CARD_HEIGHT);
  }
  for (let gy = 120; gy < CARD_HEIGHT; gy += 120) {
    ctx.moveTo(0, gy + 0.5);
    ctx.lineTo(CARD_WIDTH, gy + 0.5);
  }
  ctx.stroke();
  ctx.restore();

  // 3. Outer chassis border + L-shaped cyan corner brackets
  ctx.strokeStyle = 'rgba(0, 229, 255, 0.28)';
  ctx.lineWidth = 1;
  ctx.strokeRect(24.5, 24.5, CARD_WIDTH - 49, CARD_HEIGHT - 49);
  drawCornerBrackets(ctx, 24, 24, CARD_WIDTH - 48, CARD_HEIGHT - 48, 28, '#00e5ff');

  // 4. Header: LECTRON wordmark + mode badge + VICTORY / RUN LOG pill + date/seed tag
  ctx.save();
  ctx.fillStyle = '#f0f8ff';
  ctx.font = `700 40px ${FONT_DISPLAY}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText('LECTRON', 56, 92);

  // Subtle cyan accent underline beneath wordmark
  ctx.fillStyle = '#00e5ff';
  ctx.fillRect(56, 102, 74, 3);
  ctx.fillStyle = 'rgba(0, 229, 255, 0.30)';
  ctx.fillRect(136, 102, 42, 3);
  ctx.restore();

  const modePillW = drawPill(ctx, 290, 60, accent.label, accent.hex, accent.soft);
  const statusLabel = payload.victoryAchieved ? 'VICTORY' : 'RUN LOG';
  const statusColor = payload.victoryAchieved ? '#00e58b' : '#ffb020';
  const statusBg = payload.victoryAchieved ? 'rgba(0, 229, 139, 0.14)' : 'rgba(255, 176, 32, 0.14)';
  const statusPillW = drawPill(ctx, 290 + modePillW + 12, 60, statusLabel, statusColor, statusBg);
  if (Number.isInteger(payload.rank) && payload.rank >= 1) {
    drawPill(ctx, 290 + modePillW + 12 + statusPillW + 12, 60, `RANK #${payload.rank}`, '#00e5ff', 'rgba(0, 229, 255, 0.16)');
  }

  // Right header tag: date / seed / ascension / official
  const metaParts = [];
  if (payload.isDaily && payload.dailyDate) metaParts.push(`DAILY // ${payload.dailyDate}`);
  else if (payload.seed) metaParts.push(`SEED // ${payload.seed}`);
  else metaParts.push('QUANTUM TELEMETRY');
  if (state.ascension > 0) metaParts.push(`ASC ${state.ascension}`);
  if (state.isCustomRun) metaParts.push('CUSTOM');
  if (state.isDebugUsed) metaParts.push('DEV');

  ctx.save();
  ctx.fillStyle = 'rgba(164, 198, 228, 0.85)';
  ctx.font = `700 14px ${FONT_MONO}`;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.fillText(metaParts.join('  |  '), CARD_WIDTH - 56, 77);
  ctx.restore();

  // Header divider line
  ctx.strokeStyle = 'rgba(0, 229, 255, 0.24)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(56, 124.5);
  ctx.lineTo(CARD_WIDTH - 56, 124.5);
  ctx.stroke();

  // 5. Left telemetry blocks (x: 56..684)
  // 5a. Big SCORE block
  ctx.save();
  ctx.fillStyle = 'rgba(8, 15, 26, 0.92)';
  ctx.fillRect(56, 146, 628, 132);
  ctx.strokeStyle = 'rgba(0, 229, 255, 0.30)';
  ctx.lineWidth = 1;
  ctx.strokeRect(56.5, 146.5, 627, 131);
  ctx.fillStyle = accent.hex;
  ctx.fillRect(56, 146, 4, 132);

  ctx.fillStyle = 'rgba(0, 229, 255, 0.82)';
  ctx.font = `700 13px ${FONT_MONO}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText('TOTAL SCORE', 78, 178);

  const scoreStr = payload.scoreText || '0';
  const scoreFontSize = scoreStr.length > 12 ? 44 : 56;
  ctx.fillStyle = '#ffffff';
  ctx.font = `700 ${scoreFontSize}px ${FONT_MONO}`;
  ctx.fillText(scoreStr, 78, 248);
  ctx.restore();

  // 5b. 2x2 telemetry cards: STAGE, MAX CHAIN, CORE, RELICS
  const stageLabel = payload.mode === 'overdrive'
    ? `A${Math.floor((payload.stage - 1) / 3) + 1}-${((payload.stage - 1) % 3) + 1} / S${payload.stage}`
    : `S${String(payload.stage).padStart(2, '0')}`;

  drawTelemetryCard(ctx, 56, 294, 307, 88, 'STAGE', stageLabel, accent.hex, accent.hex);
  drawTelemetryCard(ctx, 377, 294, 307, 88, 'MAX CHAIN', `${payload.maxChain}x`, '#ffb020', '#ffb020');
  drawTelemetryCard(ctx, 56, 396, 307, 88, 'CORE', payload.coreName, '#e2f1ff', '#00e5ff');
  drawTelemetryCard(ctx, 377, 396, 307, 88, 'RELICS', `${payload.eqCount} / ${payload.maxSlotsCount}`, '#00e58b', '#00e58b');

  // 5c. 6-Segment Progress Bar block
  ctx.save();
  ctx.fillStyle = 'rgba(8, 15, 26, 0.92)';
  ctx.fillRect(56, 498, 628, 80);
  ctx.strokeStyle = 'rgba(0, 229, 255, 0.24)';
  ctx.lineWidth = 1;
  ctx.strokeRect(56.5, 498.5, 627, 79);

  ctx.fillStyle = 'rgba(154, 184, 214, 0.80)';
  ctx.font = `700 12px ${FONT_MONO}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText('STAGE PROGRESS', 76, 523);

  ctx.fillStyle = accent.hex;
  ctx.textAlign = 'right';
  ctx.fillText(payload.gauge, 664, 523);

  const segCount = payload.totalBlocks || 6;
  const segGap = 10;
  const barX = 76;
  const barY = 538;
  const barW = 588;
  const segW = Math.floor((barW - segGap * (segCount - 1)) / segCount);
  const segH = 22;

  for (let i = 0; i < segCount; i++) {
    const sx = barX + i * (segW + segGap);
    const isFilled = i < payload.filledBlocks;
    if (isFilled) {
      ctx.fillStyle = accent.soft;
      ctx.fillRect(sx - 2, barY - 2, segW + 4, segH + 4);
      ctx.fillStyle = accent.hex;
      ctx.fillRect(sx, barY, segW, segH);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
      ctx.fillRect(sx, barY, segW, 3);
    } else {
      ctx.fillStyle = 'rgba(14, 24, 38, 0.85)';
      ctx.fillRect(sx, barY, segW, segH);
      ctx.strokeStyle = 'rgba(0, 229, 255, 0.30)';
      ctx.lineWidth = 1;
      ctx.strokeRect(sx + 0.5, barY + 0.5, segW - 1, segH - 1);
    }
  }
  ctx.restore();

  // 6. Right centerpiece: Calibration Reticle + Electron Cloud Nucleus
  drawCalibrationReticle(ctx, 938, 356, accent.hex);

  ctx.save();
  ctx.fillStyle = 'rgba(154, 184, 214, 0.68)';
  ctx.font = `700 11px ${FONT_MONO}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(`CALIBRATION RETICLE // ${payload.modeTag}`, 938, 586);
  ctx.restore();

  // 7. Footer: URL + Hashtag
  ctx.strokeStyle = 'rgba(0, 229, 255, 0.22)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(56, 602.5);
  ctx.lineTo(CARD_WIDTH - 56, 602.5);
  ctx.stroke();

  const footerUrl = String(payload.shareUrl || 'https://lectron-99l.pages.dev/')
    .replace(/^https?:\/\//i, '')
    .replace(/\/$/, '');

  ctx.save();
  ctx.fillStyle = 'rgba(170, 206, 236, 0.88)';
  ctx.font = `700 15px ${FONT_MONO}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(footerUrl, 56, 628);

  ctx.fillStyle = '#00e5ff';
  ctx.textAlign = 'right';
  ctx.fillText(payload.hashtags || '#Lectron', CARD_WIDTH - 56, 628);
  ctx.restore();

  return canvas;
}

export function exportResultCardBlob(canvas) {
  return new Promise(resolve => {
    if (!canvas) {
      resolve(null);
      return;
    }
    if (typeof canvas.toBlob === 'function') {
      try {
        canvas.toBlob(blob => resolve(blob || null), 'image/png');
        return;
      } catch (_) {
        // Fall through to toDataURL conversion
      }
    }
    if (typeof canvas.toDataURL === 'function' && typeof Blob === 'function') {
      try {
        const dataUrl = canvas.toDataURL('image/png');
        const comma = dataUrl.indexOf(',');
        if (comma > 0 && typeof atob === 'function') {
          const bin = atob(dataUrl.slice(comma + 1));
          const bytes = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
          resolve(new Blob([bytes], { type: 'image/png' }));
          return;
        }
      } catch (_) {
        // Ignore conversion errors in minimal mock environments
      }
    }
    resolve(null);
  });
}

export async function shareOrDownloadResultCard(game, payload, win = globalThis.window, doc = win?.document, opts = {}) {
  const effectivePayload = payload || buildSharePayload(game, { t: opts.t, lang: opts.lang, win });
  const filename = `lectron-${effectivePayload.mode}-s${effectivePayload.stage}.png`;
  const canvas = renderResultCardCanvas(game, { doc, t: opts.t, lang: opts.lang, win, payload: effectivePayload });
  if (!canvas) return { ok: false, method: 'none', filename };

  const blob = await exportResultCardBlob(canvas);
  const nav = win?.navigator;
  const FileCtor = win?.File || globalThis.File;

  // Prefer native Web Share API with PNG file (mobile X / LINE / system share sheet)
  if (blob && typeof FileCtor === 'function' && typeof nav?.canShare === 'function' && typeof nav?.share === 'function') {
    try {
      const file = new FileCtor([blob], filename, { type: 'image/png' });
      if (nav.canShare({ files: [file] })) {
        const shareText = effectivePayload.shareUrl && !effectivePayload.text.includes(effectivePayload.shareUrl)
          ? `${effectivePayload.text}\n${effectivePayload.shareUrl}`
          : effectivePayload.text;
        await nav.share({
          files: [file],
          title: 'Lectron',
          text: shareText,
          url: effectivePayload.shareUrl
        });
        return { ok: true, method: 'share', filename };
      }
    } catch (err) {
      if (err?.name === 'AbortError') {
        return { ok: false, aborted: true, method: 'share', filename };
      }
      // Fall through to clean PNG download on unsupported/non-abort error
    }
  }

  // Fallback: trigger PNG download
  try {
    const a = doc?.createElement?.('a');
    if (!a) return { ok: false, method: 'none', filename };
    const urlApi = win?.URL || globalThis.URL;
    if (blob && typeof urlApi?.createObjectURL === 'function') {
      const objUrl = urlApi.createObjectURL(blob);
      a.href = objUrl;
      a.download = filename;
      a.click?.();
      if (typeof urlApi.revokeObjectURL === 'function') {
        if (typeof win?.setTimeout === 'function') win.setTimeout(() => urlApi.revokeObjectURL(objUrl), 1000);
        else urlApi.revokeObjectURL(objUrl);
      }
      return { ok: true, method: 'download', filename };
    }
    if (typeof canvas.toDataURL === 'function') {
      a.href = canvas.toDataURL('image/png');
      a.download = filename;
      a.click?.();
      return { ok: true, method: 'download', filename };
    }
  } catch (_) {
    return { ok: false, method: 'none', filename };
  }
  return { ok: false, method: 'none', filename };
}
