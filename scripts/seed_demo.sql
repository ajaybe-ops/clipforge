-- Demo projects for local development and screenshots.
--
-- Metadata only: no media is uploaded, no MinIO keys are set, and no worker is
-- required. Rendered files appear once a real run replaces these rows.
--
-- Apply with:  psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f scripts/seed_demo.sql
-- Safe to run repeatedly (the demo rows are deleted first, cascading to clips).

BEGIN;

INSERT INTO users (id, display_name, is_guest)
VALUES ('00000000-0000-0000-0000-000000000001', 'Guest Creator', true)
ON CONFLICT (id) DO NOTHING;

-- Cascades remove old clips, thumbnails and events.
DELETE FROM projects WHERE id IN (
  '00000000-0000-4000-8000-000000000101',
  '00000000-0000-4000-8000-000000000102'
);

INSERT INTO projects
  (id, user_id, title, source_type, status, stage, progress,
   duration_seconds, width, height, language, settings)
VALUES
  ('00000000-0000-4000-8000-000000000101',
   '00000000-0000-0000-0000-000000000001',
   'Demo · How to hook a viewer in 3 seconds', 'upload', 'ready', 'done', 100,
   6120, 1920, 1080, 'en', '{"demo": true, "seed": "ready"}'::jsonb);

INSERT INTO clips
  (id, project_id, rank, title, hook_line, transcript_text,
   start_seconds, end_seconds, duration_seconds, virality_score, scores,
   reasoning, status, render_key, thumbnail_keys, selected_thumbnail,
   caption_style, export_preset, render_ms)
VALUES
  ('00000000-0000-4000-8000-000000000201',
   '00000000-0000-4000-8000-000000000101', 1,
   'Stop posting clips without a hook',
   'Nobody tells you this, but the first three seconds decide everything.',
   'Stop posting clips without a hook. Nobody tells you this, but the first three seconds decide everything. I wasted two years and forty thousand dollars learning the hard way. The fix is embarrassingly simple: one specific promise, one open loop, and a payoff before second thirty.',
   12.4, 48.9, 36.5, 86,
   '{"hook":94,"emotion":81,"quotability":88,"retention":84,"shareability":79,"overall":86,"bestStart":12.4,"bestEnd":48.9}'::jsonb,
   'Strong cold open, a concrete number, and a promise resolved before 30s.',
   'ready', NULL, '[]'::jsonb, 0, 'hormozi', 'tiktok', 9400),

  ('00000000-0000-4000-8000-000000000202',
   '00000000-0000-4000-8000-000000000101', 2,
   'Your viewer is one swipe away',
   'They are one swipe away from a thousand better videos.',
   'Your viewer does not care about your intro. They are one swipe away from a thousand better videos. So cut the warmup. Start on the argument. Start on the mistake. Start on the number that sounds impossible.',
   49.2, 72.8, 23.6, 81,
   '{"hook":88,"emotion":74,"quotability":92,"retention":78,"shareability":80,"overall":81}'::jsonb,
   'Quotable line with a clear enemy (warmup) and three tactical commands.',
   'ready', NULL, '[]'::jsonb, 0, 'bold', 'reels', 8100),

  ('00000000-0000-4000-8000-000000000203',
   '00000000-0000-4000-8000-000000000101', 3,
   'Make a promise you actually keep',
   'Then earn the next thirty seconds by making a promise you actually keep.',
   'Then earn the next thirty seconds by making a promise you actually keep. That is the whole game. Save this clip and test it on your next upload.',
   73.1, 95.6, 22.5, 74,
   '{"hook":71,"emotion":69,"quotability":86,"retention":73,"shareability":75,"overall":74}'::jsonb,
   'Compact payoff and a direct save CTA, but a weaker opening line.',
   'ready', NULL, '[]'::jsonb, 0, 'clean', 'shorts', 7600);

INSERT INTO events (project_id, type, message, payload, created_at)
SELECT
  '00000000-0000-4000-8000-000000000101',
  t.type,
  t.message,
  '{}'::jsonb,
  now() - (t.seconds_ago || ' seconds')::interval
FROM (VALUES
  ('project.created', 'Project created', 300),
  ('ingest.completed', 'Source probed · 1:42:00 · 1920×1080', 280),
  ('transcribe.completed', 'Transcript ready · 14,208 words', 240),
  ('detect.completed', '8 candidates scored · best 86', 190),
  ('render.completed', '3 clips rendered in 38.2s', 120),
  ('thumbnails.completed', '9 thumbnail variants created', 110),
  ('project.ready', 'All clips ready', 100)
) AS t(type, message, seconds_ago);

-- A second project that is still running, so the live UI has something to show.
INSERT INTO projects
  (id, user_id, title, source_type, source_url, status, stage, progress,
   duration_seconds, width, height, language, settings)
VALUES
  ('00000000-0000-4000-8000-000000000102',
   '00000000-0000-0000-0000-000000000001',
   'Demo · YouTube import in progress', 'youtube',
   'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
   'processing', 'render', 64, 3600, 1920, 1080, 'en',
   '{"demo": true, "seed": "running"}'::jsonb);

INSERT INTO clips
  (id, project_id, rank, title, hook_line, transcript_text,
   start_seconds, end_seconds, duration_seconds, virality_score, scores,
   reasoning, status, caption_style, export_preset)
VALUES
  ('00000000-0000-4000-8000-000000000301',
   '00000000-0000-4000-8000-000000000102', 1,
   'Stop posting clips without a hook',
   'Nobody tells you this, but the first three seconds decide everything.',
   'Stop posting clips without a hook. Nobody tells you this, but the first three seconds decide everything.',
   12.4, 48.9, 36.5, 86,
   '{"hook":94,"emotion":81,"quotability":88,"retention":84,"shareability":79,"overall":86,"bestStart":12.4,"bestEnd":48.9}'::jsonb,
   'Strong cold open, a concrete number, and a promise resolved before 30s.',
   'ready', 'hormozi', 'tiktok'),

  ('00000000-0000-4000-8000-000000000302',
   '00000000-0000-4000-8000-000000000102', 2,
   'Your viewer is one swipe away',
   'They are one swipe away from a thousand better videos.',
   'Your viewer does not care about your intro. They are one swipe away from a thousand better videos.',
   49.2, 72.8, 23.6, 81,
   '{"hook":88,"emotion":74,"quotability":92,"retention":78,"shareability":80,"overall":81}'::jsonb,
   'Quotable line with a clear enemy (warmup) and three tactical commands.',
   'rendering', 'hormozi', 'tiktok');

INSERT INTO events (project_id, type, message, payload)
VALUES
  ('00000000-0000-4000-8000-000000000102', 'transcribe.completed',
   'Transcript ready · 8,914 words', '{}'::jsonb),
  ('00000000-0000-4000-8000-000000000102', 'detect.completed',
   '6 candidates scored · best 86', '{}'::jsonb),
  ('00000000-0000-4000-8000-000000000102', 'render.progress',
   'Rendering clip 2/6', '{}'::jsonb);

COMMIT;
