import { webcrypto } from 'node:crypto';
if (!globalThis.crypto) globalThis.crypto = webcrypto;
import assert from 'node:assert/strict';
import { onRequestPost as startHandler } from '../functions/api/run/start.js';
import { onRequestPost as submitHandler } from '../functions/api/run/submit.js';
import { onRequestGet as rankingHandler } from '../functions/api/ranking.js';

function createMockD1() {
  const rows = [];
  return {
    rows,
    prepare(sql) {
      const normalized = sql.replace(/\s+/g, ' ').trim();
      return {
        bind(...params) {
          return {
            async first() {
              if (normalized.startsWith('SELECT id, score, stage, max_chain, created_at FROM official_records')) {
                const [clientUuid, mode, coreId] = params;
                return rows.find(r => r.client_uuid === clientUuid && r.mode === mode && r.core_id === coreId) || null;
              }
              if (normalized.startsWith('SELECT COUNT(*) + 1 AS rank FROM official_records')) {
                const [mode, score1, score2, stage1, score3, stage2, createdAt] = params;
                const ahead = rows.filter(r =>
                  r.mode === mode && r.verified === 1 && (
                    r.score > score1 ||
                    (r.score === score2 && r.stage > stage1) ||
                    (r.score === score3 && r.stage === stage2 && r.created_at < createdAt)
                  )
                ).length;
                return { rank: ahead + 1 };
              }
              throw new Error(`Unexpected first() SQL: ${normalized}`);
            },
            async run() {
              if (normalized.startsWith('INSERT INTO official_records')) {
                const [id, client_uuid, mode, nickname, score, stage, max_chain, core_id, created_at, verified] = params;
                rows.push({ id, client_uuid, mode, nickname, score, stage, max_chain, core_id, created_at, verified });
                return { success: true };
              }
              if (normalized.startsWith('UPDATE official_records SET nickname = ?, score = ?')) {
                const [nickname, score, stage, max_chain, created_at, verified, clientUuid, mode, coreId] = params;
                const row = rows.find(r => r.client_uuid === clientUuid && r.mode === mode && r.core_id === coreId);
                if (row) {
                  row.nickname = nickname;
                  row.score = score;
                  row.stage = stage;
                  row.max_chain = max_chain;
                  row.created_at = created_at;
                  row.verified = Math.max(row.verified, verified);
                }
                return { success: true };
              }
              if (normalized.startsWith('UPDATE official_records SET nickname = ? WHERE')) {
                const [nickname, clientUuid, mode, coreId] = params;
                const row = rows.find(r => r.client_uuid === clientUuid && r.mode === mode && r.core_id === coreId);
                if (row) row.nickname = nickname;
                return { success: true };
              }
              throw new Error(`Unexpected run() SQL: ${normalized}`);
            },
            async all() {
              if (normalized.includes('WHERE mode = ? AND core_id = ? AND verified = 1')) {
                const [mode, coreId, limit] = params;
                const results = rows
                  .filter(r => r.mode === mode && r.core_id === coreId && r.verified === 1)
                  .sort((a, b) => (b.score - a.score) || (b.stage - a.stage) || (a.created_at - b.created_at))
                  .slice(0, limit);
                return { results };
              }
              if (normalized.includes('WHERE mode = ? AND verified = 1 ORDER BY')) {
                const [mode, limit] = params;
                const results = rows
                  .filter(r => r.mode === mode && r.verified === 1)
                  .sort((a, b) => (b.score - a.score) || (b.stage - a.stage) || (a.created_at - b.created_at))
                  .slice(0, limit);
                return { results };
              }
              throw new Error(`Unexpected all() SQL: ${normalized}`);
            }
          };
        }
      };
    }
  };
}

function makeJsonReq(url, body, method = 'POST') {
  return new Request(url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body !== undefined ? JSON.stringify(body) : undefined
  });
}

const db = createMockD1();
const env = { DB: db, RUN_TOKEN_SECRET: 'test-secret-key-for-lectron-api' };

// 1. Issue signed runToken
const startRes = await startHandler({ request: makeJsonReq('https://lectron.pages.dev/api/run/start', { mode: 'overdrive' }), env });
assert.equal(startRes.status, 200);
const startData = await startRes.json();
assert.equal(startData.ok, true);
assert.ok(typeof startData.runToken === 'string' && startData.runToken.split('.').length === 4, 'runToken must have 4 dot-separated parts');

// 2. Reject invalid inputs
const badMode = await startHandler({ request: makeJsonReq('https://lectron.pages.dev/api/run/start', { mode: 'invalid' }), env });
assert.equal(badMode.status, 400);
const badSubmit = await submitHandler({
  request: makeJsonReq('https://lectron.pages.dev/api/run/submit', {
    runToken: startData.runToken,
    clientUuid: 'short',
    mode: 'overdrive',
    nickname: 'Josh',
    score: 1000,
    stage: 3,
    maxChain: 10,
    coreId: 'standard'
  }),
  env
});
assert.equal(badSubmit.status, 400);

