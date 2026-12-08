import { jsonResponse, normalizeCoreId, normalizeMode, sanitizePositiveInt, validateClientUuid } from './_shared.js';

export async function onRequestGet(context) {
  const { request, env } = context;
  if (!env?.DB) {
    return jsonResponse({ ok: false, error: 'db_unavailable' }, 503);
  }

  const url = new URL(request.url);
  const mode = normalizeMode(url.searchParams.get('mode') || 'overdrive');
  if (!mode) {
    return jsonResponse({ ok: false, error: 'invalid_mode' }, 400);
  }

  const limit = sanitizePositiveInt(url.searchParams.get('limit') ?? 50, { min: 1, max: 100 }) ?? 50;
  const rawCore = (url.searchParams.get('coreId') || '').trim();
  const coreId = rawCore && rawCore !== 'all' ? normalizeCoreId(rawCore) : null;
  if (rawCore && rawCore !== 'all' && !coreId) {
    return jsonResponse({ ok: false, error: 'invalid_core' }, 400);
  }

  // Never leak raw client_uuid to clients; compute isSelf server-side from X-Client-Uuid header
  const requesterUuid = validateClientUuid(request.headers?.get?.('x-client-uuid') || '');

  try {
    let stmt;
    if (coreId) {
      stmt = env.DB.prepare(
        `SELECT id, client_uuid, mode, nickname, score, stage, max_chain, core_id, created_at, verified
         FROM official_records
         WHERE mode = ? AND core_id = ? AND verified = 1
         ORDER BY score DESC, stage DESC, created_at ASC
         LIMIT ?`
      ).bind(mode, coreId, limit);
    } else {
      stmt = env.DB.prepare(
        `SELECT id, client_uuid, mode, nickname, score, stage, max_chain, core_id, created_at, verified
         FROM official_records
         WHERE mode = ? AND verified = 1
         ORDER BY score DESC, stage DESC, created_at ASC
         LIMIT ?`
      ).bind(mode, limit);
    }

    const res = await stmt.all();
    const rows = Array.isArray(res?.results) ? res.results : [];
    const entries = rows.map((row, idx) => ({
      id: row.id,
      mode: row.mode,
      nickname: row.nickname,
      score: Number(row.score) || 0,
      stage: Number(row.stage) || 1,
      maxChain: Number(row.max_chain) || 0,
      coreId: row.core_id,
      createdAt: Number(row.created_at) || 0,
      verified: Boolean(row.verified),
      isSelf: Boolean(requesterUuid && row.client_uuid === requesterUuid),
      rank: idx + 1
    }));

    return jsonResponse({ ok: true, mode, coreId: coreId || 'all', entries }, 200);
  } catch (_) {
    return jsonResponse({ ok: false, error: 'db_error' }, 500);
  }
}
