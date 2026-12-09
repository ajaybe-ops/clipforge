-- ClipForge initial schema
-- Runs automatically on first `docker compose up` via /docker-entrypoint-initdb.d.
-- Idempotent so it can also be applied manually with psql.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS trigger AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- ── users ─────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS users (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email         text UNIQUE,
  display_name  text NOT NULL DEFAULT 'Guest',
  is_guest      boolean NOT NULL DEFAULT true,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);

-- ── projects ──────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS projects (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id            uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title              text NOT NULL,
  source_type        text NOT NULL CHECK (source_type IN ('upload', 'youtube')),
  source_url         text,
  source_key         text,
  source_path        text,
  original_filename  text,
  mime_type          text,
  size_bytes         bigint,
  duration_seconds   double precision,
  width              integer,
  height             integer,
  fps                double precision,
  language           text NOT NULL DEFAULT 'en',
  status             text NOT NULL DEFAULT 'draft'
                     CHECK (status IN ('draft', 'queued', 'processing', 'ready', 'failed')),
  stage              text NOT NULL DEFAULT 'created',
  progress           integer NOT NULL DEFAULT 0 CHECK (progress BETWEEN 0 AND 100),
  error              text,
  transcript         jsonb,
  settings           jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now()
);

-- ── jobs (pipeline observability) ─────────────────────────────
CREATE TABLE IF NOT EXISTS jobs (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id    uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  clip_id       uuid,
  type          text NOT NULL,
  status        text NOT NULL DEFAULT 'queued'
                CHECK (status IN ('queued', 'running', 'succeeded', 'failed')),
  progress      integer NOT NULL DEFAULT 0 CHECK (progress BETWEEN 0 AND 100),
  message       text,
  error         text,
  started_at    timestamptz,
  finished_at   timestamptz,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);

-- ── clips ─────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS clips (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id          uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  rank                integer NOT NULL,
  title               text NOT NULL,
  hook_line           text NOT NULL DEFAULT '',
  transcript_text     text NOT NULL DEFAULT '',
  start_seconds       double precision NOT NULL,
  end_seconds         double precision NOT NULL,
  duration_seconds    double precision NOT NULL,
  virality_score      integer NOT NULL DEFAULT 0 CHECK (virality_score BETWEEN 0 AND 100),
  scores              jsonb NOT NULL DEFAULT '{}'::jsonb,
  reasoning           text NOT NULL DEFAULT '',
  status              text NOT NULL DEFAULT 'pending'
                      CHECK (status IN ('pending', 'rendering', 'ready', 'failed')),
  render_key          text,
  thumbnail_keys      jsonb NOT NULL DEFAULT '[]'::jsonb,
  selected_thumbnail  integer NOT NULL DEFAULT 0,
  caption_style       text NOT NULL DEFAULT 'hormozi',
  export_preset       text NOT NULL DEFAULT 'tiktok',
  render_ms           integer,
  error               text,
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now(),
  UNIQUE (project_id, rank)
);

ALTER TABLE jobs
  DROP CONSTRAINT IF EXISTS jobs_clip_id_fkey;
ALTER TABLE jobs
  ADD CONSTRAINT jobs_clip_id_fkey FOREIGN KEY (clip_id) REFERENCES clips(id) ON DELETE CASCADE;

-- ── thumbnails (A/B testable) ─────────────────────────────────
CREATE TABLE IF NOT EXISTS thumbnails (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clip_id       uuid NOT NULL REFERENCES clips(id) ON DELETE CASCADE,
  variant       integer NOT NULL,
  storage_key   text NOT NULL,
  prompt        text NOT NULL DEFAULT '',
  overlay_text  text NOT NULL DEFAULT '',
  provider      text NOT NULL DEFAULT 'pillow',
  impressions   integer NOT NULL DEFAULT 0,
  clicks        integer NOT NULL DEFAULT 0,
  created_at    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (clip_id, variant)
);

-- ── events (drives the live pipeline UI) ──────────────────────
CREATE TABLE IF NOT EXISTS events (
  id          bigserial PRIMARY KEY,
  project_id  uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  clip_id     uuid,
  type        text NOT NULL,
  message     text,
  payload     jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at  timestamptz NOT NULL DEFAULT now()
);

-- ── webhooks / API keys ───────────────────────────────────────
CREATE TABLE IF NOT EXISTS webhooks (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  url         text NOT NULL,
  secret      text NOT NULL,
  events      text[] NOT NULL DEFAULT ARRAY['clip.ready', 'project.ready'],
  active      boolean NOT NULL DEFAULT true,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS api_keys (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name        text NOT NULL DEFAULT 'default',
  key_hash    text NOT NULL UNIQUE,
  last_used_at timestamptz,
  created_at  timestamptz NOT NULL DEFAULT now()
);

-- ── indexes ───────────────────────────────────────────────────
CREATE INDEX IF NOT EXISTS idx_projects_user_created ON projects(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_projects_status ON projects(status);
CREATE INDEX IF NOT EXISTS idx_jobs_project ON jobs(project_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_clips_project_rank ON clips(project_id, rank);
CREATE INDEX IF NOT EXISTS idx_clips_status ON clips(status);
CREATE INDEX IF NOT EXISTS idx_thumbnails_clip ON thumbnails(clip_id, variant);
CREATE INDEX IF NOT EXISTS idx_events_project_id ON events(project_id, id DESC);
CREATE INDEX IF NOT EXISTS idx_events_clip ON events(clip_id);

-- ── updated_at triggers ───────────────────────────────────────
DROP TRIGGER IF EXISTS trg_users_updated ON users;
CREATE TRIGGER trg_users_updated BEFORE UPDATE ON users
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_projects_updated ON projects;
CREATE TRIGGER trg_projects_updated BEFORE UPDATE ON projects
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_jobs_updated ON jobs;
CREATE TRIGGER trg_jobs_updated BEFORE UPDATE ON jobs
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_clips_updated ON clips;
CREATE TRIGGER trg_clips_updated BEFORE UPDATE ON clips
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_webhooks_updated ON webhooks;
CREATE TRIGGER trg_webhooks_updated BEFORE UPDATE ON webhooks
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