// 3. Submit initial score with valid token -> verified: true, isNewBest: true, rank: 1
const sub1Res = await submitHandler({
  request: makeJsonReq('https://lectron.pages.dev/api/run/submit', {
    runToken: startData.runToken,
    clientUuid: 'uuid-player-alpha-001',
    mode: 'overdrive',
    nickname: 'Alpha',
    score: 50000,
    stage: 9,
    maxChain: 42,
    coreId: 'standard'
  }),
  env
});
assert.equal(sub1Res.status, 200);
const sub1 = await sub1Res.json();
assert.equal(sub1.ok, true);
assert.equal(sub1.rank, 1);
assert.equal(sub1.isNewBest, true);
assert.equal(sub1.verified, true);

// 4a. Reject tampered/missing runToken with 403 and reject implausible score caps with 400
const badTokenRes = await submitHandler({
  request: makeJsonReq('https://lectron.pages.dev/api/run/submit', {
    runToken: 'tampered.token.value.bad',
    clientUuid: 'uuid-player-alpha-001',
    mode: 'overdrive',
    nickname: 'Hacker',
    score: 999999,
    stage: 10,
    maxChain: 12,
    coreId: 'standard'
  }),
  env
});
assert.equal(badTokenRes.status, 403, 'Tampered runToken must be rejected with 403');
assert.equal(db.rows.length, 1, 'Rejected runToken must not insert rows');

const hugeScoreRes = await submitHandler({
  request: makeJsonReq('https://lectron.pages.dev/api/run/submit', {
    runToken: startData.runToken,
    clientUuid: 'uuid-player-alpha-001',
    mode: 'overdrive',
    nickname: 'Alpha',
    score: Number.MAX_SAFE_INTEGER,
    stage: 1,
    maxChain: 0,
    coreId: 'standard'
  }),
  env
});
assert.equal(hugeScoreRes.status, 400, 'Out-of-range score must be rejected with 400');

// 4b. Lower score for same (clientUuid, mode, coreId) with valid token does NOT overwrite existing best
const subLowerRes = await submitHandler({
  request: makeJsonReq('https://lectron.pages.dev/api/run/submit', {
    runToken: startData.runToken,
    clientUuid: 'uuid-player-alpha-001',
    mode: 'overdrive',
    nickname: 'AlphaNew',
    score: 12000,
    stage: 4,
    maxChain: 12,
    coreId: 'standard'
  }),
  env
});
assert.equal(subLowerRes.status, 200);
const subLower = await subLowerRes.json();
assert.equal(subLower.isNewBest, false);
assert.equal(subLower.verified, true);
assert.equal(db.rows[0].score, 50000, 'Lower score must not overwrite best score');
assert.equal(db.rows[0].nickname, 'AlphaNew', 'Nickname refresh applies cleanly');

// 5. Higher score from another player with mirror core takes rank 1
const sub2Res = await submitHandler({
  request: makeJsonReq('https://lectron.pages.dev/api/run/submit', {
    runToken: startData.runToken,
    clientUuid: 'uuid-player-beta-002',
    mode: 'overdrive',
    nickname: 'Beta',
    score: 120000,
    stage: 12,
    maxChain: 65,
    coreId: 'mirror'
  }),
  env
});
const sub2 = await sub2Res.json();
assert.equal(sub2.rank, 1);
assert.equal(sub2.isNewBest, true);

// 6. GET /api/ranking overall & per-core filtering + privacy (no clientUuid leak, server-side isSelf)
const allRes = await rankingHandler({
  request: new Request('https://lectron-99l.pages.dev/api/ranking?mode=overdrive&limit=50', {
    headers: { 'X-Client-Uuid': 'uuid-player-alpha-001' }
  }),
  env
});
assert.equal(allRes.status, 200);
assert.equal(allRes.headers.get('X-Content-Type-Options'), 'nosniff');
const allData = await allRes.json();
assert.equal(allData.entries.length, 2);
assert.equal(allData.entries[0].nickname, 'Beta');
assert.equal(allData.entries[0].rank, 1);
assert.equal(allData.entries[0].clientUuid, undefined, 'GET /api/ranking must NEVER leak clientUuid');
assert.equal(allData.entries[0].isSelf, false);
assert.equal(allData.entries[1].nickname, 'AlphaNew');
assert.equal(allData.entries[1].rank, 2);
assert.equal(allData.entries[1].clientUuid, undefined, 'GET /api/ranking must NEVER leak clientUuid');
assert.equal(allData.entries[1].isSelf, true, 'isSelf must be computed server-side from X-Client-Uuid');

// 7. Reject oversized JSON payload (> 2KB) with 413
const hugeRes = await startHandler({
  request: new Request('https://lectron-99l.pages.dev/api/run/start', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ mode: 'overdrive', pad: 'x'.repeat(3000) })
  }),
  env
});
assert.equal(hugeRes.status, 413, 'Oversized payload must return 413');

const mirrorRes = await rankingHandler({ request: new Request('https://lectron.pages.dev/api/ranking?mode=overdrive&coreId=mirror&limit=50'), env });
const mirrorData = await mirrorRes.json();
assert.equal(mirrorData.coreId, 'mirror');
assert.equal(mirrorData.entries.length, 1);
assert.equal(mirrorData.entries[0].nickname, 'Beta');

console.log('PASS: Cloudflare Pages Functions D1 Ranking API (/api/run/start, /api/run/submit, /api/ranking, HMAC verify, high-score UPSERT & per-core filter)');
