import {
  jsonResponse,
  normalizeCoreId,
  normalizeMode,
  readJsonBody,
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

  const parsed = await readJsonBody(request);
  if (!parsed.ok) {
    return jsonResponse({ ok: false, error: parsed.error }, parsed.status);
  }
  const body = parsed.data;

  const mode = normalizeMode(body?.mode);
  if (!mode) return jsonResponse({ ok: false, error: 'invalid_mode' }, 400);

  const coreId = normalizeCoreId(body?.coreId);
  if (!coreId) return jsonResponse({ ok: false, error: 'invalid_core' }, 400);

  const clientUuid = validateClientUuid(body?.clientUuid);
  if (!clientUuid) return jsonResponse({ ok: false, error: 'invalid_client_uuid' }, 400);

  const nickCheck = validateNickname(body?.nickname);
  if (!nickCheck.valid) return jsonResponse({ ok: false, error: `invalid_nickname_${nickCheck.reason}` }, 400);

  const score = sanitizePositiveInt(body?.score, { min: 1, max: 1_000_000_000 });
  if (score === null) return jsonResponse({ ok: false, error: 'invalid_score' }, 400);

  const stage = sanitizePositiveInt(body?.stage, { min: 1, max: 500 });
  if (stage === null) return jsonResponse({ ok: false, error: 'invalid_stage' }, 400);

  const maxChain = sanitizePositiveInt(body?.maxChain ?? 0, { min: 0, max: 50_000 });
  if (maxChain === null) return jsonResponse({ ok: false, error: 'invalid_max_chain' }, 400);

  if (stage === 1 && score > 2_000_000) {
    return jsonResponse({ ok: false, error: 'invalid_score' }, 400);
  }

  const tokenCheck = await verifyRunToken(body?.runToken, mode, env);
  if (!tokenCheck.valid) {
    return jsonResponse({ ok: false, error: 'invalid_run_token' }, 403);
  }
  const verified = 1;
  const now = Date.now();
  if (score > 5_000_000 && (now - tokenCheck.issuedAt) < 5_000) {
    return jsonResponse({ ok: false, error: 'implausible_run_duration' }, 400);
  }

  try {
    const existing = await env.DB.prepare(
      'SELECT id, score, stage, max_chain, created_at FROM official_records WHERE client_uuid = ? AND mode = ? AND core_id = ?'
    ).bind(clientUuid, mode, coreId).first();

    let isNewBest = false;
    let effectiveScore = score;
    let effectiveStage = stage;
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
         SET nickname = ?, score = ?, stage = ?, max_chain = ?, created_at = ?, verified = ?
         WHERE client_uuid = ? AND mode = ? AND core_id = ?`
      ).bind(nickCheck.value, score, stage, maxChain, now, verified, clientUuid, mode, coreId).run();
    } else {
      isNewBest = false;
      effectiveScore = Number(existing.score);
      effectiveStage = Number(existing.stage) || 1;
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
       WHERE mode = ? AND verified = 1
         AND (score > ?
           OR (score = ? AND stage > ?)
           OR (score = ? AND stage = ? AND created_at < ?))`
    ).bind(mode, effectiveScore, effectiveScore, effectiveStage, effectiveScore, effectiveStage, effectiveCreatedAt).first();

    const rank = Math.max(1, Number(rankRow?.rank) || 1);
    return jsonResponse({ ok: true, rank, isNewBest, verified: verified === 1 }, 200);
  } catch (_) {
    return jsonResponse({ ok: false, error: 'db_error' }, 500);
  }
}
