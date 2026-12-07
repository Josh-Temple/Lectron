import { issueRunToken, jsonResponse, normalizeMode } from '../_shared.js';

export async function onRequestPost(context) {
  const { request, env } = context;
  let body;
  try {
    body = await request.json();
  } catch (_) {
    return jsonResponse({ ok: false, error: 'invalid_json' }, 400);
  }
  const mode = normalizeMode(body?.mode);
  if (!mode) {
    return jsonResponse({ ok: false, error: 'invalid_mode' }, 400);
  }
  const runToken = await issueRunToken(mode, env);
  return jsonResponse({ ok: true, mode, runToken }, 200);
}
