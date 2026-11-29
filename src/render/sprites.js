export const CLOUD_COLORS = {
  deep:   ['#e0e7ff', '#6366f1', 'rgba(99, 102, 241, 0.34)', 'rgba(99, 102, 241, 0)'],
  cyan:   ['#e0fbff', '#00d4ff', 'rgba(0, 212, 255, 0.38)',  'rgba(0, 212, 255, 0)'],
  green:  ['#d6ffef', '#00e58b', 'rgba(0, 229, 139, 0.42)',  'rgba(0, 229, 139, 0)'],
  orange: ['#fff1cc', '#ff731d', 'rgba(255, 115, 29, 0.48)', 'rgba(255, 115, 29, 0)'],
  pink:   ['#ffffff', '#ff2e7e', 'rgba(255, 46, 126, 0.56)', 'rgba(255, 46, 126, 0)'],
  gold:   ['#ffffff', '#ffb800', 'rgba(255, 184, 0, 0.52)',  'rgba(255, 184, 0, 0)'],
  prism:  ['#ffffff', '#38f2ff', 'rgba(192, 132, 252, 0.50)', 'rgba(192, 132, 252, 0)'],
  white:  ['#ffffff', '#ffffff', 'rgba(255, 255, 255, 0.45)', 'rgba(255, 255, 255, 0)']
};

export const CLOUD_SAMPLES = [];
for (let i = 0; i < 18; i++) {
  const a = i * 2.3999632; // golden angle
  const r = Math.sqrt((i + 0.6) / 18);
  CLOUD_SAMPLES.push({ cos: Math.cos(a), sin: Math.sin(a), r, ph: i * 1.13 });
}

export function bakeCloudSprites(doc) {
  const sprites = {};
  const S = 64;
  const half = S / 2;
  for (const [key, stops] of Object.entries(CLOUD_COLORS)) {
    const c = doc.createElement('canvas');
    c.width = S;
    c.height = S;
    const g = c.getContext('2d');
    const grad = g.createRadialGradient(half, half, 0, half, half, half);
    grad.addColorStop(0.00, stops[0]);
    grad.addColorStop(0.20, stops[1]);
    grad.addColorStop(0.54, stops[2]);
    grad.addColorStop(1.00, stops[3]);
    g.fillStyle = grad;
    g.fillRect(0, 0, S, S);
    sprites[key] = c;
  }
  return sprites;
}

export function getCloudKey(rem, type) {
  if (type === 'golden') return 'gold';
  if (type === 'prism') return 'prism';
  if (rem <= 1) return 'pink';
  if (rem === 2) return 'orange';
  if (rem === 3) return 'green';
  if (rem === 4) return 'cyan';
  return 'deep';
}

export function getCloudHex(key) {
  return CLOUD_COLORS[key] ? CLOUD_COLORS[key][1] : '#00d4ff';
}

export function stampCloud(ctx, sprites, key, cx, cy, radius, alpha = 1) {
  const sp = sprites[key] || sprites.cyan;
  const prev = ctx.globalAlpha;
  if (alpha !== 1) ctx.globalAlpha = prev * alpha;
  ctx.drawImage(sp, cx - radius, cy - radius, radius * 2, radius * 2);
  if (alpha !== 1) ctx.globalAlpha = prev;
}
