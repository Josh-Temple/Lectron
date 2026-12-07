import { issueRunToken, jsonResponse, normalizeMode, readJsonBody } from '../_shared.js';

export async function onRequestPost(context) {
  const { request, env } = context;
  const parsed = await readJsonBody(request);
  if (!parsed.ok) {
    return jsonResponse({ ok: false, error: parsed.error }, parsed.status);
  }
  const mode = normalizeMode(parsed.data?.mode);
  if (!mode) {
    return jsonResponse({ ok: false, error: 'invalid_mode' }, 400);
  }
  const runToken = await issueRunToken(mode, env);
  return jsonResponse({ ok: true, mode, runToken }, 200);
}
