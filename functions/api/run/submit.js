import {
  jsonResponse,
  normalizeCoreId,
  normalizeMode,
  sanitizePositiveInt,
  validateClientUuid,
  validateNickname,
  verifyRunToken
} from '../_shared.js';

export async function onRequestPost(context) {
  const { request, env } = context;
  if (!env?.DB) {
    return jsonResponse({ ok: false, error: 'db_unavailable' }, 503);
  }

  let body;
  try {
    body = await request.json();
  } catch (_) {
    return jsonResponse({ ok: false, error: 'invalid_json' }, 400);
  }

  const mode = normalizeMode(body?.mode);
  if (!mode) return jsonResponse({ ok: false, error: 'invalid_mode' }, 400);

  const coreId = normalizeCoreId(body?.coreId);
  if (!coreId) return jsonResponse({ ok: false, error: 'invalid_core' }, 400);

  const clientUuid = validateClientUuid(body?.clientUuid);
  if (!clientUuid) return jsonResponse({ ok: false, error: 'invalid_client_uuid' }, 400);

  const nickCheck = validateNickname(body?.nickname);
  if (!nickCheck.valid) return jsonResponse({ ok: false, error: `invalid_nickname_${nickCheck.reason}` }, 400);

  const score = sanitizePositiveInt(body?.score, { min: 1, max: Number.MAX_SAFE_INTEGER });
  if (score === null) return jsonResponse({ ok: false, error: 'invalid_score' }, 400);

  const stage = sanitizePositiveInt(body?.stage, { min: 1, max: 10000 });
  if (stage === null) return jsonResponse({ ok: false, error: 'invalid_stage' }, 400);

  const maxChain = sanitizePositiveInt(body?.maxChain ?? 0, { min: 0, max: 1000000 });
  if (maxChain === null) return jsonResponse({ ok: false, error: 'invalid_max_chain' }, 400);

  const tokenCheck = await verifyRunToken(body?.runToken, mode, env);
  const verified = tokenCheck.valid ? 1 : 0;
  const now = Date.now();

  try {
    const existing = await env.DB.prepare(
      'SELECT id, score, stage, max_chain, created_at FROM official_records WHERE client_uuid = ? AND mode = ? AND core_id = ?'
    ).bind(clientUuid, mode, coreId).first();

    let isNewBest = false;
    let effectiveScore = score;
    let effectiveCreatedAt = now;

    if (!existing) {
      isNewBest = true;
      const id = crypto.randomUUID();
      await env.DB.prepare(
        `INSERT INTO official_records (id, client_uuid, mode, nickname, score, stage, max_chain, core_id, created_at, verified)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).bind(id, clientUuid, mode, nickCheck.value, score, stage, maxChain, coreId, now, verified).run();
    } else if (score > Number(existing.score)) {
      isNewBest = true;
      await env.DB.prepare(
        `UPDATE official_records
         SET nickname = ?, score = ?, stage = ?, max_chain = ?, created_at = ?, verified = MAX(verified, ?)
         WHERE client_uuid = ? AND mode = ? AND core_id = ?`
      ).bind(nickCheck.value, score, stage, maxChain, now, verified, clientUuid, mode, coreId).run();
    } else {
      isNewBest = false;
      effectiveScore = Number(existing.score);
      effectiveCreatedAt = Number(existing.created_at) || now;
      await env.DB.prepare(
        `UPDATE official_records
         SET nickname = ?
         WHERE client_uuid = ? AND mode = ? AND core_id = ?`
      ).bind(nickCheck.value, clientUuid, mode, coreId).run();
    }

    const rankRow = await env.DB.prepare(
      `SELECT COUNT(*) + 1 AS rank
       FROM official_records
       WHERE mode = ?
         AND (score > ? OR (score = ? AND created_at < ?))`
    ).bind(mode, effectiveScore, effectiveScore, effectiveCreatedAt).first();

    const rank = Math.max(1, Number(rankRow?.rank) || 1);
    return jsonResponse({ ok: true, rank, isNewBest, verified: verified === 1 }, 200);
  } catch (err) {
    return jsonResponse({ ok: false, error: 'db_error' }, 500);
  }
}
