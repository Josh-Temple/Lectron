-- Lectron Official 2-Division Ranking Schema (Cloudflare D1)
-- Modes: 'overdrive', 'tactical' (supports overall & optional per-core filtering)

CREATE TABLE IF NOT EXISTS official_records (
    id TEXT PRIMARY KEY,
    client_uuid TEXT NOT NULL,
    mode TEXT NOT NULL CHECK (mode IN ('overdrive', 'tactical')),
    nickname TEXT NOT NULL,
    score INTEGER NOT NULL,
    stage INTEGER NOT NULL,
    max_chain INTEGER NOT NULL,
    core_id TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    verified INTEGER DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_records_mode_score
ON official_records (mode, score DESC, stage DESC, created_at ASC);

CREATE INDEX IF NOT EXISTS idx_records_mode_core_score
ON official_records (mode, core_id, score DESC, stage DESC, created_at ASC);

CREATE UNIQUE INDEX IF NOT EXISTS idx_client_best_record
ON official_records (client_uuid, mode, core_id);
