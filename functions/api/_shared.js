// Shared helpers for Lectron Cloudflare Pages Functions (zero external dependencies)

export const VALID_MODES = new Set(['overdrive', 'tactical']);
export const VALID_CORES = new Set([
  'standard',
  'mirror',
  'cryo',
  'broker',
  'ionizer',
  'modular',
  'glass',
  'chaos'
]);

const NICKNAME_MAX_LEN = 12;
const NICKNAME_ALLOWED_RE = /^[A-Za-z0-9\u3041-\u3096\u30A1-\u30FA\u30FC_\-. ]+$/;
const UUID_ALLOWED_RE = /^[A-Za-z0-9_-]{8,64}$/;
const TOKEN_MAX_AGE_MS = 1000 * 60 * 60 * 24; // 24h
const FALLBACK_SECRET = 'lectron-public-run-token-v1';
const MAX_JSON_BYTES = 2048;

export function jsonResponse(body, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      ...extraHeaders
    }
  });
}

export async function readJsonBody(request, maxBytes = MAX_JSON_BYTES) {
  const lenHeader = Number(request.headers?.get?.('content-length'));
  if (Number.isFinite(lenHeader) && lenHeader > maxBytes) {
    return { ok: false, status: 413, error: 'payload_too_large' };
  }
  let text = '';
  try {
    text = await request.text();
  } catch (_) {
    return { ok: false, status: 400, error: 'invalid_json' };
  }
  if (new TextEncoder().encode(text).byteLength > maxBytes) {
    return { ok: false, status: 413, error: 'payload_too_large' };
  }
  try {
    const data = JSON.parse(text);
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      return { ok: false, status: 400, error: 'invalid_json' };
    }
    return { ok: true, data };
  } catch (_) {
    return { ok: false, status: 400, error: 'invalid_json' };
  }
}

export function normalizeMode(raw) {
  return VALID_MODES.has(raw) ? raw : null;
}

export function normalizeCoreId(raw) {
  return typeof raw === 'string' && VALID_CORES.has(raw) ? raw : null;
}

export function validateNickname(raw) {
  if (typeof raw !== 'string') return { valid: false, value: '', reason: 'empty' };
  const trimmed = raw.trim().replace(/\s+/g, ' ');
  if (!trimmed) return { valid: false, value: '', reason: 'empty' };
  if ([...trimmed].length > NICKNAME_MAX_LEN) return { valid: false, value: trimmed, reason: 'too_long' };
  if (!NICKNAME_ALLOWED_RE.test(trimmed)) return { valid: false, value: trimmed, reason: 'invalid_chars' };
  return { valid: true, value: trimmed, reason: null };
}

export function validateClientUuid(raw) {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  return UUID_ALLOWED_RE.test(trimmed) ? trimmed : null;
}

function bytesToBase64Url(bytes) {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function hmacSignHex(secret, message) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(message)));
  return bytesToBase64Url(sig);
}

export async function issueRunToken(mode, env = {}, now = Date.now()) {
  const m = normalizeMode(mode);
  if (!m) throw new Error('invalid_mode');
  const nonceBytes = new Uint8Array(12);
  crypto.getRandomValues(nonceBytes);
  const nonce = bytesToBase64Url(nonceBytes);
  const payload = `${m}.${Math.floor(now)}.${nonce}`;
  const secret = (typeof env?.RUN_TOKEN_SECRET === 'string' && env.RUN_TOKEN_SECRET.trim())
    ? env.RUN_TOKEN_SECRET.trim()
    : FALLBACK_SECRET;
  const sig = await hmacSignHex(secret, payload);
  return `${payload}.${sig}`;
}

export async function verifyRunToken(token, expectedMode, env = {}, now = Date.now()) {
  if (typeof token !== 'string') return { valid: false, reason: 'missing' };
  const parts = token.trim().split('.');
  if (parts.length !== 4) return { valid: false, reason: 'malformed' };
  const [mode, tsStr, nonce, sig] = parts;
  if (mode !== expectedMode || !nonce || !sig) return { valid: false, reason: 'mode_mismatch' };
  const issuedAt = Number(tsStr);
  if (!Number.isFinite(issuedAt) || issuedAt <= 0) return { valid: false, reason: 'bad_ts' };
  const age = now - issuedAt;
  if (age < -10_000 || age > TOKEN_MAX_AGE_MS) return { valid: false, reason: 'expired' };
  const secret = (typeof env?.RUN_TOKEN_SECRET === 'string' && env.RUN_TOKEN_SECRET.trim())
    ? env.RUN_TOKEN_SECRET.trim()
    : FALLBACK_SECRET;
  const expectedSig = await hmacSignHex(secret, `${mode}.${tsStr}.${nonce}`);
  if (sig.length !== expectedSig.length) return { valid: false, reason: 'bad_sig' };
  let diff = 0;
  for (let i = 0; i < sig.length; i++) diff |= sig.charCodeAt(i) ^ expectedSig.charCodeAt(i);
  return diff === 0 ? { valid: true, issuedAt } : { valid: false, reason: 'bad_sig' };
}

export function sanitizePositiveInt(raw, { min = 0, max = Number.MAX_SAFE_INTEGER } = {}) {
  const n = Number(raw);
  if (!Number.isFinite(n)) return null;
  const floored = Math.floor(n);
  if (floored < min || floored > max) return null;
  return floored;
}
